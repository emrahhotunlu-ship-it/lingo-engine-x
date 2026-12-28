import { addDays, daysBetween } from '../shared';
import { type Catalog, freshOk, isNewLex, type Item } from './catalog';
import { knewAtOnce, learnedOn, tierOf } from './ladder';
import { FOCUS_WEIGHTS, nextSrc, noSrc, SRC_ORDER, type Src, type Weights, weightsOf } from './sources';
import type { Lex } from './types';

// Welche neuen Wörter kommen heute, und in welcher Reihenfolge? EINE Auswahl für Tagesplan (day.ts) und Extra-Runden (session.ts), damit alle
// dieselbe Reihenfolge sehen. Rein und deterministisch: dieselben Karten am selben Lerntag ergeben immer dieselbe Liste; ist ein Wort davon schon
// eingeführt, folgt der Rest unverändert (der Tag zählt mit). Nichts wird gespeichert.
//  - Ähnlicher Sinn über Tage verteilt (Emrah 26.12.2026; Tinkham, Waring, Nation: gleichzeitig neue Bedeutungs-Zwillinge stören sich): am Tag
//    höchstens ein neues Wort je Sinngruppe (`Item.sg`, domain/senseGroup.ts), das nächste der Gruppe erst, wenn alle zuvor eingeführten mindestens
//    `SENSE_GAP_DAYS` Lerntage her sind oder sicher sitzen (`tierOf` = „sicher“, ab Stufe 5 – dasselbe Wort wie im Fortschritt).
//  - Wörter aus dem Unterricht zuerst (Offensive O8), aber höchstens die Hälfte der neuen Wörter des Tages (aufgerundet). Der Rest kommt aus der
//    normalen Mischung der Quellen; ist dort nichts mehr, füllen Unterrichtswörter auf.
//  - „Alltag zuerst“ (Emrah 28.12.2026, Standard): neben dem Unterricht (höchstens eins am Tag, nie vor den ersten beiden Alltagswörtern) kommen nur Alltagswörter in Listenreihenfolge und etwa jedes fünfte aus den
//    eigenen Funden (gerechnet über `OWN_WINDOW_DAYS` Lerntage, sonst käme bei drei neuen am Tag jeden Tag ein Fund). Business, Wortpartner und Listen
//    warten. Gibt es kein Alltagswort mehr, gilt die alte Mischung.
//  - Die Zahl neuer Wörter bleibt gleich: ist nur noch Ähnliches da, kommt das, dessen Gruppe am längsten zurückliegt; erst wenn gar nichts anderes
//    da ist, auch zwei derselben Gruppe am selben Tag. Verwechslungspartner (Geschwister) kommen nie am selben Tag.

/** So viele Lerntage Abstand zwischen zwei neuen Wörtern derselben Sinngruppe. */
export const SENSE_GAP_DAYS = 7;
/** Obergrenze der Unterrichtswörter je Lerntag, auch wenn die Hälfte mehr wäre (sonst käme an einem Tag eine ganze Wortliste derselben Stunde). */
export const TEACHER_PER_DAY = 5;
/**
 * „Alltag zuerst“ (Emrah 28.12.2026 nach dem ersten Üben: „1 war so ein normales Basiswort … ich habe gedacht, da kommen jetzt mehr“): höchstens so
 * viele Unterrichtswörter am Tag, und die ersten zwei neuen Wörter sind immer Alltagswörter (nur sie bleiben bei knapper Zeit vorn).
 */
export const TEACHER_PER_DAY_FOCUS = 1;
export const EVERYDAY_LEAD = 2;
/** … und höchstens so viele neue am Tag, die kein Alltagswort sind (Emrah 28.12.2026: „Fokus 80 %“). */
export const OTHERS_PER_DAY = 1;
/** „Alltag zuerst“: Fenster, über das der Anteil eigener Funde gerechnet wird. */
export const OWN_WINDOW_DAYS = 7;

/** Hält dieses eingeführte Wort seine Sinngruppe heute noch frei? (jünger als `SENSE_GAP_DAYS` und noch nicht „sicher“; sofort Gewusstes nur am selben Tag) */
export const holdsGroup = (l: Pick<Lex, 'intro' | 'lv' | 'ev' | 'mig'>, day: string): boolean =>
  l.intro !== null && l.intro <= day && (l.intro === day || (daysBetween(l.intro, day) < SENSE_GAP_DAYS && tierOf(l.lv) !== 'safe' && !knewAtOnce(l)));

/** Jüngster Einführungstag je Gruppenschlüssel, solange er die Gruppe noch frei hält. */
function holds(items: Iterable<Item>, day: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const it of items) if (it.sg && holdsGroup(it.lex, day)) for (const k of it.sg) if ((m.get(k) ?? '') < it.lex.intro!) m.set(k, it.lex.intro!);
  return m;
}
const since = (it: Item, m: ReadonlyMap<string, string>): string => (it.sg ?? []).reduce((a, k) => ((m.get(k) ?? '') > a ? m.get(k)! : a), '');
const byOrder = (a: Item, b: Item): number => a.order - b.order || a.path.localeCompare(b.path);

export type FreshOpts = {
  /** Gewichte der Quellen (`cfg.w`). */
  w?: Partial<Weights> | null;
  /** `mix` = alles gemischt; fehlt = „Alltag zuerst“ (`cfg.focus`). */
  focus?: 'mix' | undefined;
  /** Neue Wörter, die heute ohnehin schon feststehen (Rest des eingefrorenen Plans): sie kommen nicht noch einmal, zählen aber für Gruppen und Anteile mit. */
  reserved?: readonly string[];
};

/** Die nächsten `n` neuen Wörter des Lerntags `day`, in der Reihenfolge ihrer Einführung. */
export function pickFresh(cat: Catalog, day: string, n: number, o: FreshOpts = {}): string[] {
  if (n <= 0) return [];
  const items = cat.items();
  const reserved = new Set(o.reserved ?? []);
  const hold = holds(items, day);
  const blocked = new Set<string>();
  const cands = items.filter((it) => freshOk(it) && !reserved.has(it.path));
  const everyday = o.focus !== 'mix' && cands.some((it) => it.src === 'alltag');
  const taken = noSrc();
  let teachers = 0;
  let others = 0;
  let total = n;
  const count = (it: Item) => {
    for (const s of cat.siblingsOf(it.path)) blocked.add(s);
    for (const k of it.sg ?? []) hold.set(k, day);
    // „Alltag zuerst“: der Unterricht hat seinen eigenen Anteil (unten) und nimmt den eigenen Funden keinen Platz weg.
    const lesson = it.teacher !== undefined || it.lesson === true;
    if (!everyday || !lesson) taken[it.src ?? 'own']++;
    if (lesson) teachers++;
    if (lesson || (it.src ?? 'own') === 'own') others++;
  };
  const from = addDays(day, 1 - OWN_WINDOW_DAYS);
  for (const it of items) {
    if (learnedOn(it.lex, day) || (reserved.has(it.path) && isNewLex(it.lex))) {
      count(it);
      total++;
    } else if (everyday && it.lex.intro !== null && it.lex.intro >= from && learnedOn(it.lex, it.lex.intro) && (it.src === 'alltag' || (it.src === 'own' && !it.lesson))) taken[it.src]++;
  }
  const teach = cands.filter((it) => it.teacher !== undefined).sort((a, b) => a.teacher! - b.teacher!);
  const rest = cands.filter((it) => it.teacher === undefined && (!everyday || it.src === 'alltag' || (it.src ?? 'own') === 'own')).sort(byOrder);
  const out: string[] = [];
  const take = (list: Item[], ok: (it: Item) => boolean): boolean => {
    const i = list.findIndex((it) => !blocked.has(it.path) && ok(it));
    if (i < 0) return false;
    const [it] = list.splice(i, 1);
    out.push(it!.path);
    count(it!);
    return true;
  };
  const free = (it: Item) => since(it, hold) === '';
  // 1. Unterricht, höchstens die Hälfte des Tages („Alltag zuerst“: einer am Tag).
  const cap = everyday ? TEACHER_PER_DAY_FOCUS : Math.min(TEACHER_PER_DAY, Math.ceil(total / 2));
  while (out.length < n && teachers < cap && take(teach, free));
  // 2. Übrige Quellen, gleichmäßig nach Gewicht gemischt (Großpaket A S7), innerhalb einer Quelle nach `order`.
  const w = everyday ? FOCUS_WEIGHTS : weightsOf(o.w);
  const bySrc = new Map<Src, Item[]>(SRC_ORDER.map((s) => [s, rest.filter((it) => (it.src ?? 'own') === s)]));
  const open = new Set<Src>(SRC_ORDER.filter((s) => bySrc.get(s)!.length));
  // „Alltag zuerst“: Unterricht und eigene Funde zusammen höchstens eins am Tag (die 20 % teilen sie sich mit den älteren Wiederholungen, domain/day.ts).
  const guests = OTHERS_PER_DAY;
  while (out.length < n) {
    const s = nextSrc(taken, open, w);
    if (!s) break;
    if ((everyday && s === 'own' && others >= guests && open.size > 1) || !take(bySrc.get(s)!, free)) open.delete(s);
  }
  // 3. Nichts anderes da: Unterrichtswörter füllen auf.
  while (out.length < n && take(teach, free));
  // 4. Nur noch Ähnliches: die Gruppe, die am längsten zurückliegt, zuletzt auch eine von heute (Gleichstand: Unterricht, dann `order`).
  const alike = [...teach, ...SRC_ORDER.flatMap((s) => bySrc.get(s)!).sort(byOrder)];
  while (out.length < n) {
    const ok = alike.filter((it) => !blocked.has(it.path));
    if (!ok.length) break;
    const at = ok.reduce((a, it) => (since(it, hold) < a ? since(it, hold) : a), day);
    if (!take(alike, (it) => since(it, hold) === at)) break;
  }
  return everyday ? leadEveryday(cat, day, out) : out;
}

/** „Alltag zuerst“: `EVERYDAY_LEAD` Alltagswörter stehen vorn (heute schon eingeführte zählen mit), der Rest behält seine Reihenfolge. */
function leadEveryday(cat: Catalog, day: string, out: readonly string[]): string[] {
  const isEveryday = (p: string) => cat.get(p)?.src === 'alltag';
  const done = cat.items().filter((it) => it.src === 'alltag' && learnedOn(it.lex, day)).length;
  const lead = out.filter(isEveryday).slice(0, Math.max(0, EVERYDAY_LEAD - done));
  return [...lead, ...out.filter((p) => !lead.includes(p))];
}

/**
 * Wartende neue Wörter je Quelle, die nach der Gruppenregel heute wirklich drankommen könnten (je Sinngruppe eins). Danach füllt das Nachfüllen
 * auf (data/refill.ts): ein Vorrat aus lauter Ähnlichem zählt nicht als Vorrat. `taken` = belegte Gruppen; ein nachgefülltes Wort daraus käme
 * heute nicht dran. `reserved` = heute schon fest vergebene neue Wörter (Rest des Plans): kein Vorrat, aber ihre Gruppen sind belegt.
 */
export function openStock(items: readonly Item[], day: string, reserved: readonly string[] = []): { stock: Record<Src, number>; taken: Set<string> } {
  const hold = holds(items, day);
  const out = noSrc();
  const kept = new Set(reserved);
  for (const it of items) if (kept.has(it.path) && isNewLex(it.lex)) for (const k of it.sg ?? []) hold.set(k, day);
  for (const it of items.filter((x) => isNewLex(x.lex) && !kept.has(x.path)).sort(byOrder)) {
    if (since(it, hold) !== '') continue;
    for (const k of it.sg ?? []) hold.set(k, day);
    out[it.src ?? 'own']++;
  }
  return { stock: out, taken: new Set(hold.keys()) };
}
