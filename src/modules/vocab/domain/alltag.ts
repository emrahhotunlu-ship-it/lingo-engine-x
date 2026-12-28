import type { Item } from './catalog';
import { tierOf } from './ladder';
import { srcOf } from './sources';
import type { Lex } from './types';

// Alltagswörter bis B2 (Emrah 28.12.2026). Rein. Die Wörter liegen in Portionen (`src/content/wt/alltag.json`, `alltag-2.json` …), `r` läuft über
// alle Portionen weiter. `alltag-index.json` nennt je Portion den Bereich und die Anzahl je Niveau (scripts/alltag-index.mjs, ein Test vergleicht):
// Anzeige und Nachladen brauchen damit nie die großen Dateien. An der Karte steht `alltag {r, lvl}` – auch an einer schon vorhandenen, deren Wort
// in der Liste vorkommt (data/alltag.ts). Gemeinsamer Merker im Profil: `app/profile.alltag {up: [r…]}` = im Alltags-Check gefehlt, kommt zuerst.

type Doc = Record<string, unknown>;
export type Level = 'A2' | 'B1' | 'B2';
export const LEVELS: readonly Level[] = ['A2', 'B1', 'B2'];
export type AlltagFile = { f: string; from: number; to: number; n: Record<Level, number> };
export type AlltagIndex = { v: number; files: readonly AlltagFile[] };

const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);

/** Listenplatz und Niveau einer Karte. `c: 1` = im freiwilligen Alltags-Check sofort gewusst (zählt nicht als Vorfrage des Tages). */
export type Tag = { r: number; lvl: Level; c?: 1 };
export function tagOf(doc: Doc | null | undefined): Tag | null {
  const t = doc?.alltag;
  if (!isObj(t) || typeof t.r !== 'number' || !LEVELS.includes(t.lvl as Level)) return null;
  return { r: t.r, lvl: t.lvl as Level, ...(t.c === 1 ? { c: 1 as const } : {}) };
}

/** Listenplätze, die nach vorn gehören (tolerant gelesen, in ihrer Reihenfolge). */
export function upOf(profile: Doc | null | undefined): number[] {
  const a = profile?.alltag;
  return isObj(a) && Array.isArray(a.up) ? [...new Set(a.up.filter((r): r is number => typeof r === 'number' && Number.isInteger(r) && r > 0))] : [];
}

/** Merker nach dem Alltags-Check ergänzen (`add` in dieser Reihenfolge hinten an, nichts doppelt); schon Eingeführtes (`gone`) fällt heraus. */
export const upAfter = (up: readonly number[], add: readonly number[], gone: ReadonlySet<number>): number[] => [...new Set([...up, ...add])].filter((r) => !gone.has(r));

/** Reihenfolge eines Alltagsworts: erst, was im Check gefehlt hat, dann nach Listenplatz. */
export const orderOf = (r: number, up: readonly number[]): number => {
  const i = up.indexOf(r);
  return i < 0 ? r : i - 1_000_000;
};

/** Quelle und (bei Alltagswörtern) Reihenfolge einer Karte im Katalog. */
export function srcPart(doc: Doc, up: readonly number[]): Pick<Item, 'src'> & { order?: number } {
  const tag = tagOf(doc);
  return tag ? { src: 'alltag', order: orderOf(tag.r, up) } : { src: srcOf(doc.src) };
}

/** Von einer Portion sind weniger als so viele Wörter übrig: die nächste kommt dazu. */
export const NEXT_FILE_AT = 40;
/** Welche Portionen jetzt gebraucht werden: die erste nicht aufgebrauchte (dazu die nächste, wenn sie zur Neige geht) und die der `up`-Wörter. */
export function filesFor(index: AlltagIndex, used: ReadonlySet<number>, up: readonly number[] = []): string[] {
  const out: string[] = [];
  let left = 0;
  for (const x of index.files) {
    const n = LEVELS.reduce((a, l) => a + x.n[l], 0);
    let gone = 0;
    for (const r of used) if (r >= x.from && r <= x.to) gone++;
    const wanted = up.some((r) => r >= x.from && r <= x.to && !used.has(r));
    if (wanted || (left < NEXT_FILE_AT && n > gone)) out.push(x.f);
    left += Math.max(0, n - gone);
  }
  return out;
}

export type LevelStat = { lvl: Level; safe: number; almost: number; total: number };
/**
 * „sicher“ und „fast sicher“ von gesamt je Niveau, dieselben Wörter wie überall (`tierOf`: Stufe 5–7 bzw. 4). Gezählt wird je Listenplatz einmal, auch
 * wenn dasselbe Wort auf zwei Karten steht (die bessere zählt). Auch pausierte zählen: gekonnt ist gekonnt.
 */
export function levelStats(index: AlltagIndex, cards: Iterable<{ doc: Doc; lex: Pick<Lex, 'intro' | 'lv'> }>): LevelStat[] {
  const best = new Map<number, { lvl: Level; lv: number }>();
  for (const { doc, lex } of cards) {
    const tag = tagOf(doc);
    if (tag && lex.intro !== null && lex.lv > (best.get(tag.r)?.lv ?? 0)) best.set(tag.r, { lvl: tag.lvl, lv: lex.lv });
  }
  const all = [...best.values()];
  return LEVELS.map((lvl) => {
    const total = index.files.reduce((a, x) => a + x.n[lvl], 0);
    const n = (tier: 'safe' | 'almost') => all.filter((x) => x.lvl === lvl && tierOf(x.lv) === tier).length;
    const safe = Math.min(total, n('safe'));
    return { lvl, total, safe, almost: Math.min(total - safe, n('almost')) };
  }).filter((x) => x.total > 0);
}
