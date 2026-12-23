import { create } from 'zustand';
import { useCapabilities } from '../platform/capabilities';
import { logError, logWarn } from '../platform/diagnostics';
import { KEY_PREFIX, local } from '../platform/storage';
import { askJson } from './gate';
import { selectAiAvailable } from './scope';
import { isAiFailure, type AiMessageKey, type PromptTemplate } from './types';

// Prüfen, ohne zu warten (Offensive O2: „Satz abgeben → sofort weiterlernen“). Die Übung gibt den Text hier ab und geht weiter; das Ergebnis
// erscheint als ruhige Karte, sobald es da ist. Anders als `useAsk` hängt eine Prüfung NICHT am Bildschirm: Wechsel und Neuladen überlebt sie.
//
//  defineCheck({ kind, template, done })   einmal je Art, beim Laden des Moduls
//  submitCheck(kind, vars, meta)           im Klick; `meta` ist frei (Titel, Wort, Rückweg) und kommt mit dem Ergebnis zurück
//  useChecks((s) => s.items)               Anzeige; `retryCheck(id)`, `dismissCheck(id)`
//
// Regeln:
//  - Je Abgabe genau EIN Aufruf (Schema-Neuversuch wie überall im Tor, A6.3). Nach einem Fehler nur auf Tipp erneut (`retryCheck`).
//  - Offenes nach einem Neuladen läuft genau einmal weiter, und erst, wenn Claude in dieser Ansicht schon geantwortet hat (kein Dialog ungefragt).
//  - `done` bucht. Es bekommt die Kennung der Abgabe und muss damit wiederholbar sein (zweiter Tab, Absturz zwischen Buchen und Merken).
//  - Zwei Tabs teilen sich die Ablage: vor jeder Änderung wird sie frisch gelesen und nach Kennung zusammengeführt (`current`).
//  - Ablage im Browser: eine Bequemlichkeit. Was zum Lernstand gehört, schreibt `done` in die Datenbank.

export type CheckState = 'open' | 'done' | 'failed';
export type CheckItem = {
  id: string;
  kind: string;
  /** Zeitpunkt der Abgabe (ms). */
  t: number;
  state: CheckState;
  vars: unknown;
  meta: Readonly<Record<string, unknown>>;
  data?: unknown;
  /** `done` (Buchung) ist durchgelaufen. */
  booked?: boolean;
  /** Weggewischt, aber noch nicht gebucht: nicht mehr zeigen, bleibt bis zur Buchung liegen (Offensive O8, data-guard). */
  gone?: boolean;
  error?: AiMessageKey;
};

export type CheckDef<V, O> = {
  kind: string;
  template: PromptTemplate<V, O>;
  /** Buchung; wirft sie, wird sie beim nächsten Start noch einmal versucht. */
  done?: (o: { id: string; t: number; vars: V; meta: Readonly<Record<string, unknown>>; data: O }) => void | Promise<void>;
};

const KEY = `${KEY_PREFIX}checks`;
/** Höchstens so viele Einträge; fertige, gebuchte fallen zuerst weg, Offenes nie. */
export const CHECKS_KEEP = 30;

const defs = new Map<string, CheckDef<unknown, unknown>>();
/** In dieser Ansicht schon gestartet (nie zweimal von selbst). */
const started = new Set<string>();

const isItem = (x: unknown): x is CheckItem => {
  const o = x as Partial<CheckItem> | null;
  return !!o && typeof o === 'object' && typeof o.id === 'string' && typeof o.kind === 'string' && typeof o.t === 'number' && (o.state === 'open' || o.state === 'done' || o.state === 'failed');
};

/** Ablage im Browser; `null` = nichts da. */
const read = (): CheckItem[] | null => {
  const raw = local.getJson<unknown>(KEY);
  return Array.isArray(raw) ? raw.filter(isItem).map((x) => ({ ...x, meta: x.meta && typeof x.meta === 'object' ? x.meta : {} })) : null;
};
/** Kennungen, die nach dem letzten Lesen oder Schreiben in der Ablage standen; `null` = nicht beschreibbar, dann gilt nur der Stand dieser Ansicht. */
let filed: ReadonlySet<string> | null = null;
const load = (): CheckItem[] => {
  const list = read() ?? [];
  filed = new Set(list.map((x) => x.id));
  return list;
};

export const useChecks = create<{ items: readonly CheckItem[] }>(() => ({ items: load() }));

/**
 * Frischer Stand über alle Tabs: die Ablage gilt (jede Änderung steht sofort dort), dazu, was nur hier steht. Fehlt dort etwas, das schon dort stand,
 * hat ein anderer Tab es weggewischt: es kommt nicht wieder. Neues eines anderen Tabs läuft drüben, nicht noch einmal hier.
 */
function current(): CheckItem[] {
  const mine = useChecks.getState().items;
  const known = filed;
  const there = known && read();
  if (!known || !there) return [...mine];
  const ids = new Set(there.map((x) => x.id));
  for (const x of there) if (!mine.some((m) => m.id === x.id)) started.add(x.id);
  // Ab jetzt bekannt: wischt der andere Tab es später weg, darf dieser es nicht zurückschreiben.
  filed = new Set([...known, ...ids]);
  return [...there, ...mine.filter((x) => !ids.has(x.id) && !known.has(x.id))];
}

function change(fn: (items: CheckItem[]) => CheckItem[]): void {
  let list = fn(current());
  while (list.length > CHECKS_KEEP) {
    const i = list.findIndex((x) => x.state === 'done' && x.booked);
    if (i < 0) break;
    list = list.filter((_, k) => k !== i);
  }
  useChecks.setState({ items: list });
  const ok = local.set(KEY, JSON.stringify(list));
  filed = ok ? new Set(list.map((x) => x.id)) : null;
  if (!ok) logWarn('ai:checks', new Error('Ablage nicht beschreibbar'));
}

const patch = (id: string, p: Partial<CheckItem>): void => change((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
const drop = (id: string): void => change((l) => l.filter((x) => x.id !== id));
const find = (id: string): CheckItem | undefined => useChecks.getState().items.find((x) => x.id === id);

/** Art anmelden. Was von dieser Art noch offen ist, läuft danach weiter (sobald erlaubt). */
export function defineCheck<V, O>(def: CheckDef<V, O>): void {
  defs.set(def.kind, def as unknown as CheckDef<unknown, unknown>);
  resumeChecks();
}

/** Text zur Prüfung abgeben; kehrt sofort zurück. Aufruf im Klick. */
export function submitCheck(kind: string, vars: unknown, meta: Readonly<Record<string, unknown>> = {}): string {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  change((l) => [...l, { id, kind, t: Date.now(), state: 'open', vars, meta }]);
  void run(id, false);
  return id;
}

/** „Erneut versuchen“ (nur auf Tipp). */
export function retryCheck(id: string): void {
  const it = find(id);
  if (!it || it.state !== 'failed') return;
  change((l) => l.map((x) => (x.id === id ? { id: x.id, kind: x.kind, t: x.t, state: 'open' as const, vars: x.vars, meta: x.meta } : x)));
  void run(id, true);
}

/** Karte wegwischen: gelesen (oder verworfen). Eine laufende Prüfung bleibt; ein fertiges, noch nicht gebuchtes Ergebnis bleibt unsichtbar liegen. */
export function dismissCheck(id: string): void {
  const it = find(id);
  if (!it || it.state === 'open') return;
  if (it.state === 'done' && !it.booked) {
    patch(id, { gone: true });
    return;
  }
  drop(id);
}

/** Antworttext bis hierher je laufender Prüfung (roh; `readPartial` liest das fertige Urteil daraus). Nur Anzeige, nie gebucht, nicht gespeichert. */
export const useCheckText = create<Readonly<Record<string, string>>>(() => ({}));
const dropText = (id: string): void => useCheckText.setState((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== id)), true);

async function run(id: string, refresh: boolean): Promise<void> {
  const it = find(id);
  const def = it && defs.get(it.kind);
  if (!it || !def) return;
  started.add(id);
  try {
    const r = await askJson({ template: def.template, vars: it.vars, signal: new AbortController().signal, refresh, onPartial: (text) => useCheckText.setState({ [id]: text }) });
    dropText(id);
    patch(id, { state: 'done', data: r.data });
  } catch (err) {
    if (!isAiFailure(err)) logError('ai:checks', err, it.kind);
    dropText(id);
    patch(id, { state: 'failed', error: (isAiFailure(err) ? err.messageKey : null) ?? 'aiFailed' });
    return;
  }
  await book(id);
}

async function book(id: string): Promise<void> {
  const it = find(id);
  const def = it && defs.get(it.kind);
  if (!it || !def || it.state !== 'done' || it.booked) return;
  try {
    await def.done?.({ id: it.id, t: it.t, vars: it.vars, meta: it.meta, data: it.data });
    if (find(id)?.gone) drop(id);
    else patch(id, { booked: true });
  } catch (err) {
    // Beim nächsten Anmelden der Art noch einmal (nicht erst nach einem Neuladen).
    started.delete(id);
    logError('ai:checks', err, `book ${it.kind}`);
  }
}

const allowed = (): boolean => {
  const s = useCapabilities.getState();
  return selectAiAvailable(s) && s.sampleConfirmed;
};

/** Offenes aus einer früheren Ansicht fortsetzen und nicht Gebuchtes nachbuchen; jede Abgabe höchstens einmal je Ansicht. */
export function resumeChecks(): void {
  // Erst nachsehen, was ein anderer Tab inzwischen fertig hat (sonst würde es hier noch einmal gefragt und gebucht).
  const now = current();
  if (JSON.stringify(now) !== JSON.stringify(useChecks.getState().items)) useChecks.setState({ items: now });
  for (const it of now) {
    if (started.has(it.id) || !defs.has(it.kind)) continue;
    if (it.state === 'done' && !it.booked) {
      started.add(it.id);
      void book(it.id);
    } else if (it.state === 'open' && allowed()) void run(it.id, false);
  }
}

/** Einmal beim Start (app/boot.ts): sobald Claude in dieser Ansicht geantwortet hat, läuft Offenes weiter. */
export function installChecks(): () => void {
  resumeChecks();
  return useCapabilities.subscribe((s, prev) => {
    if (s.sampleConfirmed && !prev.sampleConfirmed) resumeChecks();
  });
}

/** Nur für Tests: wie nach einem Neuladen der Seite. */
export function reloadChecksForTests(): void {
  defs.clear();
  started.clear();
  useChecks.setState({ items: load() });
}
