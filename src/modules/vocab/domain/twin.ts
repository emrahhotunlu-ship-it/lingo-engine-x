import { type Gap, posOf, sentencesOf, usableSentences } from './card';
import { type Check, type CheckDict, inflections } from './check';
import { baseAnswer, type CardModel, headOf } from './flow';
import { phraseKey, sensePhrases, swapsOf } from './senseGroup';
import { deAll, meaningsOf } from './senses';
import type { Lex, Outcome } from './types';

// Fairness bei gleicher Bedeutung (Emrah 26.12.2026): Auf „Alles in allem“ passen *all things considered* und *on balance*. Tippt er die andere
// Wendung, ist das kein Fehler, sondern „Auch richtig“ (`syn`, Hinweis „{given} passt hier auch. Geübt wird aber …“). Rein.
//  - Austauschbar laut gepflegter Liste (content/senseGroups.ts): immer ohne Satz; im Satz nur an einer Stelle, an der die Liste passt.
//  - Eine andere EIGENE Karte mit genau derselben deutschen Bedeutung: ohne Satz bei einer gemeinsamen Bedeutung (gleiche Wortart); im Satz nur
//    Wendungen, die beide frei stehen (Satzanfang, zwischen Kommas). Inhaltswörter im Satz nur, wenn die ganze deutsche Vorgabe dieselbe ist:
//    „Mangel“ allein genügt nicht (*A shortage of installers* – *defect* ist dort falsch).
// Fehler bleiben: Verwechslungspaare, falsche Freunde, andere Partikel, falsche Verbindungen der Lehrer-Liste, die Kontrastkarte, die Wortfamilie,
// Hör-Karten und Karten, auf denen Anfangsbuchstaben stehen (dort ist die Antwort eindeutig).

export type OwnCard = { path: string; doc: Record<string, unknown>; lex: Lex };
export type FairCtx = { own: () => Iterable<OwnCard>; dict: CheckDict; nowMs: number; sbGate: unknown };

const TRAP_NOTES: ReadonlySet<string> = new Set(['pair', 'ff', 'particle', 'sense']);
/** Urteile, die schon passen oder keine Antwort sind; ein Ausweichwort hat die Lehrkraft bewusst als „zu ungenau“ eingestuft. */
const DONE: ReadonlySet<Outcome> = new Set<Outcome>(['ok', 'syn', 'evade', 'dunno', 'unfair', 'asr', 'odd']);
/** Nur „falsches Wort“ kann eine andere eigene Karte sein; Form-, Muster- und Tippfehler betreffen das gesuchte Wort. */
const OTHER_WORD: ReadonlySet<Outcome> = new Set<Outcome>(['wrong', 'other', 'colloc']);

/** Steht die Lücke frei – am Satzanfang oder von Satzzeichen (bzw. *but/and/so* und Komma) eingefasst? Dort passen Satz-Wendungen aller Art. */
export function standsFree(g: Gap): boolean {
  if (g.split) return false;
  const i = g.segs.findIndex((s) => s.t === 'gap');
  const text = (from: number, to?: number) => g.segs.slice(from, to).map((s) => s.s).join('');
  const before = text(0, i).trimEnd();
  if (!before || /[.!?:;–—]["'”’)]*$/.test(before)) return true;
  const after = text(i + 1);
  return (/[,(]$/.test(before) || /(?:^|\s)(?:and|but|so|yet)$/i.test(before)) && (!after.trim() || /^\s*[,;:.!?)–—]/.test(after));
}

/** Beugung von `form` gegenüber der Grundform `base`: `''` gleich, `s`/`ed`/`ing` ein regelmäßig gebeugtes Wort, `null` etwas anderes. */
function inflOf(form: string, base: string): '' | 's' | 'ed' | 'ing' | null {
  if (form === base) return '';
  const a = form.split(' ');
  const b = base.split(' ');
  const diff = a.length === b.length ? a.flatMap((w, i) => (w === b[i] ? [] : [i])) : [];
  if (diff.length !== 1) return null;
  const w = a[diff[0]!]!;
  if (!inflections(b[diff[0]!]!).has(w)) return null;
  return w.endsWith('ing') ? 'ing' : w.endsWith('ed') ? 'ed' : w.endsWith('s') ? 's' : null;
}

/** „a/an“ vor der Lücke verrät den Anlaut; ein Wort, das nicht dazu passt, passt nicht in den Satz. */
const articleFits = (g: Gap, given: string): boolean => (g.before === 'a' ? !/^[aeiou]/.test(given) : g.before === 'an' ? /^[aeiou]/.test(given) : true);

const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length > 0 && a.length === b.length && a.every((x) => b.includes(x));

export function fairCheck(m: CardModel, given: string, c: Check, x: FairCtx): Check {
  if ((m.mode !== 'gap' && m.mode !== 'nosent') || m.form === 'contrast' || m.fam || m.firstLetters) return c;
  if (DONE.has(c.outcome) || (c.note && TRAP_NOTES.has(c.note))) return c;
  const us = (s: string) => phraseKey(x.dict.toUS(s));
  const g = us(given);
  if (!g || [...(m.target.colloc ?? []), ...(m.target.prep ?? [])].some((w) => us(w) === g)) return c;
  const gap = m.mode === 'gap' ? (m.sentence?.gap ?? null) : null;
  if (gap?.split) return c;
  const base = us(baseAnswer(m.head));
  /** Form der gesuchten Antwort im Satz (ohne Satz: Grundform). */
  const form = gap ? inflOf(us(m.answer), base) : '';
  if (form === null) return c;
  const syn: Check = { outcome: 'syn', hit: given.trim(), note: 'own' };
  const free = !gap || standsFree(gap);

  for (const s of swapsOf(m.head, m.de)) if ((s.slot === 'frame' || free) && s.members.some((w) => inflOf(g, w) === form)) return syn;
  if (!OTHER_WORD.has(c.outcome)) return c;

  const want = sensePhrases(m.de);
  if (!want.length) return c;
  const cards = [...x.own()];
  const pair = cards.find((o) => o.path === m.path)?.lex.pair ?? null;
  const noArt = (s: string) => s.replace(/^(?:an?|the) /, '');
  const word = (p: ReturnType<typeof posOf>) => p === 'noun' || p === 'verb' || p === 'adj';
  for (const o of cards) {
    if (o.path === m.path || o.path === pair || o.lex.pair === m.path) continue;
    const head = headOf(o.path, o.doc);
    const h = us(baseAnswer(head));
    if (!h || inflOf(noArt(g), noArt(h)) !== form) continue;
    if (m.teach.pair && us(m.teach.pair) === h) continue;
    const pos = posOf(o.doc.pos);
    if (!gap) {
      if ((!pos || !m.pos || pos === m.pos) && sensePhrases(deAll(o.doc)).some((p) => want.includes(p))) return syn;
      continue;
    }
    if (free && !word(m.pos) && !word(pos)) {
      if (!sensePhrases(deAll(o.doc)).some((p) => want.includes(p))) continue;
      if (usableSentences(sentencesOf(o.doc, x.nowMs, x.sbGate), head, o.lex.k === 'pv').ok.some((s) => standsFree(s.gap))) return syn;
      continue;
    }
    if (pos && pos === m.pos && articleFits(gap, g) && meaningsOf(o.doc).some((n) => sameSet(sensePhrases(n.de), want))) return syn;
  }
  return c;
}
