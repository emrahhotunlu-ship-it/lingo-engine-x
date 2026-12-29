import { isProblem, leechTreatment } from './leech';
import { addDays, dayKey } from '../shared';
import { type Band, bandOf } from './band';
import { type CardSentence, chooseSentence, type Cue, cueOf, exampleKey, exDeKey, familyCard, headShown, type Pos, posOf, sentencesOf, targetOf, type Teach, tipOf, usableSentences, gapUse } from './card';
import { ANCHOR_NEW_DAY, anchorRenewed, famOf, type FamPos } from './care';
import { type Catalog, loadByDay } from './catalog';
import { type Check, type CheckDict, checkAnswer, damerau, inflections, normalize, type Target } from './check';
import { FORM_SPEC } from './grade';
import { meaningBare } from './forms';
import { type Answer, type AnswerResult, applyAnswer, FLAG, type PlanCtx, probeResult } from './planner';
import type { UseInput } from './apply';
import type { Task } from './session';
import { type Meaning, meaningFor, meaningKeys, meaningsOf, rankOf, type SenseChoice, senseChoice, senseSlot, shownMeanings, viewOf } from './senses';
import { hash32 } from './rand';
import { V5_SRC } from './sources';
import { formsOf, toPattern } from './synForm';
import { sameNumberDe } from './wordForms';
import type { Form, FormStats, Grade, Lex, Outcome, VocabCfg } from './types';

// Wörter-Modul V3 Schritt 2b: Ablauf EINER Lernkarte, rein gerechnet (v3-bau.md §1–3). Was die Karte zeigt (`cardOf`), wie eine Antwort
// gewertet wird (`evaluate`), welche Buchung daraus wird (`answerOf`) und das Band davor (`previewOf`). Geschrieben wird erst beim Weiter
// (data/store.ts); der Entwurf dafür ist `Draft` (im Browser unter `lx:vm-pending`, nachgebucht nur, wenn das Lexem ihn noch nicht kennt).

type Doc = Record<string, unknown>;

/**
 * Darstellung: `intro` neues Wort (Satz, kurz versuchen, aufdecken) · `probe` „Kenne ich schon“ frei ohne Satz · `gap` Lücke im Satz ·
 * `nosent` Deutsch → Englisch ohne Satz (bei `probe` seit Politur P2: Wort → deutsche Bedeutung, siehe `asksMeaning`) · `meaning` markiertes Wort im Satz → deutsche Bedeutung (Verstehen-Spur) ·
 * `flip` Anki-Modus: Wort (im Satz) → Aufdecken → Selbsturteil (nur Verstehen, A7/F3) ·
 * `tone_mean` Hören → Bedeutung: nur der Klang des Worts, getippt wird die deutsche Bedeutung (Verstehen) ·
 * `listen` Satz hören → Wort tippen: der Satz wird vorgelesen, im Text ist das Wort eine Lücke (Verstehen, höchstens „Gut“).
 */
export type CardMode = 'intro' | 'probe' | 'gap' | 'nosent' | 'meaning' | 'flip' | 'tone_mean' | 'listen';

/**
 * Politur P2 (E3 „Hören“, „Kennst du es schon?“): Karten, deren Antwort die deutsche Bedeutung ist – „Bedeutung lesen“ (Wort markiert im
 * Satz), „Hören → Bedeutung“ (nur der Klang des Worts) und die Probe nach „Ja, prüf mich“ (das Wort stand auf der Vorkarte schon da; die
 * Probe prüft, ob Emrah es versteht, das Benutzen prüft die Kontrolle in 7 Tagen). Lösung, Prüfung und Warum laufen für alle gleich.
 */
export const asksMeaning = (mode: CardMode): boolean => mode === 'meaning' || mode === 'tone_mean' || mode === 'probe';
/** Bedeutung ohne Satz („hier“ passt nicht): Hören → Bedeutung, Probe und „Bedeutung“ ohne Satz. Ihr Warum hat eigene Texte `vmWhyBare…`. */
export const bareMeaning = (m: Pick<CardModel, 'mode' | 'sentence'>): boolean => m.mode === 'tone_mean' || m.mode === 'probe' || (m.mode === 'meaning' && !m.sentence);
/** Hör-Karten (Politur P2): Ton ist die Frage; ohne Ton zeigt die Karte stattdessen die Textform (`textOf`). */
export const isHear = (mode: CardMode): boolean => mode === 'tone_mean' || mode === 'listen';

/**
 * „Kann gerade nicht hören“ (Politur P2): dieselbe Abfrage als Text – „Bedeutung lesen“ im selben Satz (Satz hören) bzw. das Wort als Text
 * (Hören → Bedeutung). Gebucht wird dann `meaning`; der Wechsel selbst hat keine Note. Andere Karten bleiben, wie sie sind.
 */
export function textOf(m: CardModel): CardModel {
  return isHear(m.mode) ? { ...m, mode: 'meaning', form: 'meaning' } : m;
}

export type CardModel = {
  path: string;
  mode: CardMode;
  /** Form, mit der die Antwort gebucht wird (Formen ohne eigene Darstellung fallen auf `gap`/`nosent`/`meaning` zurück, ehrlich gebucht). */
  form: Form;
  head: string;
  de: string;
  /** Englische Erklärung aus dem Wort-Dokument (`def`), leer ohne. Nur Anzeige (Einführungs- und Wortkarte). */
  def?: string;
  pos: Pos | null;
  teach: Teach;
  sentence: CardSentence | null;
  /** Gesuchtes (Englisch; bei `meaning` das markierte Wort). */
  answer: string;
  target: Target;
  /** „Gesucht: …“ an der Lücke. */
  cue: Cue | null;
  /** Lernschritt A: Anfangsbuchstaben stehen schon da (Tipp gilt als genutzt). */
  firstLetters: boolean;
  moreSentences: boolean;
  col: unknown;
  /** „Nicht verwechseln“: geprüfte Verwechslungen des Worts (`doc.trap`, Alltagsliste). */
  traps?: Trap[];
  /** Kontrastkarte (M14, ohne Planwirkung): womit verwechselt (`w`, null = Leech) und die Lehrer-Falle (falscher Freund / Paar). */
  contrast?: { w: string | null; ff: string | null; pair: string | null };
  /**
   * Wortfamilie (Emrah 25.11.2026): gesucht ist eine andere Form des Stichworts (`form`, Wortart, Bedeutung), das Stichwort steht als
   * Stammwort in Klammern hinter der Lücke. `answer` ist die Form, wie sie im Satz steht.
   */
  fam?: { stem: string; form: string; pos: FamPos; de: string };
  /**
   * Mehrere Bedeutungen (Emrah 30.11.2026, S4): „Welche Bedeutung ist hier gemeint?“ – Auswahl unter den deutschen Bedeutungen der eingeführten
   * Geschwister (`options`, richtig = `right`, englische Kurzdefinitionen `defs` für das Warum). Das Wort steht markiert im Satz (nicht verdeckt).
   * Gebucht als `meaning` (Verstehen) mit Kennzeichen `FLAG.sense`, ohne Zeit-Urteil (höchstens „Gut“): keine neue Form, damit ältere Fassungen
   * (Rückweg) Lexem, Verlauf und Statistik weiter lesen.
   */
  sense?: { options: string[]; right: number; defs: string[]; cue: string | null; pat: string | null };
  /** Die gefragte Bedeutung ist nicht die wichtigste (Rang 1): ein Fehler wiegt milder (planner.ts, learning-scientist Nr. 5). */
  side?: boolean;
  /**
   * Mehrere Bedeutungen (learning-scientist 30.11.2026, Blocker 1): deutsche Bedeutungen der ANDEREN Bedeutungen desselben Worts. Im Satz ist eine
   * davon falsch („die andere Bedeutung“), ohne Satz zählt sie als „stimmt auch“.
   */
  otherSenses?: string[];
  /** Index der gefragten Bedeutung in der Karte (0 = die Karte selbst, 1–2 = `mns`); fehlt bei Wörtern mit einer Bedeutung. */
  meaning?: number;
  /**
   * Einführung eines Worts mit mehreren Bedeutungen (Emrah 10.12.2026, „alle gleich lernen“): ALLE Bedeutungen in Rangfolge, je gleich groß –
   * Wortart, deutsche Bedeutung, englische Kurzdefinition, Beispielsatz (ohne Klammern) mit Fundstelle `mark` und Übersetzung, Muster, Wortpartner.
   */
  meanings?: IntroMeaning[];
  /** Lesekarte „Weitere Bedeutung“ (S1): Indizes der Bedeutungen, die sie zum ersten Mal zeigt (gemerkt in `msh` beim Weiter). */
  newSense?: number[];
};

/** Ein Block der Einführung (eine Bedeutung). */
export type IntroMeaning = { i: number; de: string; pos: Pos | null; def: string; ex: string; mark: readonly [number, number] | null; exDe: string; pat: string; col: unknown };

/** Satz mit Fundstelle aus einem Kartensatz (vom ersten bis zum letzten Lückenteil). */
function markedOf(cs: CardSentence): { ex: string; mark: readonly [number, number] | null } {
  let ex = '';
  let a = -1;
  let b = -1;
  for (const seg of cs.gap.segs) {
    if (seg.t === 'gap' && a < 0) a = ex.length;
    ex += seg.s;
    if (seg.t === 'gap') b = ex.length;
  }
  return { ex, mark: a >= 0 ? [a, b] : null };
}

/**
 * Block der Einführung für Bedeutung `m` mit einem GEPRÜFTEN Satz (learning-scientist 10.12.2026, S3): `s` = Satz der Karte (Hauptbedeutung) bzw.
 * der erste nutzbare sichere Satz der Bedeutung (`senseSentence`); ohne nutzbaren Satz ohne Satz. Übersetzung = die des Satzes.
 */
export function introMeaningOf(m: Meaning, s: CardSentence | null): IntroMeaning {
  const shown = s ? markedOf(s) : { ex: '', mark: null };
  return { i: m.i, de: m.de, pos: posOf(m.pos), def: m.def, ex: shown.ex, mark: shown.mark, exDe: s?.sent.de ?? '', pat: m.pat, col: m.col };
}

/**
 * Erster nutzbarer, sicherer Satz einer Bedeutung (wie die Abfragen: `usableSentences` auf ihrer Sicht, nur ihre sicheren Schlüssel; bei Bedeutung 0
 * bevorzugt der Ankersatz). Reihenfolge: markierter Satz, dann `wx`.
 */
function senseSentence(x: CardIn, m: Meaning): CardSentence | null {
  const view = viewOf(x.doc, m);
  const head = headOf(x.task.path, x.doc);
  const only = m.i === 0 ? safeSenseKeys(x.doc) : meaningKeys(m);
  const { ok } = usableSentences(sentencesOf(view, x.nowMs, x.sbGate), head, x.lex.k === 'pv');
  const safe = ok.filter((u) => (m.i === 0 && u.sent.key === 'a') || only.has(exampleKey(u.sent.en)));
  return safe.find((u) => u.sent.key === 'a') ?? safe[0] ?? null;
}

/** Blöcke aller Bedeutungen in Rangfolge; die Hauptbedeutung mit dem Satz der Karte (`s`), wenn es einen gibt. */
function introBlocks(x: CardIn, ranked: readonly Meaning[], s: CardSentence | null): IntroMeaning[] {
  return ranked.map((o, k) => introMeaningOf(o, (k === 0 ? s : null) ?? senseSentence(x, o)));
}

/** Formen ohne Lernkarte: Anwenden und eigener Satz haben eine eigene Karte (`use.ts`, S5c); die übrigen kommen mit späteren Schritten. */
const LATER: ReadonlySet<Form> = new Set(['transfer', 'own', 'say', 'diplomatic', 'find_trap', 'situation']);

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Stichwort eines Dokuments (`vocab/*` → `word`, `chunk/*` → `en`). */
export const headOf = (path: string, doc: Doc): string => str(path.startsWith('chunk/') ? doc.en : doc.word);

/** Grundform zum Tippen ohne Satz (*to rely on sth* → *rely on*). */
export const baseAnswer = (head: string): string => headShown(head) || head.trim();

/** Stichwort zum Zeigen und Vorlesen: Muster der Alltagsliste bleiben ganz (*do someone a favor*), sonst wie `baseAnswer`. */
export const wordShown = (head: string, doc: Doc): string => (doc.src === V5_SRC.alltag ? head : baseAnswer(head));

/**
 * Was zeigt die Karte zu dieser Aufgabe? `null` = diese Form hat noch keine Karte (die Runde geht weiter, ohne zu buchen).
 * `avoid` = zuletzt gezeigter Satz dieses Lexems (Wiederkehr nie im selben Satz).
 */
type CardIn = { task: Task; doc: Doc; lex: Lex; teach: Teach; nowMs: number; sbGate: unknown; avoid?: string | null };

/**
 * Mehrere Bedeutungen (Emrah 30.11.2026, eine Karte je Wort): je Abfrage EINE Bedeutung (`meaningFor`, nach Rang gewichtet); Satz, „Gesucht“ und
 * Bedeutung kommen aus ihr (`viewOf`). Im Satz ist die Bedeutung einer anderen falsch (`otherSenses`); ohne Satz zählt jede (`de` = alle).
 * Einführung, Probe, Wortfamilie und Kontrast bleiben bei der Karte selbst; die Einführung zeigt alle Bedeutungen gleich groß (`meanings`, Emrah
 * 10.12.2026). Nach dem Prüfen zeigt alles die GEFRAGTE Bedeutung (Wortkarte, Beispiele `senseDoc`); `otherSenses` nennt die übrigen klein. An ihrem Platz
 * (`senseSlot`) wird „Bedeutung lesen“ zur Auswahl „Welche Bedeutung ist hier gemeint?“ (nur sichere Sätze dieser Bedeutung).
 */
export function cardOf(x: CardIn): CardModel | null {
  const ms = x.task.path.startsWith('vocab/') ? meaningsOf(x.doc) : [];
  if (ms.length < 2) return cardOfDoc({ ...x, sense: null, only: null, safe: safeSenseKeys(x.doc) });
  const ranked = rankOf(x.doc, ms);
  // Einführung, Probe, Wortfamilie und Kontrast: die wichtigste Bedeutung (Rang 1 laut `mrk`, learning-scientist 30.11.2026 Nr. 6).
  // Auch „Kennst du es schon?“ (Wort noch nicht eingeführt): gewusst heißt dort „ganzes Wort gekonnt“, also nie nach einer Nebenbedeutung fragen.
  const fixed = x.task.intro || x.lex.intro === null || x.task.form === 'probe' || x.task.form === 'family' || x.task.form === 'contrast';
  const m = (fixed ? null : meaningFor(x.task.path, x.lex, x.doc, x.nowMs)) ?? ranked[0]!;
  const side = m.i !== ranked[0]!.i;
  const choice = !x.task.intro && x.task.step === 0 && x.task.form === 'meaning' && senseSlot(x.lex) ? senseChoice(ranked, m.i, hash32(`${x.task.path}|${dayKey(x.nowMs)}|sense`)) : null;
  // Nur sichere Sätze (learning-scientist Nr. 1, Blocker): bei Bedeutung 0 der Ankersatz und geprüfte Claude-Sätze; ungeprüfte Quellen (`xEx`,
  // Satzbank, sonstige `wx`) können das Wort in einer anderen Bedeutung zeigen – dann würde die richtige Antwort als „andere Bedeutung“ falsch.
  const only = m.i === 0 ? safeSenseKeys(x.doc) : meaningKeys(m);
  // Nebenbedeutung (Nr. 3): Lehrer-Angaben (Synonyme, Warum, falscher Freund) und `gr.var` gehören zur Hauptbedeutung; britische Formen gelten immer,
  // „passt auch“ nur, was an der Nebenbedeutung selbst steht (`mns[i].syn`).
  const teach: Teach = m.i === 0 ? x.teach : x.teach.uk ? { uk: x.teach.uk } : {};
  const lex = m.i !== 0 && (x.lex.gr?.var || m.syn.length) ? { ...x.lex, gr: { ...x.lex.gr, var: m.syn } } : x.lex;
  const card = cardOfDoc({ ...x, lex, teach, doc: m.i === 0 ? x.doc : { ...viewOf(x.doc, m), trap: null }, sense: choice, only, safe: only });
  if (!card) return null;
  const others = ranked.filter((o) => o.i !== m.i && o.de).map((o) => o.de);
  const all = ranked.map((o) => o.de).filter(Boolean);
  return {
    ...card,
    otherSenses: others,
    meaning: m.i,
    ...(side ? { side: true } : {}),
    ...(bareMeaning(card) ? { de: all.join('; ') } : {}),
    // Einführung (Emrah 10.12.2026, „alle gleich lernen“): alle Bedeutungen gleich groß, in Rangfolge – nicht mehr eine große und eine kleine Liste.
    ...(x.task.intro ? { meanings: introBlocks(x, ranked, card.sentence) } : {}),
  };
}

/**
 * Lesekarte „Weitere Bedeutung“ (learning-scientist 10.12.2026, S1): zeigt die Abfrage `q` eine Bedeutung, die Emrah noch nie gesehen hat
 * (`shownMeanings`, Bestandswörter, Pflege-Bedeutungen, später ergänzte), kommt vorher einmal ihr Block als reine Lesekarte (wie die Einführung,
 * ohne Buchung). Bei der Auswahl „Welche Bedeutung?“ alle ungezeigten der Auswahl. `null` = alles schon gezeigt.
 */
export function senseTeachOf(x: CardIn, q: CardModel): CardModel | null {
  if (q.meaning === undefined || !x.task.path.startsWith('vocab/')) return null;
  const seen = shownMeanings(x.doc);
  const ranked = rankOf(x.doc, meaningsOf(x.doc));
  const want = q.sense ? ranked.filter((m) => q.sense!.options.includes(m.de)) : ranked.filter((m) => m.i === q.meaning);
  const fresh = want.filter((m) => !seen.has(m.i));
  if (!fresh.length) return null;
  const intro = cardOf({ ...x, task: { ...x.task, form: 'intro', intro: true, step: 0 } });
  if (!intro) return null;
  return { ...intro, meanings: fresh.map((m) => introMeaningOf(m, senseSentence(x, m))), newSense: fresh.map((m) => m.i) };
}

function cardOfDoc(x: CardIn & { sense: SenseChoice | null; safe: ReadonlySet<string>; only: ReadonlySet<string> | null }): CardModel | null {
  const { task, doc, lex } = x;
  if (LATER.has(task.form)) return null;
  const teach: Teach = doc.src === V5_SRC.alltag ? { ...x.teach, pattern: true } : x.teach;
  const head = headOf(task.path, doc);
  if (!head) return null;
  const de = str(doc.de);
  const pos = posOf(doc.pos);
  const day = dayKey(x.nowMs);
  const { ok: usable0 } = usableSentences(sentencesOf(doc, x.nowMs, x.sbGate), head, lex.k === 'pv');
  // Polierrunde 2 Q1: ein von der Pflege neu gesetzter Hauptsatz gilt für die Satzwahl als lange nicht gezeigt (kommt bald, erbt kein altes Datum).
  const lexS: Lex = anchorRenewed(doc, lex.sn, dayKey) ? { ...lex, sn: [...lex.sn.filter(([k]) => k !== 'a'), ['a', ANCHOR_NEW_DAY]] } : lex;
  // Mehrere Bedeutungen: nur die sicheren Sätze der gewählten Bedeutung (ohne sicheren Satz läuft die Abfrage ohne Satz).
  const only = x.only;
  const usable = only ? usable0.filter((u) => u.sent.key === 'a' || only.has(exampleKey(u.sent.en))) : usable0;
  // Offener Kontrast bei einer fälligen Abfrage (die Kontrastkarte entfällt dann): das Band nennt die Falle trotzdem.
  const open = lex.ct ? { contrast: { w: lex.ct.w ?? null, ff: teach.ff ?? null, pair: teach.pair ?? null } } : {};
  const traps = trapsOf(doc);
  const base = { path: task.path, head, de, def: str(doc.def), pos, teach, moreSentences: usable.length > 1, col: doc.col, ...(traps.length ? { traps } : {}), ...open };
  const spec = FORM_SPEC[task.form];
  // Problemwort ab dem 3. Vergessen (Politur P2): ein Satz, den das Wort noch nie hatte, wenn es einen gibt.
  const unseen = isProblem(lex);
  const noSentence = (form: Form, mode: CardMode): CardModel => {
    // Alltagsliste: das Muster bleibt ganz stehen (*do someone a favor*), *do him a favor* zählt genauso (`evaluate`).
    const answer = teach.pattern ? head : baseAnswer(head);
    return { ...base, mode, form, sentence: null, answer, target: targetOf(lex, answer, pos, teach, null, head), cue: null, firstLetters: false };
  };
  if (task.form === 'probe') return noSentence('probe', 'probe');
  // Kontrastkarte: frischer Satz (nie der zuletzt gezeigte), „Gesucht: …“ immer (auch auf hohen Stufen) – die Falle ist der Grund der Karte.
  if (task.form === 'contrast') {
    const contrast = { w: lex.ct?.w ?? null, ff: teach.ff ?? null, pair: teach.pair ?? null };
    const s = chooseSentence(lexS, usable, day, { fresh: true, avoid: x.avoid ?? null, unseen });
    if (!s) return { ...noSentence('contrast', 'nosent'), cue: cueOf({ ...lex, lv: 1 }, de, teach), contrast };
    const target = targetOf(lex, s.gap.answer, pos, teach, s.gap, head);
    return { ...base, mode: 'gap', form: 'contrast', sentence: s, answer: s.gap.answer, target, cue: cueOf({ ...lex, lv: 1 }, de, teach, target), firstLetters: false, contrast };
  }
  if (task.intro) {
    const s = chooseSentence(lexS, usable, day, { anchorOnly: true });
    if (!s) return { ...noSentence('intro', 'intro'), cue: cueOf({ ...lex, lv: 1 }, de, teach) };
    const target = targetOf(lex, s.gap.answer, pos, teach, s.gap, head);
    return {
      ...base,
      mode: 'intro',
      form: 'intro',
      sentence: s,
      answer: s.gap.answer,
      target,
      cue: cueOf({ ...lex, lv: 1 }, de, teach, target),
      firstLetters: false,
    };
  }
  // Anki-Modus (S6b-3): Vorderseite das Wort, markiert im Satz (ohne nutzbaren Satz allein); Rückseite Bedeutung und Warum.
  if (task.form === 'flip') {
    const s = chooseSentence(lexS, usable, day, { avoid: x.avoid ?? null });
    const answer = s ? s.gap.answer : baseAnswer(head);
    return { ...base, mode: 'flip', form: 'flip', sentence: s, answer, target: targetOf(lex, answer, pos, teach, s ? s.gap : null, head), cue: null, firstLetters: false };
  }
  // Verstehen-Spur: „Bedeutung lesen“ (Wort markiert im Satz) oder – mit Ton – eine der Hör-Formen (Politur P2, E3). Formen ohne eigene
  // Karte (Diktat, Bausteine) fallen auf „Bedeutung lesen“ zurück und werden so gebucht.
  if (spec.track === 'u') {
    // Mehrere Bedeutungen (S4): an ihrem Platz (`senseSlot`, der Aufrufer prüft) ersetzt die Auswahl „Welche Bedeutung ist hier gemeint?“
    // die Verstehen-Abfrage – im Satz, das Wort markiert. Ohne nutzbaren Satz bleibt es bei der normalen Abfrage.
    // Nur sichere Sätze (learning-scientist 30.11.2026, Nr. 4): der Ankersatz der Karte und die geprüften Sätze dieser Bedeutung (word-senses@1,
    // Pflege-Auftrag) – keine ungeprüften Quellen, in denen das Wort vielleicht in der anderen Bedeutung steht.
    if (x.sense && de && task.step === 0) {
      const s = chooseSentence(lexS, usable.filter((u) => u.sent.key === 'a' || x.safe.has(exampleKey(u.sent.en))), day, { avoid: x.avoid ?? null, unseen });
      if (s) return { ...base, mode: 'meaning', form: 'meaning', sentence: s, answer: s.gap.answer, target: targetOf(lex, s.gap.answer, pos, teach, s.gap, head), cue: null, firstLetters: false, sense: { options: x.sense.options, right: x.sense.right, defs: x.sense.defs, cue: cueAt(doc, s.sent.en, head), pat: str(doc.pat) || null } };
    }
    // Hören → Bedeutung: nur das Wort als Klang, ohne Satz und ohne Text.
    if (task.form === 'tone_mean' && de) return noSentence('tone_mean', 'tone_mean');
    const s = chooseSentence(lexS, usable, day, { avoid: x.avoid ?? null, unseen });
    // Satz hören → Wort tippen: der ganze Satz als Klang, im Text ist das Wort die Lücke.
    if (task.form === 'listen' && s) return { ...base, mode: 'listen', form: 'listen', sentence: s, answer: s.gap.answer, target: targetOf(lex, s.gap.answer, pos, teach, s.gap, head), cue: null, firstLetters: false };
    // Zweite Textform (Prüfbefund 13.11.2026, auch ohne Ton): jede zweite „Bedeutung“ zeigt das Wort ohne Satz – gebucht als `meaning`.
    if (task.form === 'meaning' && de && meaningBare(lex)) return noSentence('meaning', 'meaning');
    if (s && de) return { ...base, mode: 'meaning', form: 'meaning', sentence: s, answer: s.gap.answer, target: targetOf(lex, s.gap.answer, pos, teach, s.gap, head), cue: null, firstLetters: false };
    return noSentence('nosent', 'nosent');
  }
  if (task.form === 'nosent' || spec.sent === 'n') return noSentence('nosent', 'nosent');
  // Wortfamilie (Emrah 25.11.2026): eigene Lücke im geprüften Satz der Form, Stammwort in Klammern. Ziel ist die Form selbst: keine Synonyme
  // des Stichworts als „Auch richtig“; jede andere Form der Familie (auch das Stichwort) gilt als „richtige Familie, falsche Wortart“.
  // Ohne nutzbare Form fällt die Karte auf die normale Lücke zurück (gebucht als `gap`).
  if (task.form === 'family') {
    const fc = familyCard(doc, head, lex);
    if (fc) {
      const g = fc.sent.gap;
      const family = [fc.stem, ...famOf(doc, head).map((f) => f.form)].filter((w) => w.toLowerCase() !== g.answer.toLowerCase());
      const target = { answer: g.answer, k: 'w' as const, pos: fc.fam.pos, family, ...(g.before ? { before: g.before } : {}), ...(g.after ? { after: g.after } : {}) };
      return { ...base, mode: 'gap', form: 'family', sentence: fc.sent, answer: g.answer, target, cue: null, firstLetters: false, fam: { stem: fc.stem, form: fc.fam.form, pos: fc.fam.pos, de: fc.fam.de ?? '' } };
    }
  }
  const s = chooseSentence(lexS, usable, day, { anchorOnly: task.step === 1, fresh: task.step === 3, avoid: x.avoid ?? null, unseen });
  if (!s) return noSentence('nosent', 'nosent');
  // Gebucht wird, was gezeigt wird (Politur P2, Prüfbericht S2): Eine Wendung mit ganzer Lücke ist ein freier Abruf (`gap`), keine Teil-Lücke.
  // `cloze_part` (höchstens „Schwer“) gilt erst wieder, wenn es eine Karte gibt, die wirklich nur einen Teil der Wendung offen lässt.
  const form: Form = task.form === 'gap_hint' ? 'gap_hint' : 'gap';
  const target = targetOf(lex, s.gap.answer, pos, teach, s.gap, head);
  return {
    ...base,
    mode: 'gap',
    form,
    sentence: s,
    answer: s.gap.answer,
    target,
    cue: task.cue ? cueOf(lex, de, teach, target) : null,
    firstLetters: form === 'gap_hint',
  };
}

// ---------------------------------------------------------------- Bedeutung (Deutsch) prüfen

const ARTICLE_DE = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|sich|etw\.?|etwas|jdn\.?|jdm\.?|jemanden|jemandem|zu)\s+/;

/** Deutsch vergleichbar machen: klein, ß → ss, Umlaut-Umschrift, ohne Satzzeichen, ohne Artikel/Platzhalter am Anfang. */
export function canonDe(s: string): string {
  let t = s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ae/g, 'ä')
    .replace(/oe/g, 'ö')
    .replace(/ue/g, 'ü')
    .replace(/[^a-zäöü0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (let i = 0; i < 3 && ARTICLE_DE.test(t); i++) t = t.replace(ARTICLE_DE, '');
  return t;
}

/** Feste Wendungen mit „oder“: ein Stück, nie zwei Bedeutungen („früher oder später“ ist nicht „früher“). */
const ODER_FEST = /\b(?:früher oder später|mehr oder weniger|über kurz oder lang|so oder so|gut oder schlecht|ja oder nein)\b/gi;
const splitDe = (de: string, at: RegExp): string[] => de.replace(ODER_FEST, (x) => x.replace(/ oder /i, ' \uE000 ')).split(at).map((x) => x.replace(/\uE000/g, 'oder'));

/** Bedeutungen aus `de` („Angebot (Preis); Kostenvoranschlag / Offerte“): getrennt an , ; / „oder“, ohne Klammern. */
export function meaningVariants(de: string): string[] {
  const out = splitDe(de.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' '), /[,;/]|\boder\b/)
    .map(canonDe)
    .filter((v) => v.length > 0);
  return [...new Set(out)];
}

/** Trennt Bedeutungen: ; / · „oder“ und Kommas – nur nicht das Komma vor einem Nebensatz („Ich neige zu der Ansicht, dass“). */
const PARTS_DE = /[;/·|]|\boder\b|,(?!\s*(?:dass|weil|ob|als ob|wenn|um|was|warum|worauf|ist)\b)/i;

/** Eine deutsche Bedeutung: `text` wie auf der Karte, `key` vergleichbar. Anders als bei `canonDe` bleibt „sich“ stehen („durchsetzen“ ≠ „sich durchsetzen“). */
export type PartDe = { text: string; key: string };

/** Deutsche Bedeutungen einer Karte (getrennt an , ; / · „oder“, ohne Klammern); „…, dass“ bleibt ein Stück. */
export function partsDe(de: string): PartDe[] {
  const out = new Map<string, PartDe>();
  for (const raw of splitDe(de.replace(/\([^)]*\)|\[[^\]]*\]/g, ' '), PARTS_DE)) {
    const text = raw.replace(/\s+/g, ' ').trim();
    const key = canonDe(text);
    if (!key) continue;
    const refl = /(?:^|\s)sich\s/i.test(text) && !/(?:^| )sich(?: |$)/.test(key);
    const k = refl ? `sich ${key}` : key;
    if (!out.has(k)) out.set(k, { text, key: k });
  }
  return [...out.values()];
}

const upper = (p: PartDe): boolean => /^[A-ZÄÖÜ]/.test(p.text.split(' ').at(-1)!);
/** Einzelnes Wort: klein geschrieben ohne Wortart (also kein Nomen) gegen ein großgeschriebenes Nomen? */
const nounClash = (low: PartDe, lowPos: string | null, up: PartDe, upPos: string | null): boolean => !lowPos && !upper(low) && upper(up) && !!upPos?.toLowerCase().startsWith('n');
/**
 * Dieselbe deutsche Bedeutung? `aPos`/`bPos` = Wortart, `null` = unbekannt. Kennt nur eine Seite ihre Wortart, trennt die Großschreibung Nomen und
 * Verb: „bedenken“ (*bear in mind*) ist nicht „Bedenken“ (*reservation*). Groß ohne Wortart beweist nichts: auf Karten beginnt die Bedeutung oft
 * groß („Verschieben / Aufschieben“ für *postpone*).
 */
export const samePartDe = (a: PartDe, b: PartDe, aPos: string | null, bPos: string | null): boolean =>
  a.key === b.key && (a.key.includes(' ') || (!nounClash(a, aPos, b, bPos) && !nounClash(b, bPos, a, aPos)));

/** Paare, die trotz gleicher deutscher Bedeutung nie als „heißt auch“ gelten (*null and void*: beide Teile stehen im selben Ausdruck). */
const NEVER_TWINS: readonly (readonly [string, string])[] = [['null', 'void']];
export const neverTwins = (a: string, b: string): boolean => NEVER_TWINS.some(([x, y]) => (a === x && b === y) || (a === y && b === x));

/**
 * Bedeutung prüfen (Form `meaning`): genau eine Bedeutung aus `de` → richtig; ein Teil davon, der den Kern trägt (≥ 60 % der Länge, ganze
 * Wörter) → richtig; kleiner Tippfehler (1, ab 7 Zeichen 2) → Tippfehler; sonst falsch. Strenger Vergleich mit Ausweg „War das auch richtig?“.
 */
export function checkMeaning(given: string, de: string, noun = false): Check {
  const g = canonDe(given);
  if (!g) return { outcome: 'dunno' };
  const vs = meaningVariants(de);
  // Ganz genau so wie vorgegeben ist immer richtig: mit dem Zusatz in Klammern (*passen von der Größe*) oder mit „oder“ (*früher oder später*).
  const full = [de.replace(/\([^)]*\)/g, ' '), ...de.split(/[,;/](?![^(]*\))/)].map(canonDe);
  if (vs.includes(g) || full.includes(g)) return { outcome: 'ok' };
  // Einzahl oder Mehrzahl der deutschen Bedeutung ist gleich gut (Offensive O1: „Frist“ für „Fristen“).
  const alt = noun ? vs.find((v) => sameNumberDe(g, v)) : undefined;
  if (alt) return { outcome: 'ok', hit: alt };
  for (const v of vs) {
    const words = ` ${v} `;
    if (g.length >= 4 && words.includes(` ${g} `) && g.length >= 0.6 * v.length) return { outcome: 'ok', hit: v };
    const lim = v.length >= 7 ? 2 : v.length >= 4 ? 1 : 0;
    if (lim > 0) {
      const d = damerau(g, v);
      if (d <= lim) return { outcome: 'typo', dist: d, hit: v };
    }
  }
  return { outcome: 'wrong' };
}

/** Wortart der Karte → Anfang der Wortart im Wörterbuch („noun“, „verb“, „adj“, „adv“). */
const POS_DICT: Readonly<Record<string, string>> = { noun: 'n', verb: 'v', adj: 'adj', adv: 'adv' };

/** Antwort werten. `dunno` = „Weiß ich nicht“. */
export function evaluate(m: CardModel, given: string, dict: CheckDict, dunno = false): Check {
  if (dunno) return { outcome: 'dunno' };
  if (asksMeaning(m.mode)) {
    // Erst die gelernte Bedeutung; dann die Wörterbuch-Bedeutungen derselben Wortart (Emrah 05.11.2026: „grant“ → „gewähren“ war richtig).
    const own = checkMeaning(given, m.de, m.pos === 'noun');
    // Mehrere Bedeutungen (learning-scientist 30.11.2026, Blocker 1): die Bedeutung eines Geschwisters ist IM SATZ falsch – genau das soll die
    // Karte unterscheiden („The main appeal of the dashboard …“ → „Berufung“ ist die andere Bedeutung). Ohne Satz ist sie fair „stimmt auch“.
    if (own.outcome === 'wrong' && m.otherSenses?.length) {
      for (const o of m.otherSenses) {
        const hit = checkMeaning(given, o, m.pos === 'noun');
        if (hit.outcome !== 'ok' && hit.outcome !== 'typo') continue;
        return m.mode === 'meaning' && m.sentence ? { outcome: 'wrong', note: 'sense', hit: o } : { outcome: 'ok', note: 'dict', hit: o };
      }
    }
    if (own.outcome !== 'wrong' || !dict.senses) return own;
    // Im Satz mit mehreren Bedeutungen kein Wörterbuch-Ausweg (Nr. 2): das Wörterbuch kennt auch die anderen Bedeutungen.
    if (m.sentence && m.otherSenses?.length) return own;
    const pos = m.pos ? POS_DICT[m.pos] : null;
    const extra = dict.senses(baseAnswer(m.head)).filter((s) => !pos || s.pos.toLowerCase().startsWith(pos)).map((s) => s.de);
    if (!extra.length) return own;
    const alt = checkMeaning(given, extra.join('; '), m.pos === 'noun');
    // learning-scientist W7 SOLL 3: richtig, aber eine andere Bedeutung als die gelernte – das Warum sagt es („stimmt auch, gelernt: …“).
    return alt.outcome === 'ok' ? { ...alt, note: 'dict' } : own;
  }
  if (m.teach.pattern && !m.sentence) {
    const hit = m.target.syn?.find((s) => normalize(dict.toUS(toPattern(given, s, { us: dict.toUS }))) === normalize(s));
    if (hit) return { outcome: 'syn', hit };
  }
  const c = checkAnswer(m.teach.pattern && !m.sentence ? toPattern(given, m.answer, { loose: true, us: dict.toUS }) : given, m.target, dict);
  // Genau die geprüfte Verwechslung getippt (*remember* statt *remind*): immer der Kontrast, auch wenn ein Wörterbuch sie gelten ließe. Buchung und
  // Kontrastkarte wie bei jedem Verwechslungspaar.
  const trap = c.outcome === 'ok' || c.outcome === 'syn' ? null : trapHit(m, given, dict);
  if (trap) return { outcome: 'other', note: 'pair', hit: given.trim(), de: trap.de };
  // Verwechslungspaare, falsche Freunde und andere Partikel (note gesetzt) bleiben Fehler: das sind gewollte Fallen.
  if (m.mode !== 'nosent' || (c.outcome !== 'other' && c.outcome !== 'wrong') || c.note || !dict.senses) return c;
  // Emrah 07.11.2026 („robuster“ → „more robust“: „Ist doch eigentlich auch richtig?!“): ohne Satz ist es eine Übersetzung. Ein anderes
  // englisches Wort, dessen Wörterbuch-Bedeutung (gleiche Wortart) die deutsche Vorgabe trifft, passt auch (`syn`, Warum: „passt hier auch“).
  const hit = sameMeaningWord(given, m.de, m.pos, dict.senses, baseAnswer(m.head));
  return hit ? { outcome: 'syn', hit: hit.word, note: 'dict', de: hit.de } : c;
}

/** Verwechslung eines Worts: das andere englische Wort und die fertige kurze Erklärung (Deutsch): „lend = verleihen. Sich etwas leihen = borrow.“ */
export type Trap = { w: string; de: string };
/** `doc.trap`, tolerant gelesen (höchstens 3). */
export function trapsOf(doc: Doc): Trap[] {
  const raw = Array.isArray(doc.trap) ? doc.trap : [];
  return raw.flatMap((x: unknown) => (x && typeof x === 'object' && str((x as Doc).w) && str((x as Doc).de) ? [{ w: str((x as Doc).w), de: str((x as Doc).de) }] : [])).slice(0, 3);
}
/** Ist die Eingabe eine dieser Verwechslungen (auch gebeugt: *remembered*, *made a break*)? */
function trapHit(m: CardModel, given: string, dict: CheckDict): Trap | null {
  if (!m.traps?.length) return null;
  const bare = (s: string): string => dict.toUS(normalize(s)).replace(/^to /, '');
  const g = bare(given);
  const use = m.sentence ? gapUse(m.head, m.sentence.gap, m.pos) : null;
  return m.traps.find((x) => g === bare(x.w) || inflections(bare(x.w)).has(g) || (use && formsOf(x.w, use).some((f) => g === bare(f)))) ?? null;
}

/** Deutscher Wortstamm ohne Beugungs- und Steigerungsendung (*robuster* → *robust*, *stabile* → *stabil*), nur bei genug Rest. */
function deStem(w: string): string {
  for (const end of ['eren', 'erer', 'ere', 'er', 'en', 'es', 'em', 'e']) if (w.endsWith(end) && w.length - end.length >= 4) return w.slice(0, -end.length);
  return w;
}

/**
 * Englische Eingabe (ohne *more/most*, Artikel, *to*) mit Wörterbuch-Bedeutung, deren Stamm dem einer Vorgabe-Bedeutung gleicht; `de` = diese
 * Bedeutung, wie sie auf der Karte steht. Ohne bekannte Wortart trennt die Großschreibung Nomen und Verb (`samePartDe`).
 */
export function sameMeaningWord(given: string, de: string, pos: string | null | undefined, senses: NonNullable<CheckDict['senses']>, target = ''): { word: string; de: string } | null {
  const g = given.trim().toLowerCase().replace(/\s+/g, ' ');
  const comparative = /^(more|most) /.test(g);
  const head = g.replace(/^(more|most|the|a|an|to) /, '');
  if (!head || head.split(' ').length > 3 || neverTwins(head, target.toLowerCase())) return null;
  const stem = (p: PartDe): PartDe => ({ text: p.text, key: deStem(p.key) });
  const want = partsDe(de);
  if (!want.length) return null;
  const wantPos = (pos ? POS_DICT[pos] : comparative ? 'adj' : null) ?? null;
  const cands = [head, ...(head.endsWith('ier') ? [`${head.slice(0, -3)}y`] : []), ...(head.endsWith('er') ? [head.slice(0, -2), head.slice(0, -1)] : [])];
  for (const w of cands)
    for (const s of senses(w)) {
      if (wantPos && !s.pos.toLowerCase().startsWith(wantPos)) continue;
      const have = partsDe(s.de);
      const hit = want.find((p) => have.some((h) => samePartDe(p, h, wantPos, s.pos) || samePartDe(stem(p), stem(h), wantPos, s.pos)));
      if (hit) return { word: given.trim(), de: hit.text };
    }
  return null;
}

// ---------------------------------------------------------------- Buchung und Band

/** Was beim Prüfen eingefroren wird (v3-bau §6 Nr. 3): Zeit, Dauer, Zeit bis zum ersten Zeichen, Hilfe. */
export type Frozen = { t: number; ms: number; fk: number; hint: number };

/** Antwort für den Planer. `override`: „Das wusste ich eigentlich“; `later`: „Später prüfen lassen“; `alsoRight`: Claude sagt „passt auch“. */
export function answerOf(m: CardModel, c: Check, f: Frozen, o: { override?: boolean; later?: boolean; alsoRight?: boolean; step?: boolean; unfair?: boolean; self?: Grade } = {}): Answer {
  const outcome: Outcome = o.alsoRight ? 'syn' : c.outcome;
  // M43 „Aufgabe war unfair“: Ausgang `unfair` plus Kennzeichen für die Inhaltsprüfung im Verlauf. Aufdecken: Selbsturteil mit FLAG.anki.
  const anki = m.form === 'flip' && o.self !== undefined && c.outcome !== 'unfair';
  const flags = (o.override ? FLAG.override : 0) | (o.later ? FLAG.later : 0) | (o.step ? FLAG.step : 0) | (c.outcome === 'unfair' || o.unfair ? FLAG.unfair : 0) | (anki ? FLAG.anki : 0);
  return {
    ...(anki ? { self: o.self } : {}),
    t: f.t,
    form: m.form,
    outcome,
    hint: m.firstLetters ? Math.max(1, f.hint) : f.hint,
    ms: f.ms,
    fk: f.fk,
    // Wortfamilie: der Satz gehört der Form, nicht dem Stichwort – er zählt weder in „zuletzt gezeigte Sätze“ (`lex.sn`) noch für das
    // Signal „satzgebunden“ (Ankersatz gegen neue Sätze, M57).
    sentence: m.form === 'family' ? null : (m.sentence?.sent.key ?? null),
    anchor: m.sentence && m.form !== 'family' ? m.sentence.sent.key === 'a' : null,
    hit: c.hit ?? null,
    ...(m.meaning !== undefined ? { mi: m.meaning } : {}),
    ...(m.side ? { side: true } : {}),
    ...(flags ? { flags } : {}),
  };
}

/** Planer-Zusammenhang für eine Antwort (dieselben Zahlen wie beim Schreiben in data/store.ts). */
export function planCtxOf(cat: Catalog, med: FormStats, path: string, t: number, cfg: VocabCfg, planned: boolean): PlanCtx {
  const day = dayKey(t);
  const load = loadByDay(cat, med, path);
  return { cfg, path, planned, load: (i) => load.get(addDays(day, i)) ?? 0, siblings: cat.siblingOffsets(path, day), ff: leechTreatment(cat.get(path)?.trap) === 'contrast' };
}

/** Rein gerechnetes Ergebnis (für das Band; gebucht wird dasselbe beim Weiter auf dem frischen Dokument). */
export function resultOf(lex: Lex, a: Answer, ctx: PlanCtx, probe = false): AnswerResult {
  return probe ? probeResult(lex, a, ctx) : applyAnswer(lex, a, ctx);
}

export function previewOf(x: {
  m: CardModel;
  check: Check;
  given: string;
  lang: 'de' | 'en';
  before: Lex;
  result: AnswerResult;
  planned: boolean;
  t: number;
  meaningOf?: (w: string) => string | null;
  soon?: boolean;
}): Band | null {
  const m = x.m;
  // Bedeutung (gelesen oder gehört): Lösung ist die deutsche Bedeutung; Warum nennt Wort = Bedeutung.
  const meaning = asksMeaning(m.mode);
  const answer = meaning ? m.de : m.answer;
  // Wortfamilie: Bedeutung und Wortart der gesuchten Form, nicht des Stichworts („implementation (n) – Umsetzung“).
  const fam = m.fam;
  const band = bandOf({
    check: x.check,
    given: x.given,
    answer,
    de: fam ? fam.de : meaning ? m.answer : m.de,
    pos: fam ? fam.pos : m.pos,
    ...(fam ? { family: { stem: fam.stem, form: fam.form } } : {}),
    teach: m.teach,
    lang: x.lang,
    before: x.before,
    result: x.result,
    planned: x.planned,
    t: x.t,
    moreSentences: m.moreSentences,
    col: m.col,
    ...(x.meaningOf && !meaning ? { meaningOf: x.meaningOf } : {}),
    ...(meaning ? { meaning: true } : {}),
    ...(m.sense ? { sense: senseWhyOf(m.sense, x.given) } : {}),
    ...(x.soon === false ? { soon: false } : {}),
  });
  // Hören → Bedeutung und Probe: dieselben Warum-Sätze, aber ohne „hier“ (es gab keinen Satz) – eigene Texte `vmWhyBare…`.
  if (band && bareMeaning(m) && band.why.kind === 'rule' && band.why.key.startsWith('vmWhyMean')) return { ...band, why: { ...band.why, key: band.why.key.replace(/^vmWhyMean/, 'vmWhyBare') } };
  return band;
}

/** Warum-Werte der Bedeutungs-Auswahl: Kurzdefinition der richtigen Bedeutung, die anderen Bedeutungen, das Hinweiswort und – bei falsch – die gewählte. */
function senseWhyOf(sc: NonNullable<CardModel['sense']>, given: string): { def: string; other: string | null; otherDef: string | null; others: string; n: number; cue: string | null; pat: string | null } {
  const i = sc.options.indexOf(given);
  const wrong = i >= 0 && i !== sc.right;
  const rest = sc.options.filter((_, k) => k !== sc.right);
  return { def: sc.defs[sc.right] ?? '', other: wrong ? (sc.options[i] ?? null) : null, otherDef: wrong ? (sc.defs[i] ?? null) : null, others: rest.join(' / '), n: rest.length, cue: sc.cue, pat: sc.pat };
}

/**
 * Sicht des Dokuments auf die GEFRAGTE Bedeutung einer Karte (Emrah 10.12.2026, „stroke“: im streicheln-Satz gefragt, danach zeigte die
 * Rückmeldung Schlaganfall-Sätze) – für alles nach dem Prüfen, das Sätze aus dem Dokument liest (weitere Beispiele). `only` = sichere
 * Satzschlüssel dieser Bedeutung wie in `cardOf` (dazu gilt der Ankersatz `a` nur bei Bedeutung 0); `null` = Wort mit einer Bedeutung.
 */
export function senseDoc(doc: Doc, card: Pick<CardModel, 'meaning'>): { doc: Doc; only: ReadonlySet<string> | null } {
  if (card.meaning === undefined) return { doc, only: null };
  const m = meaningsOf(doc).find((x) => x.i === card.meaning);
  if (!m) return { doc, only: null };
  return m.i === 0 ? { doc, only: safeSenseKeys(doc) } : { doc: viewOf(doc, m), only: meaningKeys(m) };
}

/** Sätze, die bei mehreren Bedeutungen sicher zur Karte (Bedeutung 0) gehören: geprüfte Sätze in `wx` (word-senses@, Pflege `care:`, word-know@). */
function safeSenseKeys(doc: Doc): Set<string> {
  const out = new Set<string>();
  if (Array.isArray(doc.wx))
    for (const x of doc.wx) {
      if (!x || typeof x !== 'object') continue;
      const r = x as Doc;
      const pv = typeof r.pv === 'string' ? r.pv : '';
      if (r.bad !== 1 && typeof r.en === 'string' && (pv.startsWith('word-senses@') || pv.startsWith('alltag@') || pv.startsWith('care:') || pv.startsWith('word-know@'))) out.add(exampleKey(r.en));
    }
  return out;
}

/** Hinweiswort eines Satzes (`scue` am Dokument, von word-senses@1): nur ein Wort, das im Satz steht und nicht das Stichwort selbst ist. */
export function cueAt(doc: Doc, en: string, head: string): string | null {
  const m = doc.scue && typeof doc.scue === 'object' && !Array.isArray(doc.scue) ? (doc.scue as Doc) : null;
  const c = m ? m[exDeKey(en)] : null;
  if (typeof c !== 'string' || !c.trim() || c.length > 40) return null;
  const w = c.trim().toLowerCase();
  if (w === head.toLowerCase().replace(/^to /, '')) return null;
  return ` ${exampleKey(en)} `.includes(` ${exampleKey(w)} `) ? c.trim() : null;
}

/**
 * Was die Karte von selbst vorliest bzw. als Ton stellt (Politur P2, E3): Einführung = Wort, dann der Satz · Hören → Bedeutung = das Wort ·
 * Satz hören = der ganze Satz. `null` = die Karte hat keinen eigenen Ton. Derselbe Text geht ans Vorab-Rechnen (`prefetchSpeech`), damit der
 * Ton beim Erscheinen der Karte sofort spielt.
 */
export function audioOf(m: CardModel): string | null {
  const sentence = m.sentence ? m.sentence.gap.segs.map((g) => g.s).join('') : '';
  if (m.mode === 'tone_mean') return m.answer || null;
  if (m.mode === 'listen') return sentence || null;
  if (m.mode === 'intro') {
    const word = m.teach.pattern ? m.head : baseAnswer(m.head);
    return sentence ? `${word}. ${sentence}` : word || null;
  }
  return null;
}

/** Tipp-Zeile (`vmTip`/`vmTipOne`). */
export const tipFor = (m: CardModel) => tipOf(m.answer);

// ---------------------------------------------------------------- Entwurf (Browser), damit nichts verloren geht

/**
 * Offene Buchung, im Browser gemerkt, bis sie geschrieben ist. `kind`: Antwort, Einführung, Probe oder Verwendung (Anwenden / eigener Satz,
 * mit Claudes Urteil `u`; je Zielwort ein Entwurf).
 */
export type Draft = { v: 1; kind: 'answer' | 'intro' | 'probe' | 'use'; path: string; planned: boolean; a: Answer; u?: UseInput };

const isUseInput = (v: unknown): v is UseInput => {
  if (!v || typeof v !== 'object') return false;
  const u = v as Record<string, unknown>;
  return typeof u.t === 'number' && (u.form === 'transfer' || u.form === 'own') && typeof u.v === 'string' && typeof u.lvAt === 'number' && typeof u.evidenceOnly === 'boolean';
};

export function isDraft(v: unknown): v is Draft {
  if (!v || typeof v !== 'object') return false;
  const d = v as Record<string, unknown>;
  const a = d.a as Record<string, unknown> | undefined;
  const kindOk = d.kind === 'answer' || d.kind === 'intro' || d.kind === 'probe' || (d.kind === 'use' && isUseInput(d.u));
  // Aufdecken bucht nur mit gültigem Selbsturteil 1–4 (sonst gäbe gradeOf eine beliebige Note weiter).
  const selfOk = !a || a.form !== 'flip' || (typeof a.self === 'number' && [1, 2, 3, 4].includes(a.self));
  return (
    d.v === 1 &&
    kindOk &&
    selfOk &&
    typeof d.path === 'string' &&
    /^(vocab|chunk)\//.test(d.path) &&
    typeof d.planned === 'boolean' &&
    !!a &&
    typeof a.t === 'number' &&
    typeof a.form === 'string' &&
    typeof a.outcome === 'string'
  );
}

/** Muss der Entwurf noch gebucht werden? Antwort/Probe: das Lexem kennt diese Zeit noch nicht (`sync < t`); Einführung: noch nicht eingeführt. */
export function draftOpen(d: Draft, lex: Lex | null): boolean {
  if (!lex) return false;
  if (d.kind === 'intro') return lex.intro === null;
  return lex.sync < d.a.t;
}
