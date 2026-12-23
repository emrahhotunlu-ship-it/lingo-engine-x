import { exDeKey } from '../domain/srs/exDeKey';
import { useCapabilities } from '../platform/capabilities';
import { logWarn } from '../platform/diagnostics';
import { onSpeechPlan } from '../platform/speech';
import { KEY_PREFIX, local } from '../platform/storage';
import { sentencesDe, SENTENCE_DE_MAX, SENTENCES_DE_MAX } from '../prompts/sentenceDe';
import { askJson } from './gate';
import { selectAiAvailable } from './scope';
import { isAiFailure } from './types';

// Deutsche Sätze vorab (Offensive O2: „vorher da statt hinterher warten“). Zwei Teile:
//  1. Ablage im Browser: einmal geholte Übersetzungen (Karte „Auf Deutsch“, Vorab-Anfrage) sind beim nächsten Mal sofort da. Nur Bequemlichkeit, kein
//     Lernstand; fehlt die Ablage, wird neu gefragt.
//  2. Vorab-Anfrage: Die Lernrunde nennt der Sprachausgabe ohnehin die Texte der nächsten Karten (`planSpeech`). Sätze ohne gespeicherte Übersetzung
//     (`exDe` an der Karte, Ablage) gehen gesammelt in EINE Hintergrund-Anfrage je Lernrunde – erst nach einem beantworteten Nutzer-Aufruf (nie ein
//     Zustimmungsdialog ungefragt), im Tagesbudget, in einer Tipp-Pause (gate.ts).

const KEY = `${KEY_PREFIX}satz-de`;
const KEEP = 300;
/** Ab so vielen fehlenden Sätzen lohnt sich eine Anfrage. */
const MIN_BATCH = 2;

let mem: Map<string, string> | null = null;

function all(): Map<string, string> {
  if (mem) return mem;
  const raw = local.getJson<unknown>(KEY);
  mem = new Map();
  if (Array.isArray(raw)) {
    for (const x of raw as unknown[]) {
      if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && x[1]) mem.set(x[0], x[1]);
    }
  }
  return mem;
}

export const knownDe = (en: string): string | null => all().get(exDeKey(en)) ?? null;

export function rememberDe(pairs: ReadonlyArray<readonly [en: string, de: string]>): void {
  const m = all();
  for (const [en, de] of pairs) {
    const k = exDeKey(en);
    m.delete(k);
    m.set(k, de.trim());
  }
  while (m.size > KEEP) m.delete(m.keys().next().value as string);
  local.set(KEY, JSON.stringify([...m]));
}

/** Ein ganzer englischer Satz (keine Wörter, Wortpaare, Satzteile vor einer Lücke). */
export function isWholeSentence(s: string): boolean {
  const t = s.trim();
  return t.length <= SENTENCE_DE_MAX && t.split(/\s+/).length >= 4 && /^["“'(]?[A-Z0-9]/.test(t) && /[.!?]["”')]?$/.test(t) && !/_{2,}/.test(t);
}

/** Übersetzungen, die schon an Karten gespeichert sind (`exDe`-Schlüssel); der Aufrufer reicht sie herein. */
type StoredKeys = () => ReadonlySet<string>;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const plain = (s: string): string => s.replace(/\[([^\]]*)\]/g, '$1');

/** Schlüssel aller an Karten gespeicherten Satz-Übersetzungen: `exDe` und die Sätze mit eigener Übersetzung (`wx`, `xEx`, `col`, `mns`). */
export function storedDeKeys(docs: Iterable<Readonly<Record<string, unknown>>>): Set<string> {
  const out = new Set<string>();
  const add = (list: unknown): void => {
    if (!Array.isArray(list)) return;
    for (const x of list as unknown[]) {
      if (!x || typeof x !== 'object') continue;
      const o = x as Record<string, unknown>;
      const en = str(o.en) || str(o.ex);
      if (en && (str(o.exDe) || str(o.de))) out.add(exDeKey(plain(en)));
      add(o.wx);
      add(o.col);
    }
  };
  for (const d of docs) {
    if (d.exDe && typeof d.exDe === 'object') for (const k of Object.keys(d.exDe)) out.add(k);
    for (const f of [d.wx, d.xEx, d.mns]) add(f);
  }
  return out;
}

let wanted: string[] = [];
let busy = false;
let stored: StoredKeys = () => new Set();

const ready = (): boolean => {
  const s = useCapabilities.getState();
  return selectAiAvailable(s) && s.sampleConfirmed && !s.backgroundPaused;
};

async function fetchWanted(): Promise<void> {
  if (busy || !ready()) return;
  const have = stored();
  wanted = wanted.filter((s) => !knownDe(s) && !have.has(exDeKey(s)));
  const batch = wanted.slice(0, SENTENCES_DE_MAX);
  if (batch.length < MIN_BATCH) return;
  busy = true;
  // Jeder Satz höchstens einmal je Ansicht: nach einem Fehler fragt der Knopf „Auf Deutsch“.
  wanted = wanted.slice(batch.length);
  try {
    const { data } = await askJson({ template: sentencesDe, vars: { sentences: batch }, signal: new AbortController().signal, priority: 'background' });
    rememberDe(batch.flatMap((en, i) => (data.de[i] ? [[en, data.de[i]] as const] : [])));
  } catch (err) {
    if (!isAiFailure(err)) logWarn('ai:sentences-de', err);
  } finally {
    busy = false;
  }
}

const seen = new Set<string>();

/** Sätze der nächsten Karten vormerken und, wenn erlaubt, gesammelt holen. */
export function planSentencesDe(texts: readonly string[]): void {
  for (const raw of texts) {
    const s = raw.trim();
    const k = exDeKey(s);
    if (seen.has(k) || !isWholeSentence(s)) continue;
    seen.add(k);
    wanted.push(s);
  }
  void fetchWanted();
}

/** Einmal beim Start (app/boot.ts). Liefert das Abmelden. */
export function installSentencesDe(storedKeys: StoredKeys): () => void {
  stored = storedKeys;
  const off = onSpeechPlan((texts) => planSentencesDe(texts));
  // Die erste beantwortete Frage dieser Ansicht erlaubt Hintergrund-Anfragen: Vorgemerktes jetzt holen.
  const unsub = useCapabilities.subscribe((s, prev) => {
    if (s.sampleConfirmed && !prev.sampleConfirmed) void fetchWanted();
  });
  return () => {
    off();
    unsub();
  };
}

/** Nur für Tests. */
export function resetSentencesDe(): void {
  mem = null;
  wanted = [];
  busy = false;
  stored = () => new Set();
  seen.clear();
}
