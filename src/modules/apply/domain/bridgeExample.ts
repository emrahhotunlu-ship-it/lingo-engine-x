import { hash32, patternById } from '../shared';

// Musterbeispiel der Brücken-Sätze (Live-Kommentar Emrah 07.12.2026 zu `cp.pp`: „viel zu komplex und ohne Hilfe“). Rein.
// Die Karte zeigt ein Beispiel des Musters (auch mit Satzanfang), darunter klein die deutsche Übersetzung.
// Wahl: zuerst ein Beispiel aus dem Berufsalltag (Besprechung, Mail – die Aufgaben sind US-Business), dann eines mit Übersetzung. Bei den
// Partizip-Mustern (Thema `c1-participle`) kommen Beispiele mit festen Wendungen (based on, given, according to, considering) zuletzt: sie zeigen das Muster
// schlecht, das Subjekt dahinter tut nichts (Lehrer-Befund 07.12.2026). Unter gleich guten fest je Wort und Muster (nichts würfelt).
// Hervorhebung: die Musterstelle aus dem Inhalt (`ex.mark`); sonst bei Partizip-Mustern vom Satzanfang bis zum ersten Komma; sonst ein Signalwort.

type Ex = { en: string; de?: string | undefined; ctx: 'meeting' | 'mail' | 'talk'; mark?: string | undefined };
export type BridgeExample = { en: string; de: string | null; mark: [number, number] | null };

const norm = (s: string): string => s.replace(/[’‘]/g, "'").toLowerCase();
const FIXED_PARTICIPLE = /^(based on|given|according to|considering)\b/i;
/** Partizip-Muster (Thema `c1-participle`; nicht jedes `cp.*`, die Präzisions-Muster heißen auch so). */
const isParticiple = (id: string): boolean => patternById(id)?.topic === 'c1-participle';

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

/** Stelle von `part` im Satz (Groß-/Kleinschreibung und Apostroph-Formen egal), sonst `null`. */
function partSpan(text: string, part: string | undefined): [number, number] | null {
  const p = part?.trim();
  if (!p) return null;
  const i = norm(text).indexOf(norm(p));
  return i >= 0 ? [i, i + p.length] : null;
}

/** Vom Satzanfang bis vor das erste Komma (Partizip-Gruppe), sonst `null`. */
function headSpan(text: string): [number, number] | null {
  const i = text.indexOf(',');
  return i > 0 ? [0, i] : null;
}

/** Hervorhebung eines Beispiels des Musters `id`. */
export function exampleMark(id: string, e: Pick<Ex, 'en' | 'mark'>, signals: readonly string[]): [number, number] | null {
  return partSpan(e.en, e.mark) ?? (isParticiple(id) ? headSpan(e.en) : signalSpan(e.en, signals));
}

/** Das Beispiel für Wort `seed` (z. B. `<wort>|<muster>`) oder `null`, wenn das Muster keines hat. */
export function bridgeExample(pat: { id: string; ex: readonly Ex[]; signals: readonly string[] }, seed: string): BridgeExample | null {
  const all = pat.ex
    .filter((e) => e.en.trim())
    .map((e) => {
      const en = e.en.trim();
      const de = e.de?.trim() ? e.de.trim() : null;
      const fixed = isParticiple(pat.id) && FIXED_PARTICIPLE.test(en);
      const score = (fixed ? 0 : 8) + (e.ctx === 'talk' ? 0 : 4) + (de ? 2 : 0);
      return { ex: { en, de, mark: exampleMark(pat.id, { en, mark: e.mark }, pat.signals) }, score };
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
