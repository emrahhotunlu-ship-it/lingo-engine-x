import { daysBetween } from '../../date';
import { hash32 } from '../../random';

// Paket O6: eigene Sätze als Beleg („bester eigener Satz“, Satz des Tages, Belege im Weg zu C1). Quelle ist `out/<Monat>`: dort steht zu jedem
// geprüften Text das Urteil. Bewusst NICHT aus `lex.os` („Deine Sätze“): dort ist nur das WORT geprüft, der Rest des Satzes kann Fehler haben.
//   clean    = Claude fand keinen Fehler, und die kleine Gegenprobe (`looksOff`) auch nicht
//   polished = Wort und Muster richtig, eine Kleinigkeit verbessert: gezeigt wird die verbesserte Fassung, und das steht dabei

type Doc = Readonly<Record<string, unknown>>;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export type OwnSentence = { id: string; d: string; text: string; quality: 'clean' | 'polished'; word: string; pat: string };

export const SENTENCE_MAX = 200;
const MIN_WORDS = 5;
const words = (s: string): string[] => s.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Grobe Gegenprobe ohne KI: „rised“ statt „risen“ (regelmäßige Endung an einem unregelmäßigen Verb), kleines „i“, doppeltes Wort, a/an vor Vokal. */
export function looksOff(text: string): boolean {
  if (/(^|\s)i(\s|$|')/.test(text) || /\b(\w+)\s+\1\b/i.test(text) || /\ban? an?\b/i.test(text) || /\ba (?!eu)(?=[aei])/i.test(text)) return true;
  return words(text).some((w) => /ed$/i.test(w) && isWrongRegular(w.toLowerCase()));
}

/** Verben, deren „-ed“-Form es nicht gibt (nur eindeutige, häufige; „learned“, „burned“ und Ähnliches sind richtig). */
const NO_ED = new Set(
  'rise arise give take make come go get find think buy bring teach catch sell tell keep leave feel meet pay say send spend build lose win hold know grow throw draw begin drink sing swim write drive speak choose break forget eat fall see understand become run sit stand hear read cut put shut hurt cost let'.split(' '),
);
function isWrongRegular(w: string): boolean {
  return [w.slice(0, -2), w.slice(0, -1), w.slice(0, -2).replace(/(.)\1$/, '$1')].some((s) => NO_ED.has(s));
}

/** Vorher das Hilfe-Beispiel angesehen (`fb.h`) oder Starthilfe benutzt (`fb.help`): kein eigener Beleg. */
const helped = (fb: Doc): boolean => !!fb.h || !!fb.help;

/** Eigene, geprüfte Sätze aus den Monatsdokumenten, neueste zuerst. */
export function ownSentences(docs: Iterable<Doc | null | undefined>): OwnSentence[] {
  const out: OwnSentence[] = [];
  for (const d of docs) {
    if (!d || !Array.isArray(d.items)) continue;
    for (const raw of d.items as unknown[]) {
      if (!isObj(raw) || !['bridge', 'clinic'].includes(str(raw.k))) continue;
      const own = str(raw.text);
      const day = str(raw.d);
      const fb = isObj(raw.fb) ? raw.fb : {};
      if (!own || !day || helped(fb)) continue;
      const fixed = str(fb.fixed);
      const base = { id: str(raw.id) || `${day}:${own.slice(0, 20)}`, d: day, word: str(fb.wd), pat: str(fb.pat) };
      const fits = (s: string): boolean => s.length <= SENTENCE_MAX && words(s).length >= MIN_WORDS && !looksOff(s);
      const same = !fixed || norm(fixed) === norm(own);
      if (raw.ok === true && same && fits(own)) out.push({ ...base, text: own, quality: 'clean' });
      else if (fb.w === 'ok' && fb.p === 'ok' && fixed && !same && fits(fixed)) out.push({ ...base, text: fixed, quality: 'polished' });
    }
  }
  return out.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.id < b.id ? 1 : -1));
}

/** Der beste Satz: fehlerfrei vor verbessert, dann der längere (bis 25 Wörter), dann der neuere. */
export function bestSentence(list: readonly OwnSentence[]): OwnSentence | null {
  const len = (s: OwnSentence): number => Math.min(25, words(s.text).length);
  return [...list].sort((a, b) => Number(b.quality === 'clean') - Number(a.quality === 'clean') || len(b) - len(a) || (a.d < b.d ? 1 : -1))[0] ?? null;
}

/** Satz des Tages: ein eigener Satz von früher, je Tag ein anderer (nie derselbe wie gestern, sobald es zwei gibt). */
export function sentenceOfDay(list: readonly OwnSentence[], today: string): OwnSentence | null {
  const pool = [...list].filter((s) => daysBetween(s.d, today) >= 1).sort((a, b) => a.id.localeCompare(b.id));
  if (!pool.length) return null;
  const off = hash32(pool.map((s) => s.id).join('|')) % pool.length;
  return pool[(Math.abs(daysBetween('2026-01-01', today)) + off) % pool.length] ?? null;
}

/** `texts` = längere Texte (Mail, Antwort, Zusammenfassung) unter `n`. */
export type WritingStats = { n: number; clean: number; texts: number };

/** Geprüfte eigene Texte und Sätze seit `from`: wie viele gesamt, wie viele ohne einen Fehler. Zählt Claudes Urteil, nicht die Gegenprobe. */
export function writingStats(docs: Iterable<Doc | null | undefined>, from: string, to: string): WritingStats {
  const s: WritingStats = { n: 0, clean: 0, texts: 0 };
  for (const d of docs) {
    if (!d || !Array.isArray(d.items)) continue;
    for (const raw of d.items as unknown[]) {
      if (!isObj(raw) || !['bridge', 'clinic', 'c1mail', 'reply', 'summary'].includes(str(raw.k))) continue;
      const day = str(raw.d);
      if (day < from || day > to || typeof raw.ok !== 'boolean') continue;
      // Mit angesehenem Hilfe-Beispiel ist es kein Beleg, aber auch kein Fehler: weder im Zähler noch im Nenner.
      if (helped(isObj(raw.fb) ? raw.fb : {})) continue;
      s.n++;
      if (!['bridge', 'clinic'].includes(str(raw.k))) s.texts++;
      if (raw.ok) s.clean++;
    }
  }
  return s;
}
