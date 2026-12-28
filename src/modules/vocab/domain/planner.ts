import { addDays, dayKey, dayStartOf, daysBetween } from '../shared';
import { pickDay } from './balance';
import { capDays, EV_F_MAX } from './cap';
import { corridor } from './fuzz';
import { easyAllowed, FORM_SPEC, gradeOf, isFreeGood, isVoid, speedOf } from './grade';
import { formLevel, fqOf, updateFq } from './forms';
import { isProblem } from './leech';
import { canAscend, descend, knewAtOnce, KNOWN_LV, PROVEN_LV } from './ladder';
import { book, newTrack, retr } from './tracks';
import type { Form, FormStats, Grade, Lex, LexKind, Outcome, Track, TrackKey, VocabCfg } from './types';

// Wörter-Modul V1: der Planer je Antwort (plan.md §4.2–4.3, Methoden M1, M7, M8, M9, M10, M11, M15, M77).
//  1. Note aus dem Ergebnis (grade.ts).
//  2. Höchstens EINE FSRS-Buchung je Spur und Lerntag (`lex.day`; Anki-Runde nur `dayU`). Weitere Antworten am selben Tag ändern nur
//     Stufe, Verlauf und den Termin, und den höchstens auf morgen.
//  3. FSRS der Spur, Kopplung nur nach oben: Good/Easy auf Benutzen bucht dieselbe Note auf Verstehen, Hard bucht Hard, Again auf
//     Benutzen bucht auf Verstehen nichts (Ausnahme „anderes Wort“). Eine Antwort auf Verstehen zählt nie für Benutzen.
//  4. Abstands-Deckel (cap.ts), 5. Fuzz-Korridor (fuzz.ts), 6. Lastausgleich in Minuten mit Geschwistern (balance.ts),
//  7. Tagesmarke, Belege, Stufe. Der Verlaufseintrag (vlog.ts) und die Spiegelung (mirror.ts) baut der Aufrufer aus dem Ergebnis.
// Rein: keine Uhr, kein Zufall ohne Startwert, kein Schreiben.

export const SN_MAX = 12;
/** Formfehler, nach denen die Form in der Runde noch einmal frei abgerufen wird. */
export const FORM_ERRORS: ReadonlySet<Outcome> = new Set(['spell', 'infl', 'hyph', 'prep', 'plural', 'order', 'colloc']);
export const RETRY_GAP = 4; // Wiederkehr nach Fehler: nach 3–5 Karten (M53), fest 4 (M73: kein Würfeln)
export const RETRY_MAX = 4; // höchstens 4 Versuche je Lexem und Tag
export const STEP_A_GAP = 3; // Schritt A nach ≥ 3 anderen Karten
export const STEP_B_GAP = 8; // Schritt B nach ≥ 8 Karten …
export const STEP_B_MS = 3 * 60_000; // … und ≥ 3 Minuten

/** Flags im Verlauf (Bitmaske, plan.md §3.4). */
/** `sense` (Mehrere Bedeutungen, S4): Verstehen-Abfrage als Auswahl „Welche Bedeutung ist hier gemeint?“ (gebucht als `meaning`, höchstens Gut). */
export const FLAG = { step: 1, override: 2, unfair: 4, anki: 8, ext: 16, noAi: 32, mig: 64, later: 128, sense: 256 } as const;
/** V3: Wiederkehr nach „Das wusste ich eigentlich“ (20) bzw. „Später prüfen lassen“ (21): neuer Satz, höchstens Hard, kein Beleg, kein Aufstieg. */
export const STEP_OVERRIDE = 20;
export const STEP_LATER = 21;
/** Gedeckelte Note der Wiederkehr nach Einspruch (learning-scientist V3 Befund 1/2). */
export const VOID_RETRY_MAX: Grade = 2;

export type Answer = {
  t: number;
  form: Form;
  outcome: Outcome;
  hint: number;
  ms: number;
  fk: number;
  /** Schlüssel des gezeigten Satzes oder `null` (ohne Satz). */
  sentence: string | null;
  speed?: 'slow' | 'fast' | null;
  /** Anki-Selbsturteil (nur `flip`). */
  self?: Grade;
  /** Zweiter Versuch nach Hinweis (M45): Fehler kostet keine Stufe. */
  second?: boolean;
  /** V2, M45: Ausgang des ersten Versuchs (setzt `second`). */
  first?: Outcome;
  /** V2, M57: war der gezeigte Satz der Ankersatz? (`null`/fehlt = ohne Satz oder unbekannt) */
  anchor?: boolean | null;
  /** V2, M41: getroffenes Ausweichwort (für „zweites gleiches → Hard“). */
  hit?: string | null;
  flags?: number;
  /** Mehrere Bedeutungen: Index der gefragten Bedeutung (0 = Karte, 1–2 = `mns`). */
  mi?: number;
  /** … und sie ist nicht die wichtigste (Rang 1): ein Fehler bucht „Schwer“ statt „Nochmal“, ohne Abstieg und Fehlerzähler (learning-scientist Nr. 5). */
  side?: boolean;
};

/** V2: Zeitbasis je Form (Median der Zeit bis zum ersten Zeichen und Zahl der Antworten, `vmod/stats`). */
export type FkStats = { med: FormStats; n: Partial<Record<Form, number>> };



/** Junge Wörter (Stufe ≤ 4) gelten als jung, solange `retY` gesetzt ist (Großpaket A S6). */
export const YOUNG_MAX_LV = 4;

/** Ziel-Behaltensrate der Buchung: `retY` für junge Wörter (Stufe vor der Antwort), sonst `ret`. */
export function retOf(lex: Lex, cfg: VocabCfg): number {
  return cfg.retY && lex.lv <= YOUNG_MAX_LV ? cfg.retY : cfg.ret;
}

export type PlanCtx = {
  cfg: VocabCfg;
  /** Lexem-Pfad (Startwert für Fuzz und Lastausgleich). */
  path: string;
  /** Darf diese Antwort den Plan verändern? (Sitzung/Tagesmarke, N2; Belege aus anderen Bereichen nach §2.2.) */
  planned: boolean;
  /** Erwartete Minuten je Tag ab heute (1 = morgen), OHNE dieses Lexem. */
  load: (offset: number) => number;
  /** Tages-Offsets, an denen Geschwister (Partner, Kernwort/Kollokation) fällig sind. */
  siblings: ReadonlySet<number>;
  rest?: (offset: number) => boolean;
  /** V2: Zeitbasis je Form (M39). Fehlt sie, gibt es kein Zeit-Urteil. */
  fk?: FkStats;
  /** V3: falscher Freund laut Lehrer-Charge (`trap = 'ff'`): beim Leech Kontrastkarte statt Werkstatt (M14). */
  ff?: boolean;
};

/**
 * Ereignisse für die Oberfläche (V3): `leech` neue Darstellung (M14; Politur P2: bei jedem Vergessen ab dem 3.) · `partner` Kollokationsfehler am Einzelwort, Partner-Lexem markieren (M56) ·
 * `unfair` an die Inhaltsprüfung (M43) · `bound` Signal satzgebunden (M57) · `grammar` Beugungsfehler mit Grammatik-Hinweis (M40c).
 */
export type AnswerEvent = 'leech' | 'partner' | 'unfair' | 'bound' | 'grammar';
export type AnswerResult = { lex: Lex; grade: Grade | null; booked: TrackKey[]; note: number; track: 0 | 1 | 2; events: AnswerEvent[]; speed: 'slow' | 'fast' | null };

export function emptyLex(k: LexKind, pri: Lex['pri'], nowMs: number): Lex {
  return { v: 1, k, of: null, core: null, sense: null, lv: 1, u: newTrack(nowMs), b: null, day: null, dayU: null, step: null, ev: { f: [], o: 0, s: 0 }, sn: [], gr: null, reg: null, pri, lc: 0, pair: null, mv: 0, sync: 0, mig: null, intro: null };
}

const clone = (l: Lex): Lex => ({ ...l, u: { ...l.u }, b: l.b ? { ...l.b } : null, ev: { f: [...l.ev.f], o: l.ev.o, s: l.ev.s }, sn: l.sn.map((x) => [x[0], x[1]] as [string, string]), step: l.step ? { ...l.step } : null });

/** Termin (ms) für eine gebuchte Spur: Deckel → Korridor → Lastausgleich. `extraSib` = Tage, die zusätzlich gemieden werden (andere Spur). */
export function placeDue(lex: Lex, track: Track, ivl: number, which: TrackKey, ctx: PlanCtx, nowMs: number, extraSib?: number): number {
  const cap = capDays(lex);
  const [lo, hi] = corridor(ivl, cap);
  const sib = extraSib === undefined ? ctx.siblings : new Set([...ctx.siblings, extraSib]);
  const off = pickDay({ lo, hi, load: ctx.load, siblings: sib, rest: ctx.rest, seed: `${ctx.path}|${which}|${track.reps}`, capped: cap !== null && ivl >= cap });
  return dayStartOf(addDays(dayKey(nowMs), off));
}

/** Einführung (Karte „neu“): Stufe 1, Einführungstag, Lernschritt A nach ≥ 3 anderen Karten. Keine FSRS-Buchung. */
export function introduce(lex: Lex, nowMs: number): Lex {
  const l = clone(lex);
  l.lv = Math.max(1, l.lv);
  l.intro ??= dayKey(nowMs);
  l.step = { n: 1, at: nowMs, gap: STEP_A_GAP };
  return l;
}

/**
 * Darf die Antwort per Einspruch („Das wusste ich eigentlich“, „Später prüfen lassen“) ohne Note bleiben? Nur bei der ersten Antwort des Lexems am
 * Lerntag: eingeführt, heute noch keine Buchung und kein Lernschritt (damit höchstens einmal je Lexem und Tag, nie im Lernschritt).
 */
export function mayVoid(lex: Lex, t: number): boolean {
  const day = dayKey(t);
  return lex.intro !== null && lex.day !== day && !(lex.step && dayKey(lex.step.at) === day);
}

/**
 * „Kenne ich schon“ mit bestandener Probe. Die Probe fragt die deutsche Bedeutung ab (Verstehen, Politur P2), also bucht sie nur VERSTEHEN
 * (Prüfbefund learning-scientist 13.11.2026; vorher „Gut“ auf beiden Spuren und Stufe 3 – das Benutzen war nie geprüft):
 *  - Verstehen: „Gut“ mit normalem Termin · Stufe 2 · Einführungstag und Buchungstag heute, kein Lernschritt.
 *  - Benutzen: neue Spur (noch keine Buchung), fällig am nächsten Lerntag – dort kommt das Wort als Lücke frei im Satz (Stufe 2, `forms.ts`).
 * Nur für ein noch nicht eingeführtes Lexem. Der Verlauf bucht die Probe als Form `meaning` (data/store.ts `writeProbe`).
 */
export function probeKnown(lex0: Lex, t: number, ctx: PlanCtx): AnswerResult {
  const lex = clone(lex0);
  if (lex.intro !== null) return { lex, grade: null, booked: [], note: 0, track: 0, events: [], speed: null };
  const day = dayKey(t);
  lex.intro = day;
  lex.day = day;
  lex.step = null;
  lex.lv = Math.max(lex.lv, PROBE_LV);
  lex.b = newTrack(t);
  lex.b.due = dayStartOf(addDays(day, PROBE_CHECK_DAYS));
  const ru = book(lex.u, 3, t, retOf(lex0, ctx.cfg));
  lex.u = ru.track;
  lex.u.due = placeDue(lex, lex.u, ru.ivl, 'u', ctx, t, PROBE_CHECK_DAYS);
  lex.u.sd = offsetOf(lex.u.due, t);
  lex.sync = Math.max(lex.sync, t);
  return { lex, grade: 3, booked: ['u'], note: 3, track: 0, events: [], speed: null };
}
/**
 * Alltagswort sofort gewusst (Emrah 28.12.2026, „Kennst du es schon?“ frei auf Englisch, richtig und zügig): Er kann es schon BENUTZEN, nicht nur
 * verstehen. Beide Spuren bekommen „Leicht“, Stufe 4 („fast sicher“), eine Kontrolle nach `KNOWN_CHECK` Tagen. Klappt sie, ist es „sicher“ (Stufe
 * 6) und kommt erst nach Wochen wieder; klappt sie nicht, wird es ein normales Übungswort (Stufe 3). Nur für ein noch nicht eingeführtes Lexem.
 */
export function knownNow(lex0: Lex, a: Pick<Answer, 't' | 'sentence'>, ctx: PlanCtx): AnswerResult {
  const t = a.t;
  const lex = clone(lex0);
  if (lex.intro !== null) return { lex, grade: null, booked: [], note: 0, track: 0, events: [], speed: null };
  const day = dayKey(t);
  lex.intro = day;
  lex.day = day;
  lex.step = null;
  lex.lv = KNOWN_LV;
  if (a.sentence) lex.sn = [[a.sentence, day] as [string, string], ...lex.sn.filter((x) => x[0] !== a.sentence)].slice(0, SN_MAX);
  lex.b = book(newTrack(t), 4, t, ctx.cfg.ret).track;
  lex.u = book(lex.u, 4, t, ctx.cfg.ret).track;
  const off = pickDay({ lo: KNOWN_CHECK[0], hi: KNOWN_CHECK[1], load: ctx.load, siblings: ctx.siblings, rest: ctx.rest, seed: `${ctx.path}|known`, capped: true });
  for (const tr of [lex.u, lex.b]) {
    tr.due = dayStartOf(addDays(day, off));
    tr.sd = off;
  }
  lex.sync = Math.max(lex.sync, t);
  return { lex, grade: 4, booked: ['b', 'u'], note: 4, track: 2, events: [], speed: null };
}
/**
 * „Zügig“: Er beginnt nach höchstens so vielen ms zu tippen und ist nach so vielen fertig (Lesen des Satzes eingerechnet). 6 s: ein Wort, nach dem er
 * länger sucht, ist genau eines, bei dem er im Gespräch stockt (learning-scientist 28.12.2026, Nr. 4). Gegenprobe nach 40 richtigen Antworten:
 * fallen mehr als 25 % davon als „nicht flott“ heraus, zurück auf 8 s.
 */
export const KNEW_START_MS = 6_000;
export const KNEW_TOTAL_MS = 25_000;
/** Richtig getippt (kleiner Tippfehler zählt), ohne Hilfe? */
export const probeRight = (a: Pick<Answer, 'form' | 'outcome' | 'hint'>): boolean => (a.form === 'probe' ? a.outcome === 'ok' : a.hint === 0 && (a.outcome === 'ok' || a.outcome === 'typo'));
/** … und zügig: dann kann er das Wort schon. */
export const knewNow = (a: Pick<Answer, 'form' | 'outcome' | 'hint' | 'fk' | 'ms'>): boolean => a.form !== 'probe' && probeRight(a) && a.fk <= KNEW_START_MS && a.ms <= KNEW_TOTAL_MS;
/**
 * Ergebnis der Vorfrage „Kennst du es schon?“. Bedeutung gefragt (`probe`) und richtig → verstanden (`probeKnown`); auf Englisch gefragt, richtig
 * und zügig → gekonnt (`knownNow`). Sonst bleibt das Lexem neu, die Einführung folgt.
 */
export function probeResult(lex: Lex, a: Answer, ctx: PlanCtx): AnswerResult {
  if (a.form === 'probe' ? a.outcome === 'ok' : knewNow(a)) return a.form === 'probe' ? probeKnown(lex, a.t, ctx) : knownNow(lex, a, ctx);
  return { lex, grade: null, booked: [], note: 0, track: 0, events: [], speed: null };
}
/** Kontrolle eines sofort gewussten Worts: so viele Tage später (der ruhigste Tag darin). */
export const KNOWN_CHECK: readonly [number, number] = [12, 16];

/** Benutzen-Kontrolle nach bestandener Probe: am nächsten Lerntag (Lücke frei im Satz). */
export const PROBE_CHECK_DAYS = 1;
/** Stufe nach bestandener Probe: Verstehen sitzt, Benutzen noch ungeprüft. */
export const PROBE_LV = 2;
/** Kontrastkarte gilt als gelöst (kleiner Tippfehler eingeschlossen). */
const CONTRAST_OK = new Set<string>(['ok', 'typo']);

function offsetOf(due: number, nowMs: number): number {
  return daysBetween(dayKey(nowMs), dayKey(due));
}

/** Termin der gebuchten Spuren höchstens auf `at` legen (früher bleibt früher); `sd` = Tage seit der Buchung. */
function limitDue(lex: Lex, booked: readonly TrackKey[], at: number): void {
  for (const k of booked) {
    const tr = k === 'b' ? lex.b : lex.u;
    if (!tr || tr.due <= at || tr.last === null) continue;
    tr.due = at;
    tr.sd = Math.max(1, offsetOf(at, tr.last));
  }
}

export function applyAnswer(lex0: Lex, a: Answer, ctx: PlanCtx): AnswerResult {
  const lex = clone(lex0);
  const day = dayKey(a.t);
  const spec = FORM_SPEC[a.form];
  const events: AnswerEvent[] = [];
  // M43 „Aufgabe war unfair“ und M31 abgelehnte Erkennung: die Abfrage hat nicht stattgefunden (keine Note, kein Lernschritt, kein Satz).
  if (isVoid(a.outcome)) {
    if (a.outcome === 'unfair') {
      events.push('unfair');
      // Gemeldeter Satz: gemerkt, damit die nächste Abfrage einen anderen wählt; eine gemeldete Kontrastkarte ist erledigt (keine Schleife).
      // Ohne Satz und ohne Kontrast bleibt das Lexem unverändert (kein Schreiben).
      if (a.sentence || (a.form === 'contrast' && lex.ct)) {
        if (a.sentence) lex.sn = [[a.sentence, day] as [string, string], ...lex.sn.filter((x) => x[0] !== a.sentence)].slice(0, SN_MAX);
        if (a.form === 'contrast') delete lex.ct;
        lex.sync = Math.max(lex.sync, a.t);
      }
    }
    return { lex, grade: null, booked: [], note: 0, track: 0, events, speed: null };
  }
  // V3: Kontrastkarte (M14): Übung ohne Note; die Antwort schließt sie (Satz gemerkt, damit die nächste Abfrage einen anderen nimmt).
  // Falsch beantwortet: die Verwechslung besteht weiter, der Termin rückt höchstens auf morgen (learning-scientist V3 S3, Sollte 4).
  if (a.form === 'contrast') {
    if (a.sentence) lex.sn = [[a.sentence, day] as [string, string], ...lex.sn.filter((x) => x[0] !== a.sentence)].slice(0, SN_MAX);
    delete lex.ct;
    if (!CONTRAST_OK.has(a.outcome)) {
      const tomorrow = dayStartOf(addDays(day, 1));
      if (lex.b) lex.b.due = Math.min(lex.b.due, tomorrow);
      lex.u.due = Math.min(lex.u.due, tomorrow);
    }
    lex.sync = Math.max(lex.sync, a.t);
    return { lex, grade: null, booked: [], note: 0, track: 0, events, speed: null };
  }
  // V3: Einspruch ohne Note (erste Antwort des Tages): Wiederkehr nach 4 Karten in einem neuen Satz, dort höchstens Hard.
  const voidKind = a.flags && a.flags & FLAG.override ? STEP_OVERRIDE : a.flags && a.flags & FLAG.later ? STEP_LATER : 0;
  if (voidKind && mayVoid(lex, a.t)) {
    if (a.sentence) lex.sn = [[a.sentence, day] as [string, string], ...lex.sn.filter((x) => x[0] !== a.sentence)].slice(0, SN_MAX);
    lex.step = { n: voidKind, at: a.t, gap: RETRY_GAP };
    lex.sync = Math.max(lex.sync, a.t);
    if (voidKind === STEP_LATER) events.push('unfair');
    return { lex, grade: null, booked: [], note: 0, track: 0, events, speed: null };
  }
  const voidRetry = !!lex.step && lex.step.n >= STEP_OVERRIDE && dayKey(lex.step.at) === day;
  const second = !!a.second || (!!a.first && a.first !== 'ok');
  const endOfDay = dayStartOf(addDays(day, 1));
  const tgt0: Track | null = spec.track === 'b' ? lex.b : spec.track === 'u' ? lex.u : null;
  const dueNow = !!tgt0 && tgt0.due < endOfDay;
  const age = lex.intro ? daysBetween(lex.intro, day) : 0;
  const speed = a.speed !== undefined ? a.speed : ctx.fk ? speedOf(a.fk, ctx.fk.med[a.form], ctx.fk.n[a.form]) : null;
  const evadeRepeat = a.outcome === 'evade' && !!a.hit && !!lex.fq?.ew.includes(a.hit);
  const g0 = gradeOf({ form: a.form, outcome: a.outcome, hint: a.hint, speed, self: a.self, k: lex.k, evadeRepeat, first: a.first, easyOk: easyAllowed(formLevel(lex), dueNow, age) });
  // Fehler in einer Nebenbedeutung: „Schwer“ statt „Nochmal“; heute kommt dieselbe Bedeutung noch einmal (Lernschritt, senses.ts `meaningFor`).
  const sideMiss = !!a.side && g0 === 1;
  const g1 = sideMiss ? 2 : g0;
  const g = voidRetry && g1 !== null ? (Math.min(g1, VOID_RETRY_MAX) as Grade) : g1;
  const wrong = g === 1;
  const booked: TrackKey[] = [];
  if (a.outcome === 'infl') events.push('grammar');
  if (a.outcome === 'colloc' && lex.k !== 'col') events.push('partner');
  // V3, M14: Verwechslung (anderes echtes Wort der Paar-Liste/Deutsch-Falle, falscher Wortpartner) → Kontrastkarte in der nächsten Runde.
  if ((a.outcome === 'other' || a.outcome === 'colloc') && a.hit && !(a.flags && a.flags & FLAG.override)) lex.ct = { at: a.t, w: a.hit.slice(0, 60) };
  // Offener Kontrast von einem früheren Tag, das Wort kam als fällige Abfrage (die Kontrastkarte entfällt dann, session.ts): richtig
  // beantwortet schließt ihn. Am Tag der Verwechslung nicht (die Wiederkehr in derselben Runde ersetzt die Kontrastkarte nicht).
  else if (lex.ct && g !== null && g >= 2 && ctx.planned && dayKey(lex.ct.at) !== day) delete lex.ct;
  const fqBefore = lex.fq;

  if (a.sentence) {
    lex.sn = [[a.sentence, day] as [string, string], ...lex.sn.filter((x) => x[0] !== a.sentence)].slice(0, SN_MAX);
  }

  // ---------- Buchung
  let target: TrackKey | null = spec.track;
  if (target === 'b' && !lex.b) {
    // Benutzen entsteht mit dem ersten FREIEN getippten Abruf (plan.md §3.2); die Lücke mit Anfangsbuchstabe wirkt dann auf Verstehen.
    if (spec.free) lex.b = newTrack(a.t);
    else target = 'u';
  }
  const ankiBlocked = a.form === 'flip' && (lex.dayU === day || lex.day === day);
  // Wiederholung nach „Nochmal“ im Anki-Modus (Lernschritt ≥ 10 von heute): Übung ohne zweite Buchung (learning-scientist S6b-3 Befund 1).
  const ankiRetry = a.form !== 'flip' && lex.dayU === day && !!lex.step && lex.step.n >= 10 && dayKey(lex.step.at) === day;
  const bookedToday = lex.day === day || ankiBlocked || ankiRetry;
  const wasDue = (t: Track | null) => !!t && t.due < endOfDay;
  const dueBefore = target ? wasDue(target === 'b' ? lex.b : lex.u) : false;

  // Schritt A bucht nie (die erste Buchung eines neuen Lexems ist Schritt B, §4.2 Nr. 2).
  const stepA = lex.step?.n === 1 && dayKey(lex.step.at) === day;
  let proven = false;
  if (ctx.planned && target && g !== null && !bookedToday && lex.intro !== null && !stepA) {
    if (target === 'b' && lex.b) {
      const r = book(lex.b, g, a.t, retOf(lex0, ctx.cfg));
      lex.b = r.track;
      booked.push('b');
      // Kopplung nur nach oben.
      const ug: Grade | null = g >= 2 ? g : a.outcome === 'other' ? 1 : null;
      let uIvl = 0;
      if (ug !== null && lex.dayU !== day) {
        const ru = book(lex.u, ug, a.t, retOf(lex0, ctx.cfg));
        lex.u = ru.track;
        uIvl = ru.ivl;
        booked.push('u');
      }
      // Beleg-Tag nur bei einer FÄLLIGEN Antwort (vorgezogene heben Deckel und Stufe nicht; learning-scientist V1, Befund 2).
      if (dueBefore && !second && !voidRetry && isFreeGood(a.form, a.outcome, a.hint) && day !== lex.intro && !lex.ev.f.includes(day)) lex.ev.f = [...lex.ev.f, day].slice(-EV_F_MAX);
      // Bestandene Kontrolle eines sofort gewussten Worts (erste Buchung seither, mindestens zwölf Tage Pause): die Pause ist bewiesen, der
      // Abstands-Deckel für junge Wörter gilt nicht – es steigt mit dieser Antwort direkt auf „sicher“.
      proven = dueBefore && knewAtOnce(lex0) && lex0.b?.reps === 1 && lex0.b.sd >= KNOWN_CHECK[0] && g >= 3 && a.hint === 0 && !second && !voidRetry;
      const place = proven ? { ...lex, lv: PROVEN_LV } : lex;
      lex.b.due = placeDue(place, lex.b, r.ivl, 'b', ctx, a.t, booked.includes('u') ? undefined : offsetOf(lex.u.due, a.t));
      lex.b.sd = offsetOf(lex.b.due, a.t);
      if (booked.includes('u')) {
        lex.u.due = placeDue(place, lex.u, uIvl, 'u', ctx, a.t, offsetOf(lex.b.due, a.t));
        lex.u.sd = offsetOf(lex.u.due, a.t);
      }
    } else {
      const r = book(lex.u, g, a.t, retOf(lex0, ctx.cfg));
      lex.u = r.track;
      booked.push('u');
      lex.u.due = placeDue(lex, lex.u, r.ivl, 'u', ctx, a.t, lex.b ? offsetOf(lex.b.due, a.t) : undefined);
      lex.u.sd = offsetOf(lex.u.due, a.t);
    }
    if (a.form === 'flip') lex.dayU = day;
    else lex.day = day;
    // Politur P2 (Prüfbericht S3): Nach „Nochmal“ kommt das Wort MORGEN wieder. Vorher rechnete der Termin mit dem Deckel der alten Stufe und
    // dem Lastausgleich – ein altes Wort kam nach einem Fehler erst in 3–4 Tagen, während das Band „kommt morgen wieder“ sagte. Begrenzt wird
    // nur der Termin der gebuchten Spur(en); Stabilität und Schwierigkeit bleiben, wie FSRS sie nach dem Fehler gerechnet hat.
    if (wrong) limitDue(lex, booked, dayStartOf(addDays(day, 1)));
    if (wrong && !second && !(a.flags && a.flags & FLAG.override)) {
      lex.lv = descend(lex.lv);
      lex.lc += 1;
      if (isProblem(lex)) {
        events.push('leech');
        // Leech/Problemwort mit Falle (falscher Freund oder Paar): Kontrast statt Werkstatt (leech.ts `leechTreatment`). Politur P2: schon ab dem
        // 3. Vergessen (vorher erst ab dem 6.), damit die Gegenüberstellung kommt, solange die Verwechslung frisch ist.
        if (ctx.ff && !lex.ct) lex.ct = { at: a.t, w: null };
      }
      // Nach einem Fehler gelten die Belege der höheren Stufe nicht mehr: Deckel und Schwelle passen zur neuen Stufe (Befund 7).
      lex.ev.f = lex.lv <= 2 ? [] : lex.ev.f.slice(-(lex.lv - 2));
    } else if (g >= 3 || (g === 2 && a.outcome === 'typo')) {
      if (proven) lex.lv = PROVEN_LV;
      else if (a.hint === 0 && !second && !voidRetry && dueBefore && target === 'b' && canAscend(lex)) lex.lv += 1;
    }
    lex.mv = 0;
  } else if (ctx.planned && wrong && target && lex.day === day) {
    // Zweite Antwort am selben Lerntag: keine zweite Buchung, nur der Termin höchstens auf morgen (§4.2 Nr. 2).
    const tomorrow = dayStartOf(addDays(day, 1));
    if (target === 'b' && lex.b) lex.b.due = Math.min(lex.b.due, tomorrow);
    lex.u.due = target === 'u' || a.outcome === 'other' ? Math.min(lex.u.due, tomorrow) : lex.u.due;
  }

  // ---------- Lernschritte (§4.3): Einführung → A → B; nach Fehler Wiederkehr, höchstens 4 Versuche je Tag.
  const curStep = lex.step && dayKey(lex.step.at) === day ? lex.step : null;
  if (!curStep) lex.step = null;
  if (curStep && lex.intro !== null) {
    const st = curStep;
    if (g === null) {
      lex.step = { n: st.n, at: a.t, gap: RETRY_GAP };
    } else if (wrong || sideMiss) {
      const tries = st.n >= 10 && st.n < STEP_OVERRIDE ? st.n - 10 + 1 : 1;
      lex.step = tries >= RETRY_MAX ? null : { n: 10 + tries, at: a.t, gap: RETRY_GAP };
    } else if (st.n === 1) {
      lex.lv = Math.max(lex.lv, 2);
      lex.step = { n: 2, at: a.t, gap: STEP_B_GAP };
    } else if (st.n === 2) {
      if (isFreeGood(a.form, a.outcome, a.hint)) lex.lv = Math.max(lex.lv, 3);
      // Formfehler mit Hard in Schritt B: die richtige Form am selben Tag noch einmal selbst abrufen (M53, Nachprüfung 2).
      lex.step = FORM_ERRORS.has(a.outcome) ? { n: 10, at: a.t, gap: RETRY_GAP } : null;
    } else lex.step = null;
  } else if (wrong || sideMiss || g === null) {
    lex.step = { n: g === null ? 10 : 11, at: a.t, gap: RETRY_GAP };
  } else if (FORM_ERRORS.has(a.outcome)) {
    // Formfehler mit Hard (Rechtschreibliste, Beugung, Bindestrich, Muster/Plural/Stellung, Partner am Einzelwort): die richtige Form nach
    // 3–5 Karten selbst abrufen (M53), ohne zweite Buchung (learning-scientist V2 Befund 6).
    lex.step = { n: 10, at: a.t, gap: RETRY_GAP };
  }

  // V2: Formen-Statistik (Formwahl, jeder 3. ohne Satz, Satzbindung, Ausweichwort). Gezählt wird für „jeder 3.“ nur ein Abruf mit Planwirkung.
  if (a.flags && a.flags & FLAG.sense) {
    // Mehrere Bedeutungen (learning-scientist 30.11.2026, Nr. 10): die Bedeutungs-Auswahl zählt nicht in `h.meaning` (sie ist kein freier Abruf
    // der Bedeutung). Als letzte Form steht `choice`: so kommt sie nie zweimal in Folge, und der Zähler der Verstehen-Abfragen läuft weiter.
    lex.fq = { ...fqOf({ ...lex, fq: fqBefore }), l: 'choice' };
  } else if (spec.track !== null && a.form !== 'flip') {
    const error = a.outcome === 'prep' ? 'prep' : a.outcome === 'plural' ? 'plural' : a.outcome === 'order' ? 'order' : null;
    lex.fq = updateFq({ ...lex, fq: fqBefore }, { form: a.form, track: spec.track, correct: (a.outcome === 'ok' || a.outcome === 'typo') && a.hint === 0 && !second, anchor: a.anchor ?? null, wrong, evadeHit: a.outcome === 'evade' ? (a.hit ?? null) : null, counted: booked.includes('b'), error });
    if ((lex.fq.nb ?? 0) > (fqBefore?.nb ?? 0)) events.push('bound');
    } else if (a.form === 'flip') {
    // Aufdecken zählt keine Treffer, schreibt aber die letzte Form fort, sonst sperrt „nicht zweimal dieselbe Form“ die vorige Hörform (learning-scientist Nachprüfung).
    lex.fq = { ...fqOf({ ...lex, fq: fqBefore }), l: 'meaning' };
  }

  lex.sync = Math.max(lex.sync, a.t);
  const note = booked.length ? (g ?? 0) : 0;
  const track: 0 | 1 | 2 = booked.length === 2 ? 2 : booked[0] === 'b' ? 1 : 0;
  return { lex, grade: g, booked, note, track, events, speed };
}

/**
 * Planwirkung einer Antwort außerhalb der Pflicht (Wochen-Check, „Dieses Wort“, Fehlwörter, Anwenden-Rückfall): nur, wenn eine Spur heute
 * fällig ist oder die Abrufwahrscheinlichkeit unter 0,95 liegt (dieselbe Regel wie für Belege, learning-scientist V1, Befund 5).
 */
export function mayPlan(lex: Lex, nowMs: number): boolean {
  if (lex.intro === null || lex.day === dayKey(nowMs)) return false;
  const end = dayStartOf(addDays(dayKey(nowMs), 1));
  if (lex.u.due < end || (lex.b && lex.b.due < end)) return true;
  return retr(lex.b ?? lex.u, nowMs) < 0.95;
}

/** Darf ein Beleg aus einem anderen Bereich den Plan verändern? (plan.md §2.2, `reportEvidence`) */
export function evidencePlans(lex: Lex | null, e: { kind: 'seen' | 'recalled' | 'used'; typed: boolean; cued: boolean; t: number }, o: { inPlan?: boolean } = {}): boolean {
  if (!lex || lex.intro === null) return false;
  if (e.kind === 'seen' || !e.typed || e.cued) return false;
  // M0 (Kap. 15, Widerspruchstest): Steht das Lexem im heute eingefrorenen Pflichtplan (`vmod/day`), bleibt es ein reiner Beleg. Sonst setzte die
  // Buchung `lex.day` auf heute: die Pflicht zählte es als erledigt (`planDoneCount`), ohne dass es in der Pflichtrunde dran war.
  if (o.inPlan) return false;
  if (lex.day === dayKey(e.t)) return false;
  const tr = lex.b ?? lex.u;
  return retr(tr, e.t) < 0.95;
}
