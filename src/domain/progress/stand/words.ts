import { addDays, dayKey, daysBetween } from '../../date';

// Paket O6 „Mein Stand“ (23.12.2026): EINE Regel für „sicher“ bei Wörtern und Wendungen. Kopf, Kurve, Listen, Wochenrückblick und der Satz am
// Rundenende lesen nur diese Datei. Rein, nichts wird gespeichert.
//
//   sicher      = Stufe 5 bis 7 der Wörter-App: an mindestens 3 Tagen ohne Hilfe gewusst, erwarteter Abstand (Stabilität) mindestens 7 Tage
//   fast sicher = Stufe 4
//   lernst du   = Stufe 1 bis 3
//   neu         = noch nicht eingeführt
//
// Warum nicht mehr „fest“ (`metrics/cardStatus.ts`): Diese Regel braucht die Felder `lg` und `hist[].s`, die seit der neuen Wörter-App (02.11.2026)
// niemand mehr schreibt. Die Zahl stand deshalb seit Ende Oktober still. Stufe 5+ steigt und fällt mit echten Antworten: Ein Wort verliert eine
// Stufe nur durch eine falsche Antwort, nie durch Zeit.
//
// Der Verlauf wird aus `vlog` zurückgerechnet (jede Antwort trägt die Stufe DANACH). Vor der ersten bekannten Stufe eines Worts gilt dessen erste
// bekannte Stufe; war diese Antwort falsch, stand das Wort davor eine Stufe höher (`descend`, wie `lvBefore` in der Wörter-App). So fehlt kein
// belegter Verlust, und ein Zuwachs braucht immer zwei bekannte Antworten.

type Doc = Readonly<Record<string, unknown>>;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export const SAFE_LV = 5;
export const ALMOST_LV = 4;
/** So lange liegt die letzte Abfrage höchstens zurück; danach steht am Wort „lange nicht geprüft“. */
export const UNCHECKED_DAYS = 30;

export type WordTier = 'safe' | 'almost' | 'learning' | 'new';

export type WordUnit = {
  /** `vocab/<id>` oder `chunk/<id>`. */
  path: string;
  head: string;
  de: string;
  /** Wendung (mehrere Wörter, die zusammengehören) statt Einzelwort. */
  phrase: boolean;
  lv: number;
  tier: WordTier;
  /** Einführungstag, `null` = neu. */
  intro: string | null;
  /** Letzte Antwort und nächster Termin (Benutzen, sonst Verstehen). */
  last: number | null;
  due: number | null;
};

export const tierOfLv = (lv: number, introduced: boolean): WordTier => (!introduced ? 'new' : lv >= SAFE_LV ? 'safe' : lv >= ALMOST_LV ? 'almost' : 'learning');

/** Alle sichtbaren Wörter und Wendungen der Wörter-App (tolerant gelesen; Doppel mit Verweis `of`, ausgeblendete und leere Köpfe zählen nicht). */
export function wordUnits(vocab: ReadonlyMap<string, Doc>, chunk: ReadonlyMap<string, Doc>): WordUnit[] {
  const out: WordUnit[] = [];
  for (const [kind, docs] of [
    ['vocab', vocab],
    ['chunk', chunk],
  ] as const) {
    for (const [id, doc] of docs) {
      const lex = doc.lex;
      if (!isObj(lex) || doc.hidden === true || str(lex.of)) continue;
      const head = str(kind === 'chunk' ? doc.en : doc.word);
      const lv = num(lex.lv);
      if (!head || lv === null) continue;
      const intro = str(lex.intro) || null;
      const track = isObj(lex.b) ? lex.b : isObj(lex.u) ? lex.u : null;
      out.push({
        path: `${kind}/${id}`,
        head,
        de: str(doc.de),
        phrase: kind === 'chunk' || lex.k === 'pv' || lex.k === 'col' || lex.k === 'ch',
        lv,
        tier: tierOfLv(lv, intro !== null),
        intro,
        last: num(track?.last),
        due: intro ? num(track?.due) : null,
      });
    }
  }
  return out;
}

/** Fast sichere Wörter in der Reihenfolge ihres Termins: die nächsten Kandidaten für „sicher“. */
export const nextSafe = (units: readonly WordUnit[]): WordUnit[] =>
  units.filter((u) => u.tier === 'almost').sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.head.localeCompare(b.head));

export type WordCounts = Record<WordTier, number>;
export function countTiers(units: readonly WordUnit[]): WordCounts {
  const c: WordCounts = { safe: 0, almost: 0, learning: 0, new: 0 };
  for (const u of units) c[u.tier]++;
  return c;
}

/** Wurde das Wort lange nicht geprüft? (Sagt nichts über Vergessen: es steht nur dabei, die Zahl sinkt dadurch nie.) */
export const unchecked = (u: Pick<WordUnit, 'last' | 'tier'>, today: string): boolean => u.tier === 'safe' && u.last !== null && daysBetween(dayKey(u.last), today) > UNCHECKED_DAYS;

// ------------------------------------------------------------------ Verlauf

/** Eine Antwort aus `vlog`: Zeit, Pfad, Note (0 = ohne Planwirkung, 1 = falsch, ≥ 2 = richtig), Hilfe, Stufe danach (0 = unbekannt), Form. */
export type WordEvent = { t: number; path: string; note: number; hint: number; lv: number; form: string };

/** Tupel eines Verlaufsdokuments tolerant lesen (`{e: {<Schlüssel>: Tupel | null}}`); rückgängig gemachte Einträge (`null`) fehlen. */
export function eventsOf(docs: Iterable<Doc>): WordEvent[] {
  const out: WordEvent[] = [];
  for (const d of docs) {
    if (!isObj(d.e)) continue;
    for (const v of Object.values(d.e)) {
      if (!Array.isArray(v)) continue;
      const [t, path, , form, note, , , , hint, , lv] = v as unknown[];
      if (num(t) === null || typeof path !== 'string' || num(note) === null) continue;
      out.push({ t: t as number, path, note: note as number, hint: num(hint) ?? 0, lv: num(lv) ?? 0, form: typeof form === 'string' ? form : '' });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

export type Change = { unit: WordUnit; day: string };

export type WordHistory = {
  /** Erster Tag mit bekannter Stufe; davor gibt es keine Kurve. `null` ohne Verlauf. */
  from: string | null;
  /** War das Wort am Ende des Lerntags `day` sicher? */
  safeAt(unit: WordUnit, day: string): boolean;
};

export function wordHistory(events: readonly WordEvent[]): WordHistory {
  const by = new Map<string, Array<{ d: string; lv: number }>>();
  const before = new Map<string, number>();
  let from: string | null = null;
  for (const e of events) {
    if (e.lv <= 0) continue;
    const d = dayKey(e.t);
    from ??= d;
    const l = by.get(e.path);
    if (l) l.push({ d, lv: e.lv });
    else {
      by.set(e.path, [{ d, lv: e.lv }]);
      before.set(e.path, e.note === 1 && e.lv >= ALMOST_LV ? e.lv + 1 : e.lv);
    }
  }
  return {
    from,
    safeAt(unit, day) {
      if (unit.intro === null || unit.intro > day) return false;
      const l = by.get(unit.path);
      if (!l) return unit.lv >= SAFE_LV;
      let lv = before.get(unit.path)!;
      for (const x of l) {
        if (x.d > day) break;
        lv = x.lv;
      }
      return lv >= SAFE_LV;
    },
  };
}

/** Kurve: Zahl der sicheren Wörter am Ende jedes Lerntags. Der letzte Tag ist immer der aktuelle Stand. */
export function safeSeries(units: readonly WordUnit[], h: WordHistory, today: string, days: number): Array<{ d: string; n: number }> {
  if (!h.from) return [];
  const start = [addDays(today, -(days - 1)), h.from].sort()[1]!;
  const out: Array<{ d: string; n: number }> = [];
  for (let d = start; d < today; d = addDays(d, 1)) out.push({ d, n: units.reduce((n, u) => n + (h.safeAt(u, d) ? 1 : 0), 0) });
  out.push({ d: today, n: units.reduce((n, u) => n + (u.tier === 'safe' ? 1 : 0), 0) });
  return out;
}

export type SafeDelta = { gained: WordUnit[]; lost: WordUnit[]; delta: number };

/**
 * Was sich zwischen dem Ende von `from` und dem Ende von `to` geändert hat (`to` weglassen = jetzt). `delta` = gewonnen − vergessen und damit immer
 * genau der Unterschied der beiden Punkte der Kurve. `null`, wenn der Verlauf `from` nicht abdeckt.
 */
export function safeDelta(units: readonly WordUnit[], h: WordHistory, from: string, to?: string): SafeDelta | null {
  if (!h.from || from < h.from) return null;
  const gained: WordUnit[] = [];
  const lost: WordUnit[] = [];
  for (const u of units) {
    const a = h.safeAt(u, from);
    const b = to === undefined ? u.tier === 'safe' : h.safeAt(u, to);
    if (b && !a) gained.push(u);
    else if (a && !b) lost.push(u);
  }
  return { gained, lost, delta: gained.length - lost.length };
}
