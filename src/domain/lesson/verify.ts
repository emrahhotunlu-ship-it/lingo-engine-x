import { cardUnitVerdict } from '../lexicon/unitHeld';
import { locate } from '../srs/context';
import type { LessonCorrection, LessonGap, LessonWord } from './types';

// Was Claude aus dem Text zieht, prüft die App gegen den Text selbst (O5): Eine Lücke, die die Lehrkraft nie geschrieben hat, und ein Zitat, das
// Emrah nie gesagt hat, werden nicht gezeigt. Rein, ohne KI.

/** Vergleichsform: Kleinbuchstaben, nur Wörter; Striche, Anführungszeichen, Lücken und Zeilenumbrüche fallen weg. */
export const plain = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .replace(/(^|\s)'+|'+(?=\s|$)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** Kommt `part` als ganze Wortfolge in `text` vor (beide schon in Vergleichsform)? */
export const within = (text: string, part: string): boolean => !!part && ` ${text} `.includes(` ${part} `);

export const GAP = '___';
const BLANK = /_{2,}|\.{4,}|…{2,}/g;

/** Auswahl in Klammern („come into ___ (effect / affect) in January“) gehört nicht zum Satz. */
const PAREN = /\([^()\n]{1,80}\)/g;

/** Lücken der Lehrkraft: genau eine Lücke, der Satz steht im Text, die Lösung passt. Ungültige fallen weg. */
export function checkGaps(raw: string, gaps: readonly LessonGap[]): LessonGap[] {
  const text = plain(raw.replace(PAREN, ' '));
  // Lösungsteil des Blatts; ein Wortkasten allein sagt nicht, welche Wendung in welchen Satz gehört.
  const at = raw.search(/\b(?:answer key|answers|key|solutions?|lösung(?:en|sschlüssel)?)\b\s*:?/i);
  const solved = at < 0 ? '' : plain(raw.slice(at));
  const lines = raw.split('\n').filter((l) => /\([^()]*\/[^()]*\)/.test(l));
  const out: LessonGap[] = [];
  const seen = new Set<string>();
  for (const g of gaps) {
    const s = g.s.replace(PAREN, ' ').replace(BLANK, GAP).replace(/\s{2,}/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim();
    if (s.split(GAP).length !== 2) continue;
    const key = plain(s);
    const a = g.a.trim();
    if (!a || key.split(' ').length < 3 || !within(text, key) || seen.has(key)) continue;
    seen.add(key);
    const opts = lines.filter((l) => within(plain(l.replace(PAREN, ' ')), key)).flatMap((l) => (/\(([^()]*\/[^()]*)\)/.exec(l)?.[1] ?? '').split('/')).map((o) => o.trim()).filter(Boolean);
    const base = raw.split('\n').filter((l) => within(plain(l.replace(PAREN, ' ')), key)).map((l) => /_{2,}\s*\(([^()/]{2,30})\)/.exec(l)?.[1]?.trim() ?? '').find((b) => b && b.split(/\s+/).length <= 3);
    const { ai: _ai, opts: _opts, base: _base, ...rest } = g;
    void _base;
    void _ai;
    void _opts;
    // Steht die Lösung nicht im Lösungsteil und der ausgefüllte Satz nirgends, hat Claude sie bestimmt.
    out.push({ ...rest, s, a, ...(within(solved, plain(a)) || within(text, plain(s.replace(GAP, a))) ? {} : { ai: true }), ...(opts.some((o) => plain(o) === plain(a)) ? { opts } : {}), ...(base ? { base } : {}) });
  }
  return out;
}

/** Korrekturen aus Notizen: steht der falsche Satz im Text, ist er Emrahs Satz (`said`), sonst ein Beispiel zur Notiz. */
export function checkCorrections(raw: string, list: readonly LessonCorrection[]): LessonCorrection[] {
  const text = plain(raw);
  return list.map((c) => ({ ...c, said: within(text, plain(c.wrong)) }));
}

/** Nur wörtlich belegte Zitate (Mitschrift). */
export const quoted = <T extends { quote: string }>(own: string, list: readonly T[]): T[] => {
  const text = plain(own);
  return list.filter((x) => plain(x.quote).split(' ').length >= 2 && within(text, plain(x.quote)));
};

export type WordGate = 'ok' | 'loose' | 'no_example';

/** Tor vor der Karte: Beispielsatz mit dem Wort (Kap. 15) und feste Einheit statt zufälliger Wortgruppe (docs/umbau/card-quality.md). */
export function wordGate(w: Pick<LessonWord, 'en' | 'ex'>): WordGate {
  const hit = w.ex.trim() ? locate(w.ex, w.en) : null;
  if (!hit || plain(w.ex).split(' ').length < 3 || w.ex.includes(GAP)) return 'no_example';
  if (!/\s/.test(w.en.trim())) return 'ok';
  return cardUnitVerdict(w.en).verdict === 'check' ? 'loose' : 'ok';
}

/** Wendung in Kartenform: Auslassungspunkte und Anführungszeichen weg, Satzanfang klein („Having said that…“ → „having said that“). */
export function tidyPhrase(en: string): string {
  const s = en
    .replace(/[“”"„]/g, '')
    .replace(/^\s*(?:…|\.{2,})\s*|\s*(?:…|\.{2,})\s*$/g, '')
    .replace(/[\s,;:.]+$/, '')
    // Platzhalter am Ende: „get back to someone“ → „get back to“ (sonst entsteht ein hölzerner Satz mit „someone“).
    .replace(/(\s\S+)\s+(?:someone|somebody|something|sb\.?|sth\.?)$/i, '$1')
    .trim();
  // Klein nur, wenn der Rest klein ist und kein „I“ am Anfang steht: „CRM system“ und „I'd say“ bleiben.
  return /^(?!I\b)[A-Z][a-z]/.test(s) && /\s/.test(s) && !/\s[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}
