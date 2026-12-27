import { SENSE_GROUPS, type SwapList } from '../content/senseGroups';
import { headWords } from './card';
import { normalize } from './check';
import { canonDe, partsDe } from './flow';

// Sinngruppen (Emrah 26.12.2026: „warum so viele Wörter mit ähnlichem Sinn?“). Bedeutungs-Zwillinge, die gleichzeitig neu sind, stören sich
// gegenseitig beim Behalten (Tinkham, Waring, Nation). Rein, ohne Uhr und ohne Datenbank:
//  - `senseKeys`: Schlüssel einer Karte. Zwei Karten sind „dieselbe Sinngruppe“, wenn sie mindestens einen Schlüssel teilen.
//      `g:<Gruppe>` aus der gepflegten Liste (content/senseGroups.ts) · `d:<Wortkern>` je deutscher Bedeutung.
//  - `swapsOf`: Wendungen, die in der gepflegten Liste als austauschbar gelten (Fairness, domain/twin.ts).
// Wer wann neu drankommt, entscheidet domain/fresh.ts.

/** Deutsche Bedeutungen einer Karte zum Gruppieren: wie `partsDe`, dazu ohne „sich“ und ohne „dass“ am Ende. */
export const sensePhrases = (de: string): string[] => [...new Set(partsDe(de).map((p) => canonDe(p.text).replace(/ (?:dass|ist)$/, '')))].filter(Boolean);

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

/** Englische Wendung vergleichbar: klein, Kurzformen ausgeschrieben, ohne „…“, Satzzeichen und Bindestrich. Ein „to“ am Anfang bleibt stehen. */
export const phraseKey = (s: string): string =>
  normalize(s.replace(/…|\.{3}/g, ' '))
    .replace(/[,;:]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** Nur zum Gruppieren: auch ohne „to“ am Anfang. */
const looseKey = (s: string): string => phraseKey(s).replace(/^to (?=\S)/, '');

export type Swap = { group: string; slot: SwapList['slot']; members: readonly string[] };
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
  // „… that“ am Ende darf auf der Karte fehlen (*I'm inclined to believe*), aber nur bei ganzen Satzanfängen (sonst würde *so that* zu *so*).
  const noThat = (k: string): string => k.replace(/ that$/, '');
  const group = (en: string, id: string) => {
    const k = looseKey(en);
    add(idx.en, k, id);
    if (/ that$/.test(k) && k.split(' ').length >= 4) add(idx.en, noThat(k), id);
  };
  for (const g of SENSE_GROUPS) {
    for (const en of (g.en ?? '').split('|')) if (en) group(en, g.id);
    for (const de of g.de.split('|')) for (const p of sensePhrases(de)) add(idx.de, p, g.id);
    for (const l of g.swap ?? []) {
      const list = l.en.split('|');
      for (const en of list) group(en, g.id);
      const members = [...new Set(list.map(phraseKey))];
      // `clause`: zwei getrennte Listen, mit und ohne „that“ – nie gemischt (sonst stünde „that that“ oder gar keins im Satz).
      for (const ms of l.slot === 'clause' ? [members, members.map(noThat)] : [members]) {
        const s: Swap = { group: g.id, slot: l.slot, members: ms };
        for (const k of ms) add(idx.swap, k, s);
      }
    }
  }
  index = idx;
  return idx;
}

/** Wendungen mit einer zweiten Bedeutung (*at the end of the day* = abends, *is due to launch* = soll starten). */
const TWO_SENSES = new Set(['at the end of the day', 'due to']);
/** Zählt nur mit passender deutscher Bedeutung: einzelne Wörter und Wendungen mit zweiter Bedeutung. */
const needsDe = (key: string): boolean => !key.includes(' ') || TWO_SENSES.has(key);

/** Gruppen der gepflegten Liste. Ein einzelnes englisches Wort nur über seine deutsche Bedeutung (*since* „weil“ ja, „seit“ nein). */
export function groupsOf(head: string, de: string): string[] {
  const idx = load();
  const k = looseKey(head);
  const out = new Set(needsDe(k) ? [] : (idx.en.get(k) ?? []));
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
 * Austauschbare Wendungen zum Stichwort: `key` = das Stichwort in der Liste, `lists` je ohne das Stichwort selbst. `inf` = Verb mit Infinitiv-„to“
 * (*to take into account*), das in der Liste ohne „to“ steht; sonst gehört ein „to“ am Anfang zur Wendung (*to begin with*). Was `needsDe`
 * verlangt, nur, wenn die deutsche Bedeutung zur Gruppe gehört (*ultimately* „letztendlich“ ja; *still* „immer noch“ nein) – sonst steht die
 * Liste unter `off` (richtige Wendung, andere Bedeutung).
 */
export function swapsOf(head: string, de: string): { key: string; inf: boolean; lists: Swap[]; off: Swap[] } {
  const idx = load().swap;
  const full = phraseKey(head);
  const bare = headWords(head).join(' ');
  const inf = !idx.has(full) && /^to /.test(full) && idx.has(bare);
  const key = inf ? bare : full;
  const all = (idx.get(key) ?? []).map((s) => ({ ...s, members: s.members.filter((m) => m !== key) }));
  const groups = all.length && needsDe(key) ? new Set(groupsOf(head, de)) : null;
  const fits = (s: Swap): boolean => !groups || groups.has(s.group);
  return { key, inf, lists: all.filter(fits), off: all.filter((s) => !fits(s)) };
}
