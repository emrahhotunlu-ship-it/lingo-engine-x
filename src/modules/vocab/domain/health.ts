import type { CardIssue } from './cardCheck';

// Polierrunde 2, Q1 Punkt 5 „Nichts mehr wegwerfen“ (docs/umbau/politur-2/plan.md): Was die Kartenprüfung (`checkCard`) beim Zeigen einer
// Karte als auffällig erkennt, geht in EIN zusammengefasstes, gedeckeltes Dokument `vmod/health` (A6 Nr. 6) – Futter für den Wochen-Durchgang
// der Lehrkraft (Q5). Rein. Ein Eintrag je Karte: Gründe, erster und letzter Lerntag, an wie vielen Lerntagen gesehen. Eine Karte, die beim
// Zeigen wieder stimmt, behält ihren Eintrag mit leeren Gründen und `ok` (der Lerntag, an dem sie zuletzt sauber war) – so sieht die Pflege,
// dass eine Korrektur gewirkt hat. Geschrieben wird nur, wenn sich etwas ändert (neue Karte, andere Gründe, neuer Lerntag).

type Doc = Record<string, unknown>;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);

/** Höchstens so viele Karten im Dokument (≈ 120 Byte je Eintrag, weit unter 256 KiB). */
export const HEALTH_MAX = 300;
/** Diese Gründe zählen hier nicht: fehlende Übersetzung des Hauptsatzes betrifft fast jede Lesekarte und holt die App auf Tipp. */
const IGNORED: ReadonlySet<CardIssue> = new Set<CardIssue>(['no_de']);

export type HealthItem = { p: string; r: string[]; f: string; d: string; n: number; ok?: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PATH = /^(vocab|chunk)\/[^/]{1,80}$/;

/** Einträge tolerant lesen (Ungültiges fällt weg). */
export function healthItems(doc: Doc | undefined): HealthItem[] {
  const raw = doc?.items;
  if (!Array.isArray(raw)) return [];
  const out: HealthItem[] = [];
  for (const x of raw) {
    if (!isObj(x) || typeof x.p !== 'string' || !PATH.test(x.p) || typeof x.f !== 'string' || !DAY.test(x.f) || typeof x.d !== 'string' || !DAY.test(x.d)) continue;
    const r = Array.isArray(x.r) ? x.r.filter((s): s is string => typeof s === 'string' && s.length <= 24).slice(0, 16) : [];
    const n = typeof x.n === 'number' && Number.isInteger(x.n) && x.n > 0 ? x.n : 1;
    out.push({ p: x.p, r, f: x.f, d: x.d, n, ...(typeof x.ok === 'string' && DAY.test(x.ok) ? { ok: x.ok } : {}) });
  }
  return out;
}

const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Neuer Stand aus den Beobachtungen einer Runde (`notes`: Karte → Gründe; leer = sauber). `null` = nichts zu schreiben. Eine saubere Karte
 * ohne Eintrag wird nicht aufgenommen. Gedeckelt: zuerst fallen die ältesten wieder sauberen Einträge, dann die am längsten nicht gesehenen.
 */
export function healthWith(cur: Doc | undefined, notes: ReadonlyMap<string, readonly CardIssue[]>, day: string, t: number): { v: 1; t: number; items: HealthItem[] } | null {
  // Eine künftige Fassung des Dokuments (`v` > 1) wird nie auf v1 zurückgeschrieben.
  if (cur && cur.v !== undefined && cur.v !== 1) return null;
  const items = healthItems(cur);
  const at = new Map(items.map((x, i) => [x.p, i]));
  let changed = false;
  for (const [p, all] of notes) {
    if (!PATH.test(p)) continue;
    const r = all.filter((x) => !IGNORED.has(x));
    const i = at.get(p);
    if (i === undefined) {
      if (!r.length) continue;
      at.set(p, items.length);
      items.push({ p, r: [...r], f: day, d: day, n: 1 });
      changed = true;
      continue;
    }
    const e = items[i]!;
    const n = e.d === day ? e.n : e.n + 1;
    const next: HealthItem = r.length ? { p, r: [...r], f: e.f, d: day, n } : { p, r: [], f: e.f, d: day, n, ok: day };
    if (sameList(next.r, e.r) && next.d === e.d && next.n === e.n && next.ok === e.ok) continue;
    items[i] = next;
    changed = true;
  }
  if (!changed) return null;
  let list = items;
  if (list.length > HEALTH_MAX) {
    const order = [...list].sort((a, b) => (a.ok ? 0 : 1) - (b.ok ? 0 : 1) || (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    const drop = new Set(order.slice(0, list.length - HEALTH_MAX).map((x) => x.p));
    list = list.filter((x) => !drop.has(x.p));
  }
  return { v: 1, t, items: list };
}
