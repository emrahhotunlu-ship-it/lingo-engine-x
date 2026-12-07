import { hash32 } from '../shared';

// Musterbeispiel der Brücken-Sätze (Live-Kommentar Emrah 07.12.2026 zu `cp.pp`: „viel zu komplex und ohne Hilfe“). Rein.
// Die Karte zeigt IMMER „So sieht das Muster aus:“ mit einem Beispielsatz des Musters (auch mit Satzanfang), darunter klein die deutsche Übersetzung.
// Wahl: zuerst ein Beispiel aus dem Berufsalltag (Besprechung, Mail – die Aufgaben sind US-Business), dann eines mit Übersetzung, dann eines, in dem
// ein Signalwort des Musters steht (das wird hervorgehoben, z. B. „Based on“ bei `cp.pp`). Unter gleich guten fest je Wort und Muster (nichts würfelt).

type Ex = { en: string; de?: string | undefined; ctx: 'meeting' | 'mail' | 'talk' };
export type BridgeExample = { en: string; de: string | null; mark: [number, number] | null };

const norm = (s: string): string => s.replace(/[’‘]/g, "'").toLowerCase();

/** Erstes Signalwort des Musters im Satz (Groß-/Kleinschreibung egal, ganze Wörter) als `[von, bis)`, sonst `null`. */
export function signalSpan(text: string, signals: readonly string[]): [number, number] | null {
  const low = norm(text);
  for (const s of signals) {
    const sig = norm(s.trim());
    if (!sig) continue;
    const re = new RegExp(`(?<![a-z'])${sig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z'])`);
    const m = re.exec(low);
    if (m) return [m.index, m.index + sig.length];
  }
  return null;
}

/** Das Beispiel für Wort `seed` (z. B. `<wort>|<muster>`) oder `null`, wenn das Muster keines hat. */
export function bridgeExample(pat: { ex: readonly Ex[]; signals: readonly string[] }, seed: string): BridgeExample | null {
  const all = pat.ex
    .filter((e) => e.en.trim())
    .map((e) => {
      const mark = signalSpan(e.en, pat.signals);
      const de = e.de?.trim() ? e.de.trim() : null;
      const score = (e.ctx === 'talk' ? 0 : 4) + (de ? 2 : 0) + (mark ? 1 : 0);
      return { ex: { en: e.en.trim(), de, mark }, score };
    });
  if (!all.length) return null;
  const top = Math.max(...all.map((x) => x.score));
  const best = all.filter((x) => x.score === top);
  return best[hash32(seed) % best.length]?.ex ?? null;
}

/** Text in drei Teile: davor, hervorgehoben, danach (ohne gültige Stelle alles in `before`). */
export function splitMark(text: string, mark: readonly [number, number] | null): { before: string; mid: string; after: string } {
  if (!mark || mark[0] < 0 || mark[1] <= mark[0] || mark[1] > text.length) return { before: text, mid: '', after: '' };
  return { before: text.slice(0, mark[0]), mid: text.slice(mark[0], mark[1]), after: text.slice(mark[1]) };
}
