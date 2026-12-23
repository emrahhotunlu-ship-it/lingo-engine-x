import { alignWords, bridgeNeedsFix, outId, repairNorm, techName } from '../shared';
import type { BridgeHelpVars, BridgeOut, BridgeTarget, BridgeVars, NewRepair, OutItem, PatVerdict, patternById } from '../shared';

type Pattern = NonNullable<ReturnType<typeof patternById>>;

// Ergebnis eines Brücken-Satzes (P4): Zeichen je Element, Gesamturteil und die Speicherformen. Rein.
//  - Zwei getrennte Zeichen (Wort, Muster): ✓ richtig · ✕ Fehler · – zählt nicht bzw. nicht sicher geprüft. Farbe nie allein, immer mit Wort.
//  - Gesamturteil der Karte: richtig nur, wenn beide richtig sind und kein weiterer Fehler da ist; falsch, sobald ein Element falsch ist.
//  - `out/<Monat>` (Art `bridge`): Satz, Urteile, Muster, Schreibzeit; `theme` = Wort-Kennung (für die 14-Tage-Sperre).
//  - Fehlersatz (`app/repair`): nur bei einem belegten Fehler mit anderer, richtiger Fassung; mit Muster (wenn das Muster falsch war), Situation und den
//    korrigierten Stellen (`fix`, Teilstücke der richtigen Fassung für die lokale Prüfung).
//  - Rückfluss an Wörter-App und Grammatik ist abschaltbar: `app/profile.acfg.rf = 0` (Notbremse in der Datenbank, gilt auf allen Geräten).

type Doc = Readonly<Record<string, unknown>>;

/**
 * Eingaben der Claude-Aufträge `apply-bridge` und `apply-bridge-help` aus EINER Quelle (Stimmigkeit, Polierrunde 2 Punkt 7): Wort mit der gefragten
 * Bedeutung (`target.word.de`) und das Muster der Aufgabe (`target.pat` → `pattern`) – dieselben, die über dem Feld stehen.
 */
export function bridgeAskVars(target: BridgeTarget, pattern: Pattern, sentence: string, uiLang: BridgeVars['uiLang'], ctx?: string, situation?: BridgeTask | null): BridgeVars {
  return {
    word: { word: target.word.word, meaning: target.word.de || 'any common meaning', kind: target.word.kind, example: target.word.example },
    pat: { id: pattern.id, name: techName(pattern, 'en'), form: pattern.form.en, use: pattern.use.en, example: pattern.ex[0]?.en ?? '', trap: { bad: pattern.trap.bad, good: pattern.trap.good } },
    ...(situation ? { situation: `${situation.sit} ${situation.say}`.trim(), ...(situation.starter ? { starter: situation.starter } : {}) } : target.frame ? { situation: target.frame.en, starter: target.frame.starter } : {}),
    sentence,
    uiLang,
    ...(ctx !== undefined ? { ctx } : {}),
  };
}

/** Eingaben für „Hilfe – Beispiel mit meinem Wort“ (`apply-bridge-help`): dieselbe Bedeutung, dasselbe Muster. */
export function bridgeHelpVars(target: BridgeTarget, pattern: Pattern, uiLang: BridgeHelpVars['uiLang']): BridgeHelpVars {
  return {
    word: { word: target.word.word, meaning: target.word.de, kind: target.word.kind },
    pat: { id: pattern.id, name: techName(pattern, 'en'), form: pattern.form.en, use: pattern.use.en, example: pattern.ex[0]?.en ?? '' },
    ...(target.frame ? { situation: target.frame.en, starter: target.frame.starter } : {}),
    uiLang,
  };
}

/** Die gestellte Aufgabe vom Sinn her: Situation, Aussage („Sag, …“) und – nur beim geprüften Rahmen – der Satzanfang. */
export type BridgeTask = { sit: string; say: string; starter: string | null; src: 'claude' | 'frame' };

/** Aufgabe aus dem geprüften Inhalt: Situation des Rahmens (falls vorhanden) und die Aussage des Musters. */
export const frameTask = (target: BridgeTarget, pattern: Pattern, lang: 'de' | 'en'): BridgeTask => ({ sit: target.frame ? target.frame[lang] : '', say: pattern.say?.[lang] ?? '', starter: target.frame?.starter ?? null, src: 'frame' });

/** Der Satz bricht ab („Our cloud is very secure. We“): letzter Teil ohne Satzzeichen mit höchstens drei Wörtern, oder insgesamt unter vier Wörtern. */
export function unfinished(sentence: string): boolean {
  const s = sentence.trim();
  const count = (x: string): number => x.split(/\s+/).filter(Boolean).length;
  if (count(s) < 4) return true;
  if (/[.!?…]["”’')]*$/.test(s)) return false;
  const parts = s.split(/[.!?…]["”’')]*\s+/);
  return parts.length > 1 && count(parts[parts.length - 1] ?? '') <= 3;
}

export type Mark = 'ok' | 'bad' | 'open';

export const wordMark = (v: BridgeOut['word']['v']): Mark => (v === 'ok' ? 'ok' : v === 'odd' || v === 'wrong' ? 'bad' : 'open');
export const patMark = (v: PatVerdict): Mark => (v === 'ok' ? 'ok' : v === 'wrong' ? 'bad' : 'open');

export type BridgeVerdict = 'ok' | 'near' | 'wrong';

/** Gesamturteil: beide richtig und kein weiterer Fehler → richtig; ein Element falsch → falsch; sonst (zählt nicht, vermieden, unsicher, Zusatzfehler) → fast. */
export function bridgeVerdict(o: Pick<BridgeOut, 'word' | 'pat' | 'extra'>): BridgeVerdict {
  const w = wordMark(o.word.v);
  const p = patMark(o.pat.v);
  if (w === 'bad' || p === 'bad') return 'wrong';
  return w === 'ok' && p === 'ok' && !o.extra ? 'ok' : 'near';
}

/** Gibt es eine bessere Fassung zum Vergleichen? Nur bei einem Fehler, mit einer Fassung, die sich vom eigenen Satz unterscheidet. */
export function hasFix(o: BridgeOut, sentence: string): boolean {
  const fixed = o.fixed.trim();
  return bridgeNeedsFix(o) && !!fixed && repairNorm(fixed) !== repairNorm(sentence);
}

export type BridgeRun = {
  day: string;
  /** Zeitpunkt der Prüfung (ms): Kennung des Ergebnisses und Idempotenz-Schlüssel des Rückflusses. */
  now: number;
  target: BridgeTarget;
  sentence: string;
  out: BridgeOut;
  /** Schreibzeit bis zum Prüfen in ms. */
  ms: number;
  /**
   * Vorher „Hilfe – Beispiel mit meinem Wort“ angesehen: `n` = 1 gesehen, 2 nach dem Einklappen noch einmal aufgeklappt (im Ergebnis `fb.h`);
   * `text` = der Hilfesatz (Vergleich mit dem eigenen Satz, `helpCopied`).
   */
  help?: { n: 1 | 2; text: string } | null;
};

/** Eintrag für `out/<Monat>`: idempotent über die Kennung (Art + Zeit der Prüfung). */
export function bridgeOutItem(r: BridgeRun): OutItem {
  const o = r.out;
  const fb: Record<string, unknown> = { w: o.word.v, p: o.pat.v, pat: r.target.pat, wd: r.target.word.word, lv: r.target.word.lv, s: r.target.slot };
  if (o.word.err) fb.we = o.word.err;
  if (o.fixed.trim()) fb.fixed = o.fixed.trim();
  if (o.keep.trim()) fb.keep = o.keep.trim();
  if (o.extra) fb.x = [o.extra.from, o.extra.to];
  if (r.help) fb.h = r.help.n;
  return { id: outId('bridge', r.now), k: 'bridge', d: r.day, t: r.now, theme: r.target.word.key, ok: bridgeVerdict(o) === 'ok', text: r.sentence.trim(), fb, ms: r.ms };
}

const edge = (s: string): string => s.replace(/^[\s.,;:!?"“”„'‘’()]+|[\s.,;:!?"“”„'‘’()]+$/g, '');

/** Die korrigierten Stellen: zusammenhängende ersetzte oder ergänzte Wörter der richtigen Fassung (höchstens 6). */
export function fixSpans(given: string, fixed: string): string[] {
  const out: string[] = [];
  let run: string[] = [];
  const flush = (): void => {
    const s = edge(run.join(' '));
    if (s && !out.includes(s)) out.push(s);
    run = [];
  };
  for (const op of alignWords(given, fixed)) {
    // `del` = ein Wort der richtigen Fassung fehlt im eigenen Satz, `sub`/`typo` = ersetzt; `ins` (überzähliges eigenes Wort) hat keine Stelle in der Lösung.
    if ((op.op === 'sub' || op.op === 'del' || op.op === 'typo') && op.expected) run.push(op.expected);
    else if (op.op !== 'ins') flush();
  }
  flush();
  return out.slice(0, 6);
}

/**
 * Polierrunde 2 Q3 Punkt 2 (Emrah F3 = A): Ein eigener Satz wird nur dann zum Fehlersatz, wenn Claudes Prüfung (dieselbe Antwort, kein
 * weiterer Aufruf) ausdrücklich einen ECHTEN Fehler nennt: Wort in falscher Bedeutung (`wrong`), am Wort ein Form-, Präpositions- oder
 * Partnerwort-Fehler (`odd` mit `form`/`prep`/`colloc`), Muster falsch (`wrong`) oder ein weiterer klarer Fehler (`extra`). „Klingt nur
 * anders“ (`odd` wegen Ton/Register oder ohne Fehlerklasse) bleibt Hinweis in der Rückmeldung, kein Fehlersatz.
 */
const REAL_ODD: ReadonlySet<string> = new Set(['form', 'prep', 'colloc']);
export function realError(o: Pick<BridgeOut, 'word' | 'pat' | 'extra'>): boolean {
  return o.word.v === 'wrong' || (o.word.v === 'odd' && o.word.err !== null && REAL_ODD.has(o.word.err)) || o.pat.v === 'wrong' || o.extra !== null;
}

/** Fehlersatz zu einem Brücken-Satz oder `null`. `ctx` = Situation der Aufgabe (oder das Muster) in der Oberflächensprache. */
export function bridgeRepair(r: BridgeRun, ctx: string | null): NewRepair | null {
  if (!hasFix(r.out, r.sentence) || !realError(r.out)) return null;
  const o = r.out;
  const patWrong = o.pat.v === 'wrong';
  const why = (wordMark(o.word.v) === 'bad' ? o.word.why : '') || (patWrong ? o.pat.why : '') || o.extra?.why || o.word.why || o.pat.why || null;
  const fix = fixSpans(r.sentence.trim(), o.fixed.trim());
  return { wrong: r.sentence.trim(), right: o.fixed.trim(), why, src: 'write', ctx: ctx?.trim() ? ctx.trim() : null, fix: fix.length ? fix : null, pat: patWrong ? r.target.pat : null };
}

/** Ist der Rückfluss eingeschaltet? Standard an; `app/profile.acfg.rf = 0` schaltet ihn aus (Ergebnis und Fehlersatz bleiben). */
export function flowbackOn(profile: Doc | null | undefined): boolean {
  const c = profile?.acfg;
  return !(c && typeof c === 'object' && !Array.isArray(c) && (c as Doc).rf === 0);
}

/** Soll das Wort-Urteil an die Wörter-App gehen? Nicht, wenn das Wort gar nicht vorkam (kein Versuch, kein Ersatzwort). */
export const reportsWord = (o: BridgeOut['word']): boolean => o.v !== 'unused' || !!o.at.trim();

/**
 * Hat Emrah den vorgeschlagenen Satzanfang übernommen (der Satz beginnt mit ihm, Groß-/Kleinschreibung egal)? Dann steht das Muster schon im
 * vorgegebenen Teil – der Satz zählt nicht als freie Verwendung des Musters (Prüfbefund learning-scientist 13.11.2026).
 */
export function starterUsed(given: string, starterHead: string | null | undefined): boolean {
  const head = starterHead?.trim();
  return !!head && given.trim().toLowerCase().startsWith(head.toLowerCase());
}

const tokens = (s: string): string[] => s.toLowerCase().replace(/[’‘`]/g, "'").match(/[a-z0-9']+/g) ?? [];

/** Ab diesem Anteil eigener Wörter, die auch im Hilfesatz stehen, gilt der Satz als (fast) abgeschrieben. */
export const HELP_COPY_SHARE = 0.6;

/**
 * Anteil der Wörter des eigenen Satzes, die auch im Hilfesatz stehen (jedes Wort des Hilfesatzes zählt höchstens so oft, wie es dort steht).
 * Lernwissenschaft 07.12.2026: wie beim Kartensatz zählt ein Satz nah am Hilfesatz nicht als eigener Satz mit dem Wort.
 */
export function helpOverlap(sentence: string, help: string): number {
  const own = tokens(sentence);
  if (!own.length) return 0;
  const pool = new Map<string, number>();
  for (const w of tokens(help)) pool.set(w, (pool.get(w) ?? 0) + 1);
  let hit = 0;
  for (const w of own) {
    const n = pool.get(w) ?? 0;
    if (n > 0) {
      hit++;
      pool.set(w, n - 1);
    }
  }
  return hit / own.length;
}

/** Ist der eigene Satz zu nah am Hilfesatz (mindestens 60 % seiner Wörter)? Dann kein Wort-Beleg. */
export const helpCopied = (sentence: string, help: string | null | undefined): boolean => !!help?.trim() && helpOverlap(sentence, help) >= HELP_COPY_SHARE;

/**
 * Zählt der Satz für „frei verwendet“ beim Muster (`grammar/<thema>.fu`)? Nur ein richtig benutztes Muster ohne Hilfe: ohne übernommenen Satzanfang
 * und ohne vorher angesehenes Beispiel mit dem eigenen Wort (Hilfe zählt wie der Satzanfang, Live-Kommentar 07.12.2026). Die Urteile bleiben gleich.
 */
export const countsFreeUse = (o: Pick<BridgeOut, 'pat'>, opts: { starterUsed?: boolean; helped?: boolean } = {}): boolean => o.pat.v === 'ok' && !opts.starterUsed && !opts.helped;

/** Anderes Wort statt des Zielworts: die Karte sagt zuerst, was dastand (Offensive O8; sonst passt die Begründung nicht zu „nicht benutzt“). */
export const evaded = (o: BridgeOut): boolean => o.word.v === 'unused' && !!o.word.at.trim();
