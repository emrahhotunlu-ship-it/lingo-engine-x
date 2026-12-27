import type { SwapList } from '../content/senseGroups';
import { type Gap, infinitiveTo, posOf } from './card';
import { type Check, type CheckDict, inflections, normalize, PREPOSITIONS } from './check';
import { baseAnswer, type CardModel, headOf, neverTwins, partsDe, samePartDe } from './flow';
import { phraseKey, type Swap, swapsOf } from './senseGroup';
import { deAll } from './senses';
import type { Lex, Outcome } from './types';

// Fairness bei gleicher Bedeutung (Emrah 26.12.2026): Auf „Alles in allem“ passen *all things considered* und *on balance*. Tippt er die andere
// Wendung, ist das kein Fehler, sondern „Auch richtig“ (`syn`). Rein. Nach Gegenlesung und Code-Prüfung (27.12.2026):
//  - MIT SATZ zählt nur die gepflegte Liste austauschbarer Wendungen (content/senseGroups.ts `swap`), und nur dort, wo sie hinpasst (`slotFits`).
//    Eine gemeinsame deutsche Bedeutung genügt nicht: *A shortage of installers* – *defect* heißt auch „Mangel“ und ist dort falsch. Falsches
//    Englisch grün zu zeigen wäre schlimmer als ein Fehler, gegen den es „War das auch richtig?“ gibt.
//  - OHNE SATZ zählt auch eine andere EIGENE Karte mit derselben deutschen Bedeutung (`Check.de`, Warum: „… kann auch „…“ heißen“).
// Fehler bleiben: Verwechslungspaare, falsche Freunde, andere Partikel, falsche Verbindungen der Lehrer-Liste, die Kontrastkarte, die Wortfamilie,
// Hör-Karten und Karten, auf denen Anfangsbuchstaben stehen (dort ist die Antwort eindeutig).

export type OwnCard = { path: string; doc: Record<string, unknown>; lex: Lex };
export type FairCtx = { own: () => Iterable<OwnCard>; dict: CheckDict };

const TRAP_NOTES: ReadonlySet<string> = new Set(['pair', 'ff', 'particle', 'sense']);
/** Urteile, die schon passen oder keine Antwort sind; ein Ausweichwort hat die Lehrkraft bewusst als „zu ungenau“ eingestuft. */
const DONE: ReadonlySet<Outcome> = new Set<Outcome>(['ok', 'syn', 'evade', 'dunno', 'unfair', 'asr', 'odd']);
/** Nur „falsches Wort“ kann eine andere eigene Karte sein; Form-, Muster- und Tippfehler betreffen das gesuchte Wort. */
const OTHER_WORD: ReadonlySet<Outcome> = new Set<Outcome>(['wrong', 'other', 'colloc']);

const textOf = (g: Gap, from: number, to?: number): string => g.segs.slice(from, to).map((s) => s.s).join('');
/** Text vor der Lücke (ohne ein „to“ direkt davor, wenn `to`) und danach. */
function around(g: Gap, to: boolean): { before: string; after: string } {
  const i = g.segs.findIndex((s) => s.t === 'gap');
  const before = textOf(g, 0, i).trimEnd();
  return { before: to ? before.replace(/(?:^|\s)to$/i, '').trimEnd() : before, after: textOf(g, i + 1) };
}

/** Passt eine Wendung dieser Art an die Stelle der Lücke? (Arten: content/senseGroups.ts) `to` = vor der Lücke steht das „to“ der Wendung. */
export function slotFits(slot: SwapList['slot'], g: Gap, to = false): boolean {
  if (slot === 'frame') return true;
  const { before, after } = around(g, to);
  // Ohne „that“ muss der Nebensatz gleich folgen: *There is a good chance the price goes up*, nicht *… a good chance of winning*.
  if (slot === 'clause') return / that$/i.test(g.answer) || (/^\s*[\w']/.test(after) && !PREPOSITIONS.has(normalize(g.after ?? '')));
  const first = !before || /[.!?:;–—]["'”’)]*$/.test(before);
  if (slot === 'start') return first;
  const closed = !after.trim() || /^\s*["'”’]?[,;:.!?)–—]/.test(after);
  return closed && (first || /[,(]$/.test(before) || /(?:^|\s)(?:and|but|so|yet)$/i.test(before));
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

/** Wiederholt die Eingabe das Wort direkt neben der Lücke („that that“, „to to“)? */
function doubles(g: Gap, given: string): boolean {
  const { before, after } = around(g, false);
  const w = given.split(' ');
  return (/^\s*[\w']/.test(after) && !!g.after && normalize(g.after) === w.at(-1)) || (/[\w']$/.test(before) && !!g.before && normalize(g.before) === w[0]);
}

const noTo = (s: string): string => s.replace(/^to (?=\S)/, '');

/**
 * Steht die Eingabe in derselben Liste austauschbarer Wendungen? `fits`: ja, und im Satz auch in derselben Form und an einer passenden Stelle ·
 * `misplaced`: in der Liste, aber nicht an dieser Stelle · `null`: nicht in der Liste.
 */
function inSwap(m: CardModel, given: string, us: (s: string) => string): 'fits' | 'misplaced' | null {
  const judge = (hits: readonly Swap[], ok: (s: Swap) => boolean) => (hits.some(ok) ? 'fits' : hits.length ? 'misplaced' : null);
  const { key, inf, lists, off } = swapsOf(m.head, m.de);
  if (!lists.length) return off.some((s) => s.members.includes(given)) ? 'misplaced' : null;
  if (m.mode !== 'gap') {
    const g = inf ? noTo(given) : given;
    return judge(lists.filter((s) => s.members.includes(g)), () => true);
  }
  const gap = m.sentence?.gap;
  if (!gap || gap.split) return null;
  const answer = us(m.answer);
  const toBefore = normalize(gap.before ?? '') === 'to';
  // „To [sum up], …“: das „to“ der Wendung steht schon im Satz, also passt nur eine andere Wendung mit „to“ (*to summarize*, nicht *in summary*).
  if (!inf && toBefore && key === `to ${answer}`) {
    const g = `to ${noTo(given)}`;
    return judge(lists.filter((s) => s.members.includes(g)), (s) => slotFits(s.slot, gap, true));
  }
  // Ein mitgetipptes „to“, das schon vor der Lücke steht, stört beim gesuchten Wort nicht – hier also auch nicht.
  const g = toBefore ? noTo(given) : given;
  const form = inflOf(answer, key);
  if (form === null) return null;
  const hits = lists.filter((s) => s.members.some((w) => inflOf(g, w) === form));
  return judge(hits, (s) => slotFits(s.slot, gap) && !doubles(gap, g));
}

/** Nur ohne Satz: andere eigene Karte derselben Bedeutung; liefert diese Bedeutung, wie sie auf der gefragten Karte steht. */
function ownMeaning(m: CardModel, given: string, x: FairCtx, us: (s: string) => string): string | null {
  const want = partsDe(m.de);
  if (!want.length) return null;
  const cards = [...x.own()];
  const pair = cards.find((o) => o.path === m.path)?.lex.pair ?? null;
  const noArt = (s: string) => s.replace(/^(?:an?|the) /, '');
  const g = noArt(given);
  const base = us(baseAnswer(m.head));
  for (const o of cards) {
    if (o.path === m.path || o.path === pair || o.lex.pair === m.path) continue;
    const head = headOf(o.path, o.doc);
    const pos = posOf(o.doc.pos);
    const h = noArt(us(baseAnswer(head)));
    // Infinitiv-„to“ ist bei Verben nie Pflicht; sonst gehört es zur Wendung (*to begin with*).
    if (!h || (pos === 'verb' || infinitiveTo(head) ? noTo(g) !== noTo(h) : g !== h)) continue;
    if ((m.teach.pair && us(m.teach.pair) === h) || neverTwins(base, h) || (pos && m.pos && pos !== m.pos)) continue;
    const have = partsDe(deAll(o.doc));
    const hit = want.find((p) => have.some((q) => samePartDe(p, q, !!pos && !!m.pos)));
    if (hit) return hit.text;
  }
  return null;
}

export function fairCheck(m: CardModel, given: string, c: Check, x: FairCtx): Check {
  if ((m.mode !== 'gap' && m.mode !== 'nosent') || m.form === 'contrast' || m.fam || m.firstLetters) return c;
  // Zwei Arten von „Auch richtig“ werden noch einmal angesehen: ein Wörterbuch-Treffer ohne Satz („kann auch … heißen“ → „passt hier auch“, wenn
  // die Liste die Wendung kennt) und die `syn`-Angabe der Lehrer-Charge – sie gilt für den Satz der Charge, nicht für jeden Satz der Karte
  // (*As a result of the delay* – nicht *consequently*).
  const teacher = m.mode === 'gap' && c.outcome === 'syn' && !c.note;
  if ((DONE.has(c.outcome) && c.note !== 'dict' && !teacher) || (c.note && TRAP_NOTES.has(c.note))) return c;
  const us = (s: string) => phraseKey(x.dict.toUS(s));
  const g = us(given);
  if (!g || [...(m.target.colloc ?? []), ...(m.target.prep ?? [])].some((w) => us(w) === g)) return c;
  const listed = inSwap(m, g, us);
  if (teacher) return listed === 'misplaced' ? { outcome: 'wrong' } : c;
  if (listed === 'fits') return { outcome: 'syn', hit: given.trim(), note: 'swap' };
  if (m.mode === 'gap' || !OTHER_WORD.has(c.outcome)) return c;
  const de = ownMeaning(m, g, x, us);
  return de ? { outcome: 'syn', hit: given.trim(), note: 'own', de } : c;
}
