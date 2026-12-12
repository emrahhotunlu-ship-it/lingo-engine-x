import { logInfo } from './diagnostics';
import { KEY_PREFIX, local } from './storage';

// Messpunkte für Wartezeiten (Polierrunde 2 Q4 Punkt 2, docs/umbau/politur-2/plan.md): erstmals echte Werte von Emrahs iPhone und Mac, statt nach
// Gefühl nachzubessern. Je Lerntag wenige Zeiten, zusammengefasst (Anzahl, Median, längste) im Browser-Speicher; ins Diagnose-Protokoll (Einstellungen ›
// Diagnose) kommt EINE Zeile je Art beim ersten Wert der Seite und danach nur Ausreißer (ab 5 s) – das Protokoll läuft nicht voll. Nie Lernfortschritt,
// nie in die Datenbank (Schwellen erst nach den Messwerten setzen). Arten: Start bis Heute bedienbar, Wörter-Plan bereit, Stimme bereit, Antwortzeit je
// Claude-Vorlage.

export type WaitKind = 'start' | 'words-plan' | 'voice-ready' | `ai:${string}`;

const KEY = `${KEY_PREFIX}waits`;
/** Höchstens so viele Werte je Art und Tag (für den Median). */
const KEEP = 20;
/** Ab hier gilt ein Wert als Ausreißer und kommt zusätzlich ins Protokoll. */
const OUTLIER_MS = 5_000;

type Day = { d: string; k: Record<string, number[]> };

const logged = new Set<string>();

const today = (now: number): string => {
  const t = new Date(now - 4 * 3_600_000);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

function read(d: string): Day {
  const v = local.getJson<Day>(KEY);
  return v && v.d === d && v.k && typeof v.k === 'object' ? v : { d, k: {} };
}

/** Median und längste Zeit (rein). */
export function summary(list: readonly number[]): { n: number; med: number; max: number } {
  const s = [...list].sort((a, b) => a - b);
  return { n: s.length, med: s.length ? (s[Math.floor((s.length - 1) / 2)] ?? 0) : 0, max: s.length ? (s[s.length - 1] ?? 0) : 0 };
}

/** Eine Wartezeit vermerken (Millisekunden). Ungültiges wird ignoriert; wirft nie. */
export function recordWait(kind: WaitKind, ms: number, now: number = Date.now()): void {
  if (!Number.isFinite(ms) || ms < 0) return;
  const v = Math.round(ms);
  const day = read(today(now));
  day.k[kind] = [...(day.k[kind] ?? []), v].slice(-KEEP);
  local.set(KEY, JSON.stringify(day));
  if (!logged.has(kind) || v >= OUTLIER_MS) {
    logged.add(kind);
    const s = summary(day.k[kind] ?? []);
    logInfo(`wait:${kind}`, `${(v / 1000).toFixed(1)} s`, `heute ${s.n}×, Median ${(s.med / 1000).toFixed(1)} s, längste ${(s.max / 1000).toFixed(1)} s`);
  }
}

/** Zusammenfassung von heute je Art (für Diagnose-Zeile und Tests). */
export function waitsToday(now: number = Date.now()): Record<string, { n: number; med: number; max: number }> {
  const day = read(today(now));
  return Object.fromEntries(Object.entries(day.k).map(([k, l]) => [k, summary(l)]));
}
