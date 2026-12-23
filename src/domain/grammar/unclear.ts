import type { GrammarAnswer } from '../learn/types';

// „Verstehe ich nicht“ (Offensive O4, Emrah 23.12.2026: „die App checkt das alles nicht“). Rein.
//  - Merker je Muster: `grammar/<thema>.nu = { "<muster>": { n: 2, d: "2026-12-23" } }` (n = Lerntage, d = zuletzt), nur ergänzend, nie gelöscht.
//    Er hebt das Muster in der Wahl der nächsten Aufgaben (`focusDay`) und senkt die Einstiegsstufe in Anwenden.
//  - Wertung: danach zählt eine richtige Antwort nur mit Hilfe, eine falsche nicht gegen Emrah (`aside`: kein BKT-Schritt, kein Fehlersatz).
//  - Leichtere Aufgabe: `easier.ts`.

type Doc = Readonly<Record<string, unknown>>;
export type Unclear = { n: number; d: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PAT = /^[a-z0-9]{2,6}\.[a-z0-9-]{2,32}$/;
export const UNCLEAR_MAX = 99;
export const UNCLEAR_KEYS = 16;
/** So viele Tage lang gilt ein Muster nach „Verstehe ich nicht“ als unsicher. */
export const UNCLEAR_DAYS = 21;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);

export function unclearOf(doc: Doc | null | undefined): Record<string, Unclear> {
  const out: Record<string, Unclear> = {};
  if (!isObj(doc?.nu)) return out;
  for (const [id, v] of Object.entries(doc.nu)) if (isObj(v) && typeof v.n === 'number' && v.n > 0 && typeof v.d === 'string' && DAY.test(v.d)) out[id] = { n: Math.min(UNCLEAR_MAX, Math.floor(v.n)), d: v.d };
  return out;
}

/** Hat Emrah das Muster in den letzten `UNCLEAR_DAYS` Tagen nicht verstanden? */
export function isUnclear(doc: Doc | null | undefined, pat: string, today: string): boolean {
  const e = unclearOf(doc)[pat];
  return !!e && Date.parse(`${today}T12:00:00Z`) - Date.parse(`${e.d}T12:00:00Z`) <= UNCLEAR_DAYS * 86_400_000;
}

/** Patch für `writer.transform` auf dem frischen Thema-Dokument; höchstens einmal je Muster und Lerntag, `null` = nichts zu tun. */
export function unclearPatch(cur: Doc | null | undefined, pat: string, day: string): { nu: Record<string, Unclear> } | null {
  if (!cur || !PAT.test(pat) || !DAY.test(day)) return null;
  if (cur.nu !== undefined && cur.nu !== null && !isObj(cur.nu)) return null;
  const raw = isObj(cur.nu) ? cur.nu : {};
  const e = unclearOf(cur)[pat];
  if (raw[pat] !== undefined && !e) return null;
  if (e && day <= e.d) return null;
  if (!e && Object.keys(raw).length >= UNCLEAR_KEYS) return null;
  return { nu: { [pat]: { n: Math.min(UNCLEAR_MAX, (e?.n ?? 0) + 1), d: day } } };
}

/** Leichtere Aufgabe direkt nach der Erklärung: richtig zählt nur mit Hilfe (kein Aufstieg, kein Tag „ohne Hilfe“). */
export const afterEasier = (a: GrammarAnswer): GrammarAnswer => (a.help.level > 0 ? a : { ...a, help: { ...a.help, level: 1 } });

/** Antwort nach „Verstehe ich nicht“: nie „ohne Hilfe“, nie ein Fehler. */
export function afterUnclear(a: GrammarAnswer): GrammarAnswer {
  // Ein Fehlversuch davor zählt auch nicht mehr („Diese Aufgabe zählt jetzt nicht als Fehler“); sonst wäre richtig danach härter gewertet als falsch.
  const out: GrammarAnswer = { ...a, help: { ...a.help, level: 2 } };
  delete out.firstWrong;
  if (a.verdict === 'correct') return { ...out, grade: Math.min(2, a.grade) as GrammarAnswer['grade'] };
  return a.alt ? out : { ...out, aside: true, lost: true };
}
