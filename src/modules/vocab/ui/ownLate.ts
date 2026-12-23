import type { LateItem, VocabAi, VocabLate } from '../aiPort';
import { lexOf } from '../data/lex';
import { writeOwnLate } from '../data/store';
import type { UseInput } from '../domain/apply';
import { Catalog } from '../domain/catalog';
import { answerOfUse } from '../domain/use';
import { OS_TEXT_MAX } from '../domain/types';
import { vocabCfg } from '../api';
import type { UseVerdict, VocabTarget } from '../prompts/common';
import { earlyVerdict, isEvade, type WordJudgement } from '../prompts/judge';
import { ownSentence, type OwnSentenceOut, type OwnSentenceVars } from '../prompts/ownSentence';
import { dayKey, logWarn } from '../shared';

// Eigener Satz, ohne zu warten (Offensive O8; Vorbild modules/apply/ui/bridgeCheck.ts). Die Karte gibt den Satz ab, Emrah lernt weiter.
// Wer bucht: Solange die Runde lebt, hält sie die Abgabe (`hold`) und bucht selbst, damit ihr Stand im Speicher stimmt; auf der Karte gilt so auch
// „War das auch richtig?“. Ist die Runde weg (✕, Seite zu, Neuladen), bucht `done` hier. Beides rechnet mit dem Zeitpunkt der Abgabe, deshalb zählt
// ein Satz nie doppelt; erst nach dem Speichern gilt die Abgabe als gebucht, deshalb geht keiner verloren.

export const OWN_CHECK = 'own';

/** Was eine Abgabe zum Buchen und Zeigen braucht (Felder dieser App-Fassung; Ablage im Browser). */
export type OwnMeta = {
  path: string;
  /** Wort, wie die Karte es zeigt. */
  word: string;
  /** Gefragte Bedeutung (Anzeige). */
  de?: string;
  sentence: string;
  /** Zeitpunkt der Abgabe: Schlüssel der Buchung. */
  now: number;
  /** Stufe beim Schreiben. */
  lv: number;
  ms: number;
  spoken: boolean;
  /** Zählt im Tagesplan. */
  planned: boolean;
  /** Nur Beleg, ohne Planwirkung. */
  evidence: boolean;
};

export function ownMeta(it: Pick<LateItem, 'kind' | 'meta'>): OwnMeta | null {
  const m = it.meta;
  const ok = it.kind === OWN_CHECK && typeof m.path === 'string' && typeof m.word === 'string' && typeof m.sentence === 'string' && typeof m.now === 'number' && typeof m.lv === 'number';
  return ok ? (m as unknown as OwnMeta) : null;
}
export const ownResult = (it: LateItem): OwnSentenceOut | null => (it.state === 'done' && it.data ? (it.data as OwnSentenceOut) : null);

/** Buchungs-Eingabe aus Abgabe und Urteil (Runde und Hintergrund rechnen gleich). */
export function ownInput(m: OwnMeta, w: Pick<WordJudgement, 'v' | 'err' | 'at'>): UseInput {
  const sent = m.sentence.trim();
  return { t: m.now, form: 'own', v: w.v, err: w.err, at: w.at, evade: isEvade(w), spoken: m.spoken, lvAt: m.lv, evidenceOnly: m.evidence, ...(sent.length <= OS_TEXT_MAX ? { sent } : {}) };
}

const holds = new Map<string, { p: Promise<boolean>; end: (booked: boolean) => void }>();
/** Die Runde bucht diese Abgabe selbst (bis `release`). */
export function hold(id: string): void {
  let end: (b: boolean) => void = () => undefined;
  const p = new Promise<boolean>((r) => (end = r));
  holds.set(id, { p, end });
}
/** `booked`: die Runde hat gebucht (gespeichert oder als Entwurf gesichert); sonst übernimmt `done`. */
export function release(id: string, booked: boolean): void {
  holds.get(id)?.end(booked);
  holds.delete(id);
}

async function bookOwn(id: string, meta: Readonly<Record<string, unknown>>, out: OwnSentenceOut): Promise<void> {
  const h = holds.get(id);
  if (h && (await h.p)) return;
  const m = ownMeta({ kind: OWN_CHECK, meta });
  if (!m) {
    logWarn('vocab:own-late', { message: 'Abgabe ohne lesbare Angaben' }, id);
    return;
  }
  const { evidenceCtx, liveReady } = await import('./evidenceCtx');
  await liveReady();
  const env = await evidenceCtx();
  const cfg = vocabCfg(env?.profile ?? null);
  if (!env || cfg.mod !== 1) throw new Error('Wörter-App nicht bereit');
  const items = [];
  let i = 0;
  for (const [path, doc] of env.docs) {
    const lex = lexOf(doc);
    if (lex) items.push({ path, lex, order: i++ });
  }
  const cat = new Catalog(items);
  const lex = cat.get(m.path)?.lex;
  // Wort inzwischen gelöscht oder zusammengeführt: nichts zu buchen, der Satz steht trotzdem in der Liste der Ergebnisse.
  if (!lex) return;
  const u = ownInput(m, out);
  await writeOwnLate({ writer: env.writer, device: env.device }, m.path, answerOfUse(u, lex.k, m.ms, false), u, { cfg, cat, med: {}, planned: m.planned && !m.evidence });
}

/** Art anmelden (Runde und beim Start der App): Offenes läuft weiter, Ungebuchtes wird nachgebucht. */
export function defineOwn(late: VocabLate): void {
  late.define<OwnSentenceVars, OwnSentenceOut>({ kind: OWN_CHECK, template: ownSentence, done: ({ id, meta, data }) => bookOwn(id, meta, data) });
}

/** Für die Runde: Abgabe, Beobachten, Urteil zuerst. */
export type OwnLate = {
  submit: (vars: OwnSentenceVars, m: OwnMeta) => string;
  /** Meldet jeden Wechsel nach „fertig“ oder „fehlgeschlagen“; liefert das Abmelden. */
  watch: (id: string, fn: (it: LateItem) => void) => () => void;
  early: (id: string, t: VocabTarget) => UseVerdict | null;
  subscribe: (fn: () => void) => () => void;
  /** Wörter mit einer noch nicht gebuchten Abgabe von diesem Lerntag (kommen in dieser Runde nicht noch einmal). */
  openPaths: (day: string) => string[];
  retry: (id: string) => void;
  dismiss: (id: string) => void;
};

export function ownLateOf(ai: VocabAi): OwnLate | undefined {
  const late = ai.late;
  if (!late) return undefined;
  const find = (id: string) => late.items().find((x) => x.id === id);
  return {
    submit: (vars, m) => {
      const id = late.submit(OWN_CHECK, vars, m);
      hold(id);
      return id;
    },
    watch: (id, fn) => {
      let last: LateItem['state'] = 'open';
      return late.subscribe(() => {
        const it = find(id);
        if (!it || it.state === last) return;
        last = it.state;
        if (it.state !== 'open') fn(it);
      });
    },
    early: (id, t) => {
      const it = find(id);
      const m = it && ownMeta(it);
      return m && it.state === 'open' ? earlyVerdict(t, late.partial(id), { text: m.sentence, spoken: m.spoken }) : null;
    },
    subscribe: late.subscribe,
    openPaths: (day) =>
      late.items().flatMap((it) => {
        const m = ownMeta(it);
        return m && !it.booked && dayKey(m.now) === day ? [m.path] : [];
      }),
    retry: late.retry,
    dismiss: late.dismiss,
  };
}
