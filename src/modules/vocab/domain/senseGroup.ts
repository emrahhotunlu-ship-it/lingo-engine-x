import { SENSE_GROUPS, type SwapList } from '../content/senseGroups';
import { normalize } from './check';
import { canonDe } from './flow';

// Sinngruppen (Emrah 26.12.2026: „warum so viele Wörter mit ähnlichem Sinn?“). Bedeutungs-Zwillinge, die gleichzeitig neu sind, stören sich
// gegenseitig beim Behalten (Tinkham, Waring, Nation). Rein, ohne Uhr und ohne Datenbank:
//  - `senseKeys`: Schlüssel einer Karte. Zwei Karten sind „dieselbe Sinngruppe“, wenn sie mindestens einen Schlüssel teilen.
//      `g:<Gruppe>` aus der gepflegten Liste (content/senseGroups.ts) · `d:<Wortkern>` je deutscher Bedeutung.
//  - `swapWith`: Wendungen, die in der gepflegten Liste als austauschbar gelten (Fairness, domain/twin.ts).
// Wer wann neu drankommt, entscheidet domain/fresh.ts.

/** Ein Komma vor diesen Wörtern trennt keine zweite Bedeutung, sondern gehört zur Wendung („Ich neige zu der Ansicht, dass“). */
const CLAUSE = /,\s*(?=(?:dass|weil|ob|als ob|wenn|um|was|warum|worauf|ist)\b)/gi;

/**
 * Deutsche Bedeutungen einer Karte, vergleichbar gemacht: getrennt an , ; / · „oder“, ohne Klammern, klein, ohne Artikel am Anfang und ohne
 * „dass“ am Ende. Anders als `meaningVariants` bleibt „…, dass“ ein Stück (sonst teilten alle dass-Wendungen die Bedeutung „dass“).
 */
export function sensePhrases(de: string): string[] {
  const out = de
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(CLAUSE, ' ')
    .split(/[,;/·|]|\boder\b/)
    .map((v) => canonDe(v).replace(/ (?:dass|ist)$/, ''))
    .filter(Boolean);
  return [...new Set(out)];
}

const FILL_DE = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'sich', 'etw', 'etwas', 'jdn', 'jdm', 'jemanden', 'jemandem', 'sehr']);
const PREP_DE = new Set(['an', 'auf', 'aus', 'bei', 'für', 'gegen', 'in', 'mit', 'nach', 'über', 'um', 'von', 'vor', 'zu']);
const ENDS_DE = ['eren', 'erer', 'ere', 'er', 'en', 'es', 'em', 'e', 'n', 's'];

/** Wort ohne Nachsilbe und Beugung („Genehmigung“, „genehmigen“ → „genehmig“; „Fristen“ → „frist“); es bleiben mindestens 4 Buchstaben. */
function stemDe(w: string): string {
  const a = w.replace(/(?:ung|heit|keit)(?:en)?$/, '');
  if (a !== w && a.length >= 4) return a;
  for (const end of ENDS_DE) if (w.endsWith(end) && w.length - end.length >= 4) return w.slice(0, -end.length);
  return w;
}

/** Wortkern einer Bedeutung: ohne Artikel, Platzhalter und Präposition am Ende, jedes Wort auf den Stamm gekürzt. */
export function coreDe(phrase: string): string {
  const w = phrase.split(' ').filter((x) => !FILL_DE.has(x));
  while (w.length > 1 && PREP_DE.has(w.at(-1)!)) w.pop();
  return w.map(stemDe).join(' ') || phrase;
}

/** Englische Wendung vergleichbar: klein, Kurzformen ausgeschrieben, ohne „…“, Komma und Infinitiv-„to“ am Rand. */
export const phraseKey = (s: string): string =>
  normalize(s.replace(/…|\.{3}/g, ' '))
    .replace(/[,;:]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^to (?=\S)/, '');

type Swap = { group: string; slot: SwapList['slot']; members: readonly string[] };
type Index = { en: Map<string, string[]>; de: Map<string, string[]>; swap: Map<string, Swap[]> };
let index: Index | null = null;

function load(): Index {
  if (index) return index;
  const idx: Index = { en: new Map(), de: new Map(), swap: new Map() };
  const add = <T>(m: Map<string, T[]>, k: string, v: T) => {
    const l = m.get(k);
    if (!l) m.set(k, [v]);
    else if (!l.includes(v)) l.push(v);
  };
  // „… that“ am Ende darf fehlen (*I'm inclined to believe*), aber nur bei ganzen Satzanfängen (sonst würde *so that* zu *so*).
  const forms = (en: string): string[] => {
    const k = phraseKey(en);
    return / that$/.test(k) && k.split(' ').length >= 4 ? [k, k.replace(/ that$/, '')] : [k];
  };
  for (const g of SENSE_GROUPS) {
    for (const en of (g.en ?? '').split('|')) if (en) for (const k of forms(en)) add(idx.en, k, g.id);
    for (const de of g.de.split('|')) for (const p of sensePhrases(de)) add(idx.de, p, g.id);
    for (const l of g.swap ?? []) {
      const members = [...new Set(l.en.split('|').flatMap(forms))];
      const s: Swap = { group: g.id, slot: l.slot, members };
      for (const k of members) {
        add(idx.en, k, g.id);
        add(idx.swap, k, s);
      }
    }
  }
  index = idx;
  return idx;
}

const single = (key: string): boolean => !key.includes(' ');

/** Gruppen der gepflegten Liste. Ein einzelnes englisches Wort nur über seine deutsche Bedeutung (*since* „weil“ ja, „seit“ nein). */
export function groupsOf(head: string, de: string): string[] {
  const idx = load();
  const k = phraseKey(head);
  const out = new Set(single(k) ? [] : (idx.en.get(k) ?? []));
  for (const p of sensePhrases(de)) for (const g of idx.de.get(p) ?? []) out.add(g);
  return [...out];
}

/** Schlüssel der Sinngruppe einer Karte: Stichwort und alle deutschen Bedeutungen. */
export function senseKeys(head: string, de: string): string[] {
  return [...new Set([...groupsOf(head, de).map((g) => `g:${g}`), ...sensePhrases(de).map((p) => `d:${coreDe(p)}`)])];
}

/** Gleiche Sinngruppe? */
export function sameSense(a: { head: string; de: string }, b: { head: string; de: string }): boolean {
  const ka = new Set(senseKeys(a.head, a.de));
  return senseKeys(b.head, b.de).some((k) => ka.has(k));
}

/**
 * Austauschbare Wendungen zum Stichwort (`members` ohne das Stichwort selbst). Ein einzelnes Wort nur, wenn seine deutsche Bedeutung zur Gruppe
 * gehört (*ultimately* „letztendlich“ ja; *still* „immer noch“ nein).
 */
export function swapsOf(head: string, de: string): Swap[] {
  const k = phraseKey(head);
  const list = load().swap.get(k) ?? [];
  if (!list.length) return [];
  const groups = single(k) ? new Set(groupsOf(head, de)) : null;
  return list.filter((s) => !groups || groups.has(s.group)).map((s) => ({ ...s, members: s.members.filter((m) => m !== k) }));
}
