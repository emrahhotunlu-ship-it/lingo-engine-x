import { z } from 'zod';
import { logError, logWarn, type Writer } from '../shared';
import { type AlltagIndex, filesFor, type Tag, tagOf } from '../domain/alltag';
import { posOf } from '../domain/card';
import { headwordOf } from '../domain/dupes';
import { partsDe } from '../domain/flow';
import { deAll } from '../domain/senses';
import type { AlltagRaw } from '../domain/sources';

// Alltagsliste lesen (Portionen, domain/alltag.ts) und schon vorhandene Karten, deren Wort darin steht, mit Listenplatz und Niveau kennzeichnen.

type Doc = Record<string, unknown>;

const synSchema = z.string().trim().min(1).max(60);
const trapSchema = z.object({ w: z.string().trim().min(1).max(60), de: z.string().trim().min(1).max(140) });
/** Einzelne Angaben eines Eintrags: eine unbrauchbare fällt weg (gemeldet), die anderen bleiben. */
function parts<T>(raw: unknown, schema: z.ZodType<T>, what: string): T[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    logWarn('vocab:alltag', { message: 'keine Liste' }, what);
    return [];
  }
  return raw.flatMap((x: unknown) => {
    const r = schema.safeParse(x);
    if (!r.success) logWarn('vocab:alltag', r.error, what);
    return r.success ? [r.data] : [];
  });
}

const sentSchema = z.object({ x: z.string().min(6).max(220), xd: z.string().min(3).max(260) });
const senseSchema = z.object({ p: z.string().max(20), d: z.string().trim().min(1).max(120), g: z.string().max(200).catch(''), s: z.array(sentSchema).min(1).max(3), syn: z.unknown().optional() });

const entrySchema = z.object({
  r: z.number().int().min(1),
  w: z.string().trim().min(1).max(60),
  k: z.enum(['w', 'ch']),
  p: z.string().max(20),
  d: z.string().trim().min(1).max(120),
  g: z.string().max(200).catch(''),
  s: z.array(sentSchema).min(1).max(5),
  syn: z.unknown().optional(),
  trap: z.unknown().optional(),
  m2: z.unknown().optional(),
  lvl: z.enum(['A2', 'B1', 'B2']),
  also: z.string().max(120).optional().catch(undefined),
});

/** Einträge einer Portion; ein ungültiger Eintrag fällt weg (gemeldet), nie die ganze Portion. */
export function readAlltag(raw: unknown): AlltagRaw[] {
  const items = raw && typeof raw === 'object' && Array.isArray((raw as Doc).items) ? ((raw as Doc).items as unknown[]) : [];
  const out = items.flatMap((x) => {
    const r = entrySchema.safeParse(x);
    if (!r.success) return [];
    const { m2: raw2, also, ...e } = r.data;
    const m2 = parts(raw2, senseSchema, `${e.r} ${e.w} m2`).map((m) => ({ ...m, syn: parts(m.syn, synSchema, `${e.r} ${e.w} m2 syn`) }));
    return [{ ...e, syn: parts(e.syn, synSchema, `${e.r} ${e.w} syn`), trap: parts(e.trap, trapSchema, `${e.r} ${e.w} trap`), ...(m2.length ? { m2 } : {}), ...(also ? { also } : {}) }];
  });
  if (out.length !== items.length) logWarn('vocab:alltag', { message: `${items.length - out.length} ungültige Einträge` });
  return out;
}

/** Woher die Liste kommt (Tests geben eine eigene hinein). */
export type AlltagSource = { index: AlltagIndex; load: (file: string) => Promise<unknown> };

/** Die jetzt gebrauchten Portionen als eine Liste. `docs` = alle Karten (auch pausierte). */
export async function loadAlltag(src: AlltagSource, docs: ReadonlyMap<string, Doc>, up: readonly number[]): Promise<AlltagRaw[]> {
  const used = new Set<number>();
  for (const d of docs.values()) {
    const t = tagOf(d);
    if (t) used.add(t.r);
  }
  const parts = await Promise.all(filesFor(src.index, used, up).map((f) => src.load(f)));
  return parts.flatMap(readAlltag);
}

/** Wörter, die in deutschen Bedeutungen nur den Bau zeigen und keine gemeinsame Bedeutung beweisen. */
const FILL = new Set(['sich', 'etwas', 'jemand', 'jemanden', 'jemandem', 'einer', 'einen', 'einem', 'eine', 'nicht', 'auch', 'oder', 'sein', 'haben', 'werden', 'machen', 'kommen', 'gehen', 'ganz', 'lassen', 'bringen', 'stellen', 'über', 'unter', 'gegen', 'mehr', 'sehr']);
const deWords = (de: string): Set<string> => new Set(partsDe(de).flatMap((p) => [p.key, ...p.key.split(' ').filter((w) => w.length >= 4 && !FILL.has(w))]));
/**
 * Steht auf dieser Karte dasselbe Wort in derselben Bedeutung wie in der Liste? *outlet* „Verkaufsstelle“ ist nicht das Alltagswort „Steckdose“: so eine
 * Karte zählt nicht als Alltagswort. Gleich heißt: mindestens ein gemeinsames deutsches Wort (`also` = weitere deutsche Wörter für dieselbe Bedeutung,
 * nur hierfür). Ohne Bedeutung an der Karte entscheiden Wort und Wortart.
 */
export function sameEntry(doc: Doc, e: Pick<AlltagRaw, 'd' | 'p' | 'also'>): boolean {
  const de = deAll(doc) || (typeof doc.de === 'string' ? doc.de : '');
  const [a, b] = [posOf(doc.pos), posOf(e.p)];
  if (!de.trim()) return !(a && b && a !== b);
  const want = deWords(e.also ? `${e.d}, ${e.also}` : e.d);
  return [...deWords(de)].some((w) => want.has(w));
}

const headSchema = z.tuple([z.number().int().min(1), z.string().min(1), z.string(), z.string(), z.enum(['A2', 'B1', 'B2'])]);
/**
 * Listenplatz einer Karte für die Anzeige, auch wenn ihre Portion noch nicht dran war: Ein gekonntes Wort zählt sofort. An der Karte ändert das nichts.
 * `raw` = alltag-koepfe.json; ein unlesbarer Kopf fällt weg.
 */
export function headTags(raw: unknown): (doc: Doc, head: unknown) => Tag | null {
  const at = new Map<string, Pick<AlltagRaw, 'r' | 'd' | 'p' | 'lvl'>>();
  for (const x of Array.isArray(raw) ? raw : []) {
    const h = headSchema.safeParse(x);
    if (h.success) at.set(headwordOf(h.data[1]), { r: h.data[0], p: h.data[2], d: h.data[3], lvl: h.data[4] });
  }
  return (doc, head) => {
    const e = typeof head === 'string' ? at.get(headwordOf(head)) : undefined;
    return tagOf(doc) ?? (e && sameEntry(doc, e) ? { r: e.r, lvl: e.lvl } : null);
  };
}

/** Karten, deren Wort (in dieser Bedeutung) in der Liste steht, bekommen einmal `alltag {r, lvl}` (nur ergänzt). Liefert die gekennzeichneten Dokumente. */
export async function tagExisting(writer: Writer, list: readonly AlltagRaw[], docs: ReadonlyMap<string, Doc>): Promise<Map<string, Doc>> {
  const at = new Map(list.map((e) => [headwordOf(e.w), e]));
  const out = new Map<string, Doc>();
  for (const [path, doc] of docs) {
    const head = path.startsWith('chunk/') ? doc.en : doc.word;
    const e = typeof head === 'string' && !tagOf(doc) ? at.get(headwordOf(head)) : undefined;
    if (!e || !sameEntry(doc, e)) continue;
    const alltag = { r: e.r, lvl: e.lvl };
    try {
      await writer.transform(path, (cur) => (cur && !tagOf(cur) ? { update: { alltag } } : null));
      out.set(path, { ...doc, alltag });
    } catch (err) {
      logError('vocab:alltag-tag', err, path);
      break;
    }
  }
  return out;
}
