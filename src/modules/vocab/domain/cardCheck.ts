import { britishSpelling, dayKey, daysBetween, isDayKey } from '../shared';
import { exampleKey, exDeKey, sentencesOf, usableSentences } from './card';
import { anchorOf, type SentIssue, shapeIssues, unmark, wordCount } from './sentShape';

export { anchorOf, anchorOk, type SentIssue } from './sentShape';

// Polierrunde 2, Q1 „Jede Wort-Karte stimmt“ (docs/umbau/politur-2/plan.md; Emrah F1 = A, 12.12.2026): EINE Kartenprüfung für den Hauptsatz und
// die Sätze einer Wort-Karte. Rein, ohne Datenbank, ohne KI. Dieselbe Funktion gilt
//  - beim Anlegen und Ergänzen (Claude-Sätze `word-know@1`: `sentenceIssues`; „braucht Sätze“ zählt nur einen tauglichen Hauptsatz, `needsKnow`),
//  - in der Runde (was die Karte als unbrauchbar erkennt, geht in das Sammel-Dokument `vmod/health` statt verloren),
//  - im Bestand (Bericht über alle Karten) und als Regel für die Pflege-Routine (neue Hauptsätze müssen sie bestehen).
// Hart (`HARD`) = die Karte braucht einen neuen Hauptsatz; weich = Hinweis für die Pflege, die Karte bleibt brauchbar.

type Doc = Record<string, unknown>;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** Gründe an einer Karte: die des Hauptsatzes und diese. */
export type CardIssue =
  | SentIssue
  /** Kein Hauptsatz (`ex`, bei Wendungen auch `src.upgraded`). */
  | 'no_sentence'
  /** Kein einziger nutzbarer Satz für Abfragen (die Karte käme nur als nackte Übersetzung). */
  | 'no_usable'
  /** Keine deutsche Übersetzung des Hauptsatzes (weich: „Auf Deutsch“ holt sie auf Tipp). */
  | 'no_de'
  /** Wortart fehlt (nur Wörter, nicht Wendungen; weich). */
  | 'no_pos'
  /** Eine weitere Bedeutung (`mns`) hat keinen eigenen Satz (weich). */
  | 'sense_no_sentence'
  /** Sätze der Karte, in denen die App das Stichwort nicht findet (`usableSentences.skipped`; weich). */
  | 'skipped';

/** Diese Gründe heißen: neuer Hauptsatz nötig (Q1 Punkt 2, Erfolgskriterium „0 Karten mit kein Satz, Bruchstück, Markierung, britisch“). */
export const HARD: ReadonlySet<CardIssue> = new Set<CardIssue>(['no_sentence', 'no_usable', 'fragment', 'multi', 'too_long', 'head_missing', 'mark_partial', 'british', 'off_work']);

/** Neue Hauptsätze der Pflege (Lehrer, Routine): so lang dürfen sie sein (Emrah F1 = A „kurz“). */
export const MAIN_MIN_WORDS = 8;
export const MAIN_MAX_WORDS = 18;

/**
 * Gründe an EINEM Satz (Rohsatz, darf die Markierung `[…]` tragen). Leer = in Ordnung. `head` = Stichwort der Karte, `pv` = Phrasal Verb.
 * Form und Markierung prüft `shapeIssues` (sentShape.ts), dazu hier die britische Schreibung (Liste des Validators G0).
 */
export function sentenceIssues(raw: string, head: string, o: { pv?: boolean } = {}): SentIssue[] {
  const out = shapeIssues(raw, head, o);
  if (britishSpelling(raw.replace(/\[([^\]]*)\]/g, '$1'))) {
    const k = out.indexOf('off_work');
    out.splice(k < 0 ? out.length : k, 0, 'british');
  }
  return out;
}

/** Ist ein neuer Hauptsatz der Pflege tauglich? Alle Satzregeln, dazu 8–18 Wörter (Q1: „kurzer Business-Satz“). Leer = ja. */
export function mainSentenceIssues(raw: string, head: string, o: { pv?: boolean } = {}): (SentIssue | 'length')[] {
  const out: (SentIssue | 'length')[] = sentenceIssues(raw, head, o);
  const n = wordCount(unmark(raw).en);
  if (n < MAIN_MIN_WORDS || n > MAIN_MAX_WORDS) out.push('length');
  return out;
}

export type CardCheck = {
  /** Alle Gründe, ohne Doppel, in fester Reihenfolge. */
  issues: CardIssue[];
  /** Mindestens ein harter Grund: neuer Hauptsatz nötig. */
  hard: boolean;
  /** Hauptsatz wie gespeichert (mit Klammern) oder `''`. */
  anchor: string;
  /** Zahl der Sätze ohne auffindbares Stichwort (`usableSentences.skipped`). */
  skipped: number;
  /** Zahl der nutzbaren Abfragesätze. */
  usable: number;
};

const ORDER: readonly CardIssue[] = ['no_sentence', 'no_usable', 'fragment', 'multi', 'too_long', 'head_missing', 'mark_partial', 'british', 'off_work', 'no_de', 'no_pos', 'sense_no_sentence', 'skipped'];

/**
 * Die eine Kartenprüfung. `head` = Stichwort (`word` bzw. `en`), `pv` = Phrasal Verb (Lexem `k === 'pv'`), `nowMs`/`sbGate` wie `sentencesOf`.
 * Ein ausgeblendetes oder zusammengeführtes Doppel wird nicht geprüft (`issues` leer): es wird nie geübt.
 */
export function checkCard(doc: Doc, head: string, o: { chunk?: boolean; pv?: boolean; nowMs?: number; sbGate?: unknown } = {}): CardCheck {
  const chunk = !!o.chunk;
  const pv = !!o.pv;
  if (doc.hidden === true || isObj(doc.merged)) return { issues: [], hard: false, anchor: '', skipped: 0, usable: 0 };
  const found = new Set<CardIssue>();
  const anchor = anchorOf(doc, chunk);
  if (!anchor) found.add('no_sentence');
  else {
    for (const r of sentenceIssues(anchor, head, { pv })) found.add(r);
    const plain = anchor.replace(/\[([^\]]*)\]/g, '$1');
    const exDe = isObj(doc.exDe) ? doc.exDe : {};
    if (!str(exDe[exDeKey(plain)])) found.add('no_de');
  }
  if (!chunk && !str(doc.pos)) found.add('no_pos');
  if (Array.isArray(doc.mns) && doc.mns.some((m) => isObj(m) && !str(m.ex))) found.add('sense_no_sentence');
  const { ok, skipped } = usableSentences(sentencesOf(doc, o.nowMs ?? 0, o.sbGate ?? null), head, pv);
  if (!ok.length) found.add('no_usable');
  // Nur Sätze, die nicht schon als Hauptsatz-Grund zählen (der Hauptsatz ohne Stichwort steht als `head_missing` da).
  const otherSkipped = skipped.filter((s) => !(anchor && exampleKey(s.en) === exampleKey(anchor.replace(/\[([^\]]*)\]/g, '$1'))));
  if (otherSkipped.length) found.add('skipped');
  const issues = ORDER.filter((r) => found.has(r));
  return { issues, hard: issues.some((r) => HARD.has(r)), anchor, skipped: otherSkipped.length, usable: ok.length };
}

/** So viele Lerntage wartet eine neue Karte ohne nutzbaren Satz auf Kartenprüfung und Pflege, bevor sie trotzdem eingeführt wird. */
export const SENT_WAIT_DAYS = 2;

/**
 * Polierrunde 2 Punkt 9 (learning-scientist): Soll eine NEUE Karte mit dem Einführen noch warten? Ja, wenn sie keinen einzigen nutzbaren Abfragesatz hat
 * (dieselbe Prüfung wie `checkCard` → `no_usable`) und vor weniger als `SENT_WAIT_DAYS` Tagen angelegt wurde (`added`, bei Wendungen `created`). In der Zeit
 * ergänzen `word-know` und die Pflege meist einen Satz; danach kommt die Karte trotzdem (Formen ohne Satz). Ohne Anlegetag: nicht warten.
 */
export function waitsForSentence(doc: Doc, head: string, o: { pv?: boolean; nowMs: number; sbGate?: unknown }): boolean {
  if (doc.hidden === true) return false;
  const born = isDayKey(doc.added) ? doc.added : typeof doc.created === 'number' && doc.created > 0 ? dayKey(doc.created) : null;
  if (!born || daysBetween(born, dayKey(o.nowMs)) >= SENT_WAIT_DAYS) return false;
  return usableSentences(sentencesOf(doc, o.nowMs, o.sbGate ?? null), head, !!o.pv).ok.length === 0;
}
