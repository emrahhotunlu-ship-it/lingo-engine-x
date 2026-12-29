import { z } from 'zod';
import { dayKey, loadAtlasText, loadColCharge, loadWtBank, logError, logWarn, type Writer } from '../shared';
import { filesFor, orderOf, tagOf } from '../domain/alltag';
import { exDeKey, locateGap } from '../domain/card';
export { loadAlltag, tagExisting } from './alltag';
import { type AlltagSource, readAlltag, sameEntry } from './alltag';
import { lexOf } from './lex';
import { CHECK_SIZE } from '../domain/types';
import { isNewLex, type Item } from '../domain/catalog';
import { openStock } from '../domain/fresh';
import { headwordOf } from '../domain/dupes';
import { emptyLex } from '../domain/planner';
import { senseKeys } from '../domain/senseGroup';
import { cardPos, type Mn, SENSE_MAX, sensePos } from '../domain/senses';
import { WARN_2 } from '../domain/capacity';
import { type AlltagRaw, alltagPool, alternate, bandPool, type BandRaw, type ColRaw, colPool, DEFAULT_EDGE, type Fresh, jobPool, type JobRaw, plainEx, refillNeed, V5_SRC, type Weights, type WtRaw, wtPool } from '../domain/sources';

// Großpaket A Schritt 7 (V5, vokabeln/s7-bau.md): Nachfüllen neuer Wörter aus den Quellen Wortpartner, Beruf und Häufigkeitsliste, bevor der
// Tagesplan eingefroren wird. Nur ergänzend (`createIfMissing`, nie überschreiben); jedes neue Dokument hat Ursprungssatz und Herkunft
// `v5:<quelle>`. Ein Fehler beim Laden der Quellen oder Schreiben lässt den Tag mit dem vorhandenen Bestand laufen (nur protokolliert).

type Doc = Record<string, unknown>;

/** `vmod/place` (Einstufung, S7c): Grenze (Rang) und die im Test gekonnten Stichwörter. Tolerant gelesen. */
export const placeReadSchema = z.looseObject({ v: z.literal(1), edge: z.number().int().min(0).max(100_000), ok: z.array(z.string().max(80)).max(200) });
export type Place = { edge: number; ok: string[] };
export function readPlace(doc: Doc | null): Place | null {
  const r = doc ? placeReadSchema.safeParse(doc) : null;
  return r?.success ? { edge: r.data.edge, ok: r.data.ok } : null;
}

/**
 * Deckel (data-guard S7b/S7c): ab so vielen Wort- und Wendungsdokumenten legt das Nachfüllen nichts mehr an. Die 5.000 (Kap. 9) gelten für alle
 * Dokumente; 1.000 bleiben für Verlauf, Tage, Lektionen, Lesen und den Rest (500 unter der zweiten Speicherwarnung).
 */
export const REFILL_DOC_CAP = WARN_2 - 500;

/** Rohdaten der Quellen (Tests geben sie hinein; die App lädt sie per dynamischem Import). */
export type SourceData = { job: readonly JobRaw[]; col: readonly ColRaw[]; band: readonly BandRaw[]; /** Großpaket WT: geprüfte Wortliste (vor der Häufigkeitsliste). */ wt?: readonly WtRaw[]; /** Täglich aufbereitete Atlas-Wörter (`wtq/m-JJJJ-MM`, Lehrer-geprüft; eigene, nie beim Start geladene Sammlung). */ wtDb?: readonly WtRaw[]; /** Alltagswörter (die gerade gebrauchten Portionen, data/alltag.ts). */ alltag?: readonly AlltagRaw[] };

/** Häufigkeitsliste als Quelle neuer Wörter (aus bis zur geprüften Lehrer-Charge, Inhalts-Audit 04.11.2026). */
export const ATLAS_REFILL = false;

/** Monatsdokumente der täglich aufbereiteten Wörter seit Beginn (November 2026) bis zum Monat von `nowMs`. */
export function wtqPaths(nowMs: number): string[] {
  const out: string[] = [];
  const end = dayKey(nowMs).slice(0, 7);
  for (let y = 2026, m = 11; out.length < 60; m === 12 ? ((y += 1), (m = 1)) : (m += 1)) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    out.push(`wtq/m-${k}`);
    if (k >= end) break;
  }
  return out;
}

const wtItemSchema = z.object({ w: z.string().min(1).max(60), p: z.string().max(20), d: z.string().min(1).max(120), g: z.string().max(160), x: z.string().min(10).max(220), xd: z.string().min(5).max(260), lvl: z.enum(['B1', 'B2', 'C1', 'C2']), r: z.number().int().min(0) });

/** Einträge eines Monatsdokuments (tolerant: ungültige Einträge fallen still weg, ein ungültiges Dokument liefert nichts). */
export function readWtq(doc: Doc | null): WtRaw[] {
  const items = doc && Array.isArray(doc.items) ? (doc.items as unknown[]) : [];
  const out: WtRaw[] = [];
  for (const it of items.slice(0, 1000)) {
    const r = wtItemSchema.safeParse(it);
    if (r.success) out.push(r.data);
  }
  return out;
}

export async function loadSources(): Promise<SourceData> {
  const [{ CHARGE2 }, atlasText, colRaw, wtRaw] = await Promise.all([import('../content'), loadAtlasText(), loadColCharge(), loadWtBank()]);
  const atlas = JSON.parse(atlasText) as { items?: BandRaw[] };
  const col = (colRaw as { items?: ColRaw[] }).items ?? [];
  // Inhalts-Audit 04.11.2026 (english-teacher, Note 3/10): die Häufigkeitsliste trägt ungeprüfte Fremd-Sätze („He's a fan of Klingon opera.“)
  // und falsche Bedeutungen. Sie füllt keine neuen Wörter mehr nach, bis eine geprüfte Lehrer-Charge mit Business-Sätzen sie ersetzt
  // (`ATLAS_REFILL`); schon angelegte Wörter bleiben unverändert.
  const wt = (wtRaw as { items?: WtRaw[] }).items ?? [];
  return { job: CHARGE2.reviewed ? CHARGE2.items : [], col, band: ATLAS_REFILL ? (atlas.items ?? []) : [], wt };
}

const slug = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/** Satz, wie ihn die Karte trägt: ohne Klammern, wenn die App die Lücke selbst findet; sonst mit der Markierung der Lehrkraft. */
const shownEx = (x: string, word: string): string => (locateGap(plainEx(x), word) ? plainEx(x) : x);

/**
 * Karte eines Alltagsworts: erster Satz mit Übersetzung zum Kennenlernen, die weiteren als geprüfte Zusatzsätze `wx` (`alltag@1`; wechseln in den
 * späteren Abfragen, zählen auch bei mehreren Bedeutungen als sicher), „passt auch“ als `lex.gr.var`, Verwechslungen als `trap`.
 */
function alltagDoc(f: Fresh, id: string, nowMs: number): { path: string; doc: Doc } {
  // Höchstens 8: mehr läse das strenge `lex`-Schema nicht (die Karte wäre unlesbar). „Passt auch“ einer weiteren Bedeutung steht an ihr selbst.
  const syn = (f.syn ?? []).slice(0, 8);
  // Weitere Bedeutungen der Liste: dieselbe Form wie geprüfte Bedeutungen (domain/senses.ts `Mn`), sofort geübt wie die erste.
  const mns = (f.m2 ?? []).slice(0, SENSE_MAX - 1).flatMap((m): Mn[] => {
    const [a, ...more] = m.s;
    const pos = sensePos(m.p);
    return a ? [{ pos: pos ? cardPos(pos) : m.p, de: m.d, def: m.g, ex: a.x, exDe: a.xd, wx: more.map((s) => ({ en: shownEx(s.x, f.word), de: s.xd, pv: 'alltag@1', t: nowMs })), col: [], ...(m.syn.length ? { syn: m.syn.slice(0, 8) } : {}), t: nowMs, by: 'alltag@1' }] : [];
  });
  const doc: Doc = {
    id,
    word: f.word,
    de: f.de,
    def: f.def ?? '',
    pos: f.pos,
    level: f.lvl,
    ex: shownEx(f.ex, f.word),
    exDe: f.exDe ? { [exDeKey(plainEx(f.ex))]: f.exDe } : {},
    wx: (f.more ?? []).map((s) => ({ en: shownEx(s.en, f.word), de: s.de, sit: 'life', t: nowMs, pv: 'alltag@1' })),
    ...(f.trap?.length ? { trap: f.trap.slice(0, 3) } : {}),
    ...(mns.length ? { mns } : {}),
    alltag: { r: f.r, lvl: f.lvl },
    src: V5_SRC.alltag,
    ref: f.ref,
    added: dayKey(nowMs),
    order: f.r,
    state: 'new',
    col: [],
    lex: { ...emptyLex(f.word.trim().includes(' ') ? 'ch' : 'w', 'core', nowMs), ...(syn.length ? { gr: { var: syn } } : {}) },
  };
  return { path: `vocab/${id}`, doc };
}

/** Dokument eines neuen Lexems (Form wie `addLexeme` in api.ts). */
export function freshDoc(f: Fresh, nowMs: number, order: number): { path: string; doc: Doc } | null {
  const id = slug(f.word);
  if (!id || !f.ex || !f.de) return null;
  if (f.src === 'alltag') return alltagDoc(f, id, nowMs);
  const k = f.kind === 'chunk' ? 'ch' : f.word.trim().includes(' ') ? 'col' : 'w';
  const lex = { ...emptyLex(k, f.src === 'job' ? 'core' : 'edge', nowMs), core: f.core };
  const src = V5_SRC[f.src];
  const doc: Doc =
    f.kind === 'chunk'
      ? { id, en: f.word, de: f.de, src, ref: f.ref, created: nowMs, order, ex: f.ex, lex }
      : { id, word: f.word, de: f.de, ex: f.ex, pos: f.pos, src, ref: f.ref, added: dayKey(nowMs), order, state: 'new', col: [], lex, ...(f.exDe ? { exDe: { [exDeKey(f.ex)]: f.exDe } } : {}), ...(f.def ? { def: f.def } : {}) };
  return { path: `${f.kind}/${id}`, doc };
}

/**
 * Fehlende neue Lexeme anlegen, damit der heutige Plan nach den Gewichten mischen kann. `docs` = alle Wörter und Wendungen (auch ausgeblendete,
 * damit nichts doppelt entsteht), `items` = Katalog ohne Ausgeblendete. Liefert die angelegten Dokumente (für Katalog und Bestand im Speicher).
 * `place`: Einstufung; `null` = keine (Grenze 4.500), `'skip'` = Dokument da, aber nicht lesbar → Häufigkeitsliste heute auslassen (data-guard S7b).
 * Ab `REFILL_DOC_CAP` Dokumenten wird nichts angelegt. Ein Pfad, den ein zweiter Lauf am selben Tag schon angelegt hat (`'exists'`), zählt als
 * erledigt, damit zwei Läufe (zwei Geräte, Vorabplan) nicht doppelt nachfüllen.
 */
/** Frisch gelesene Karte unter `path`, wenn sie dasselbe Stichwort trägt wie `want` (schreibt nichts). */
async function sameCard(writer: Writer, path: string, want: Doc): Promise<Doc | null> {
  const head = (d: Doc): string => {
    const w = path.startsWith('chunk/') ? d.en : d.word;
    return typeof w === 'string' ? headwordOf(w) : '';
  };
  let got: Doc | null = null;
  try {
    await writer.transform(path, (cur) => {
      if (cur && head(cur) === head(want)) got = cur;
      return null;
    });
  } catch (err) {
    logError('vocab:refill-read', err, path);
  }
  return got;
}

export async function refillFresh(
  writer: Writer,
  o: { docs: ReadonlyMap<string, Doc>; items: readonly Item[]; quota: number; nowMs: number; place: Place | null | 'skip'; w: Weights; load: () => Promise<SourceData>; /** Heute schon fest vergebene neue Wörter (Rest des Plans): kein Vorrat, ihre Sinngruppen sind belegt. */ reserved?: readonly string[]; /** Alltagswörter, die zuerst kommen (`app/profile.alltag.up`). */ up?: readonly number[] },
): Promise<[string, Doc][]> {
  if (o.quota <= 0) return [];
  let room = REFILL_DOC_CAP - o.docs.size;
  if (room <= 0) return [];
  // Je Sinngruppe zählt höchstens ein wartendes Wort (domain/fresh.ts): sonst hielte eine Unterrichtsstunde voller ähnlicher Wendungen das Nachfüllen auf.
  const { stock, taken } = openStock(o.items, dayKey(o.nowMs), o.reserved);
  // Schneller Ausgang ohne Laden: genug Bestand für jede Quelle (Obergrenze = gesamtes Kontingent).
  const roughNeed = refillNeed(o.quota, stock, { alltag: o.quota, col: o.quota, job: o.quota, band: o.quota }, o.w);
  // Was im Alltags-Check gefehlt hat, kommt zuerst: dafür entsteht die Karte auch bei vollem Vorrat (höchstens so viele, wie heute kommen können).
  const up = o.up ?? [];
  const made = new Set([...o.docs.values()].map((d) => tagOf(d)?.r));
  const waiting = o.items.filter((it) => it.src === 'alltag' && it.order < 0 && isNewLex(it.lex)).length;
  const upNeed = Math.max(0, Math.min(o.quota, waiting + up.filter((r) => !made.has(r)).length) - waiting);
  if (roughNeed.alltag + roughNeed.col + roughNeed.job + roughNeed.band + upNeed === 0) return [];
  let data: SourceData;
  try {
    data = await o.load();
  } catch (err) {
    logWarn('vocab:refill-load', err);
    return [];
  }
  const have = new Set<string>();
  for (const [path, d] of o.docs) {
    const head = path.startsWith('chunk/') ? d.en : d.word;
    if (typeof head === 'string') have.add(headwordOf(head));
  }
  const today = dayKey(o.nowMs);
  const base = new Map<string, { path: string; intro: string }>();
  for (const it of o.items) {
    const d = o.docs.get(it.path);
    const head = d ? (it.path.startsWith('chunk/') ? d.en : d.word) : null;
    if (typeof head === 'string' && it.lex.intro) base.set(headwordOf(head), { path: it.path, intro: it.lex.intro });
  }
  const okSet = new Set((o.place && o.place !== 'skip' ? o.place.ok : []).map(headwordOf));
  // Nur, was heute auch drankommen könnte: ein Wort mit ähnlichem Sinn wie ein wartendes, kürzlich eingeführtes oder anderes Nachfüll-Wort bleibt
  // in der Liste und kommt an einem späteren Tag. So stimmt auch die Verteilung unten (eine Quelle voller Ähnlichem gibt ihren Anteil ab).
  const heads = new Set(have);
  const usable = (list: readonly Fresh[]): Fresh[] => {
    const out: Fresh[] = [];
    for (const f of list) {
      if (out.length >= o.quota) break;
      const h = headwordOf(f.word);
      const nd = heads.has(h) ? null : freshDoc(f, o.nowMs, 0);
      if (!nd || o.docs.has(nd.path)) continue;
      const sg = senseKeys(f.word, f.de);
      if (sg.some((k) => taken.has(k))) continue;
      for (const k of sg) taken.add(k);
      heads.add(h);
      out.push(f);
    }
    return out;
  };
  const pools = {
    // Zuerst, was im Alltags-Check gefehlt hat, dann in Listenreihenfolge.
    alltag: usable([...alltagPool(data.alltag ?? [], have)].sort((a, b) => orderOf(a.r!, up) - orderOf(b.r!, up))),
    col: usable(colPool(data.col, base, have, today)),
    job: usable(jobPool(data.job, have)),
    // Großpaket WT: zuerst die geprüfte Wortliste (unabhängig von der Einstufungsgrenze), danach – falls eingeschaltet – die Häufigkeitsliste.
    band: usable([
      ...alternate(wtPool(data.wt ?? [], have, okSet), wtPool(data.wtDb ?? [], have, okSet, 'atlas')),
      ...(o.place === 'skip' ? [] : bandPool(data.band, o.place?.edge ?? DEFAULT_EDGE, have, new Set((o.place?.ok ?? []).map(headwordOf)))),
    ]),
  };
  const need = refillNeed(o.quota, stock, { alltag: pools.alltag.length, col: pools.col.length, job: pools.job.length, band: pools.band.length }, o.w);
  need.alltag = Math.max(need.alltag, Math.min(upNeed, pools.alltag.length));
  const out: [string, Doc][] = [];
  let order = o.nowMs;
  for (const s of ['alltag', 'col', 'job', 'band'] as const) {
    let left = need[s];
    for (const f of pools[s]) {
      if (left <= 0 || room <= 0) break;
      const nd = freshDoc(f, o.nowMs, order++);
      if (!nd) continue;
      let r: 'created' | 'exists';
      try {
        r = await writer.createIfMissing(nd.path, nd.doc);
      } catch (err) {
        logError('vocab:refill-write', err);
        return out;
      }
      left--;
      // 'exists': ein zweiter Lauf (Heute friert den Plan ein, während die Runde startet) hat diesen Kandidaten gerade angelegt – dann gehört die
      // Karte auch zu dieser Runde – oder ein anderes Stichwort trägt die Kennung (dann nicht).
      const doc = r === 'created' ? nd.doc : await sameCard(writer, nd.path, nd.doc);
      if (doc) out.push([nd.path, doc]);
      room--;
    }
  }
  return out;
}

/**
 * Alltags-Check: die nächsten Wörter der Liste, die Emrah hier noch nicht kennengelernt hat – ohne pausierte, ohne `up` (schon gefehlt) und ohne
 * `skip` (kommen heute ohnehin dran). Eine wartende Karte wird benutzt, sonst ein Entwurf nur im Speicher: gespeichert wird er erst, wenn das Wort
 * gewusst war (`data/store.ts` `keepKnown`).
 */
export async function checkWords(src: AlltagSource, o: { docs: ReadonlyMap<string, Doc>; up: readonly number[]; skip: ReadonlySet<string>; nowMs: number }): Promise<[string, Doc][]> {
  const have = new Map<string, [string, Doc]>();
  const gone = new Set(o.up);
  for (const [path, d] of o.docs) {
    const lex = lexOf(d);
    const head = path.startsWith('chunk/') ? d.en : d.word;
    if (typeof head === 'string') have.set(headwordOf(head), [path, d]);
    const tag = tagOf(d);
    if (tag && (!lex || lex.intro !== null || d.hidden === true || o.skip.has(path))) gone.add(tag.r);
  }
  const list = (await Promise.all(filesFor(src.index, gone).map((f) => src.load(f)))).flatMap(readAlltag);
  let room = REFILL_DOC_CAP - o.docs.size;
  const out: [string, Doc][] = [];
  for (const f of alltagPool(list, new Set())) {
    if (out.length >= CHECK_SIZE) break;
    if (gone.has(f.r!)) continue;
    const old = have.get(headwordOf(f.word));
    if (old) {
      const lex = lexOf(old[1]);
      if (lex && !lex.of && lex.intro === null && old[1].hidden !== true && !o.skip.has(old[0]) && sameEntry(old[1], { d: f.de, p: f.pos })) out.push([old[0], { ...old[1], alltag: { r: f.r, lvl: f.lvl } }]);
      continue;
    }
    const nd = freshDoc(f, o.nowMs, 0);
    if (nd && !o.docs.has(nd.path) && room-- > 0) out.push([nd.path, nd.doc]);
  }
  return out;
}
