import { validateDoc } from '../../data/validate';
import { defaultTopic, topicById } from '../content';
import type { GrammarAnswer } from '../learn/types';
import { patPush, patsOf, type PatEntry } from '../metrics/pattern';
import { guessOptions } from './check';
import { introDay } from './path';
import { focusDoc, focusPassed, focusStep, groupOf, groupsLeft, readFocus } from './focus';
import { nextTt, readTt, ttPassed } from './topicTest';
import { patternsOf } from './patterns';
import { bktStep, displayP, nextDue, p0Of } from './bkt';
import type { NewRepair } from '../repair/repair';
import { addError, errorSentences, errorsOf, gapFill, hasOpenError, reviewError } from './errors';
import { answerRight } from '../learn/right';
import { fitAltPatch, isFitAltPatch } from '../tutor/fitAlt';
import { c1Account } from '../c1x/lexBook';

// Schreibweg `grammar/<topic>` je bewerteter Antwort (phase2-plan §4.3, 1:1 wie `updateTopic`
// der alten App, session.js:431–436). Rein; ausgeführt im Writer per `transform` auf dem
// frischen Stand. Der Zeitstempel der Antwort (`a.t`, aus `nextT()`) ist zugleich der
// Idempotenzschlüssel: `last === a.t` heißt „schon angewendet".
//
// Mehr-Tab: Der letzte Schreiber gewinnt. Schlimmstenfalls fehlt eine Antwort in `n`/`c`,
// doppelt gezählt wird nie (akzeptiert, getestet).

type Doc = Record<string, unknown>;

export type GrammarSkip = 'unknown_topic' | 'invalid' | 'already_applied' | 'stale_answer';
/**
 * `overflow`: Das Thema hat schon 10 offene Fehlersätze – der neue Fehler wird nicht verworfen, sondern als Reparatur-Satz
 * angeboten (`app/repair`, Prüfbefund S1); den Schreibweg übernimmt der Aufrufer.
 */
export type GrammarWrite = { kind: 'create'; doc: Doc; overflow?: NewRepair } | { kind: 'update'; patch: Doc; overflow?: NewRepair } | { kind: 'skip'; reason: GrammarSkip };

export const HIST_MAX = 40;
export const RECENT_MAX = 10;
export const SEEN_MAX = 80;
export const SEEN_TEXT_MAX = 20;

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Nur die geänderten Felder für eine Antwort; `cur` = frischer Stand (`defaultTopic` bei Neuanlage). */
function patchFor(cur: Doc, a: GrammarAnswer): { patch: Doc; overflow?: NewRepair } {
  const topic = a.task.topic;
  const p0 = p0Of(topic);
  const t = a.t;
  // Richtig erst nach Hinweis (Lernwissenschaft 27.09.): für Beherrschung, Fälligkeit und Fehler falsch. c1x: nur die volle Punktzahl (`answerRight`).
  const ok = answerRight(a) && a.firstWrong === undefined;
  // Claude-Aufgaben (Lernplattform 3.0 §3.4, K-8) buchen nie BKT, nie `pats`: richtig → nur `seen`; falsch → zusätzlich ein Fehlersatz (unten).
  const claude = a.task.c1?.src === 'ai';
  const patch: Doc = {};
  // „Auch richtig“ (`alt`, 19.10.2026): richtig und nie ein Fehler, aber kein Beleg für das geübte Muster: kein BKT-Schritt, kein `pats`, kein `recent`.
  // Satzkorrektur, Zielfehler verbessert, Abweichung woanders (`aside`, Option A 01.12.2026): wie `noBktPatch` gezählt, aber ohne Musterbeleg und
  // `recent` (das geübte Muster war ja richtig) und ohne Fehlersatz (in `finishPatch`).
  if (!claude && a.aside === true && a.alt !== true) {
    const pNow = displayP(num(cur.p, p0), p0, typeof cur.last === 'number' && cur.last > 0 ? cur.last : null, t);
    if (typeof cur.last === 'number' && cur.last > 0 && Math.abs(pNow - num(cur.p, p0)) > 1e-6) patch.p = pNow;
    patch.n = num(cur.n, 0) + 1;
    patch.last = t;
    patch.seenText = [...arr(cur.seenText), a.task.prompt].slice(-SEEN_TEXT_MAX);
    const pats = introducedOnly(cur, a);
    if (pats) patch.pats = pats;
    return finishPatch(cur, a, ok, patch);
  }
  if (!claude && a.alt !== true) {
    const pNow = displayP(num(cur.p, p0), p0, typeof cur.last === 'number' && cur.last > 0 ? cur.last : null, t);
    // M0: Antwort aus Tempo/c1x-Praxis (`ext`) ohne BKT-Wirkung (Deckel erreicht, nur angetippt, Tempo falsch nach der Zielzeit): wie `alt` kein
    // BKT-Schritt (p, Anker, Fälligkeit, Verlauf bleiben), aber Zähler, `recent`, `pats`, `seen`, Fehlersätze wie bisher.
    if (a.ext && !extBkt(cur, a, ok)) {
      noBktPatch(patch, cur, a, ok, pNow, p0);
      return finishPatch(cur, a, ok, patch);
    }
    // c1x: ein getippter Anteil ist nicht ratbar (Typ `gap`, GUESS_TYPED), sonst gilt die Ratewahrscheinlichkeit der Art (`nOpt`, z. B. `pair` = 6).
    const c1Typed = !!a.pts && a.free === true;
    const step = bktStep({
      p: pNow,
      anchor: typeof cur.anchor === 'number' ? cur.anchor : null,
      anchorD: typeof cur.anchorD === 'string' ? cur.anchorD : null,
      day: a.day,
      ok,
      type: c1Typed ? 'gap' : a.task.type,
      nOptions: a.nOpt ?? guessOptions(a.task),
      helpLevel: a.help.level,
    });
    // Zweite Sicht einer schon gesehenen Aufgabe misst Item-Gedächtnis: richtig hebt p nie.
    const pNew = a.again && ok ? Math.min(step.p, pNow) : step.p;
    patch.p = pNew;
    patch.n = num(cur.n, 0) + 1;
    patch.c = num(cur.c, 0) + (ok ? 1 : 0);
    patch.last = t;
    patch.due = nextDue(ok, pNew, t);
    if (step.anchorChanged) {
      patch.anchor = step.anchor;
      patch.anchorD = step.anchorD;
    }
    const hist = arr(cur.hist).slice();
    const lastH = hist[hist.length - 1] as Doc | undefined;
    const entry = { d: a.day, p: round3(pNew) };
    if (lastH && typeof lastH === 'object' && lastH.d === a.day) hist[hist.length - 1] = entry;
    else hist.push(entry);
    patch.hist = hist.slice(-HIST_MAX);
    patch.recent = [...arr(cur.recent), ok ? 1 : 0].slice(-RECENT_MAX);
    patch.seenText = [...arr(cur.seenText), a.task.prompt].slice(-SEEN_TEXT_MAX);
    const pats = patsPatch(cur, a, ok);
    if (pats) patch.pats = pats;
    // Fokus-Thema (Politur P3): nur Aufgaben aus dem Fokus-Teil der Runde (`task.fo` = Stufe) bewegen den Lauf; das Feld `fo` ist rein ergänzend.
    if (a.task.fo && !a.ext && !a.again) {
      const known = pats ?? patsOf(cur);
      const legacy = !Object.keys(known).length && num(cur.n, 0) > 0;
      const more = groupsLeft(topic, (id) => legacy || known[id]?.i !== undefined);
      patch.fo = focusDoc(focusStep(readFocus(cur), { day: a.day, clean: ok && a.help.level === 0, wrong: !ok, pat: a.task.pat ?? null, p: pNew, stage: a.task.fo, more, type: a.task.type, tiles: a.task.ease === 'tiles' }).next);
    }
    // M0: die eine BKT-Wirkung des Lerntags aus `ext` ist verbraucht (Tempo und c1x teilen den Deckel).
    if (a.ext) patch.xd = a.day;
  }
  return finishPatch(cur, a, ok, patch);
}

/**
 * M0 Deckel: Darf diese `ext`-Antwort einen BKT-Schritt buchen? Nur freie Produktion (getipptes kwt/wf, err mit getippter Korrektur, Tempo
 * getippt), nicht nach Ablauf der Tempo-Zielzeit falsch, und nur die ERSTE Wirkung je Thema und Lerntag (`xd`, tolerant gelesen).
 */
export function extBkt(cur: Readonly<Doc>, a: GrammarAnswer, ok: boolean): boolean {
  if (!a.ext) return true;
  if (a.free !== true) return false;
  if (a.ext === 'tempo' && a.late && !ok) return false;
  return (typeof cur.xd === 'string' ? cur.xd : null) !== a.day;
}

/**
 * Zähler, `recent`, `seenText` und `pats` einer `ext`-Antwort ohne BKT-Schritt. `last` geht mit (Idempotenz-Schlüssel); damit die Anzeige-Beherrschung
 * dadurch nicht springt, wird der bis jetzt aufgelaufene Verfall in `p` übernommen (gedächtnislos: Anzeige jetzt und später gleich) – nur bei einem
 * echten Anker und messbarem Verfall; Anker, Fälligkeit und Verlauf bleiben (kein BKT-Schritt).
 */
function noBktPatch(patch: Doc, cur: Doc, a: GrammarAnswer, ok: boolean, pNow: number, p0: number): void {
  if (typeof cur.last === 'number' && cur.last > 0 && Math.abs(pNow - num(cur.p, p0)) > 1e-6) patch.p = pNow;
  patch.n = num(cur.n, 0) + 1;
  patch.c = num(cur.c, 0) + (ok ? 1 : 0);
  patch.last = a.t;
  patch.recent = [...arr(cur.recent), ok ? 1 : 0].slice(-RECENT_MAX);
  patch.seenText = [...arr(cur.seenText), a.task.prompt].slice(-SEEN_TEXT_MAX);
  const pats = patsPatch(cur, a, ok);
  if (pats) patch.pats = pats;
}

/** Was jede Antwort außer dem BKT-Teil schreibt: `seen`, Vortest, Themen-Test, Fehlersätze, gelernte „Auch richtig“-Antwort. */
function finishPatch(cur: Doc, a: GrammarAnswer, ok: boolean, patch: Doc): { patch: Doc; overflow?: NewRepair } {
  const topic = a.task.topic;
  const t = a.t;
  const claude = a.task.c1?.src === 'ai';
  patch.seen = [...arr(cur.seen), a.task.key].slice(-SEEN_MAX);
  // Ein früher bestandener Vortest bleibt bestanden (path.ts liest `vt.ok`); ein späterer Versuch überschreibt ihn nie.
  const oldVt = cur.vt && typeof cur.vt === 'object' && !Array.isArray(cur.vt) ? (cur.vt as Doc) : null;
  if (!claude && a.vt && oldVt?.ok !== true) patch.vt = { d: a.day, ok: a.vt.ok, pats: a.vt.pats.slice(0, 6) };
  // Themen-Test (K4): Ergebnis mit der letzten Antwort; `ok` bleibt bestanden, `k` zählt die Versuche, ein neuer Versuch löscht „trotzdem weiter“ (`s`).
  if (!claude && a.tt) patch.tt = nextTt(readTt(cur), { day: a.day, c: a.tt.c, n: a.tt.n, ...(a.tt.w ? { w: a.tt.w } : {}) });
  // Fokus-Thema (Politur P3): ein bestandener Themen-Test schließt das Thema ab (der Lauf endet, das nächste Thema ist dran).
  if (!claude && a.tt && ttPassed(a.tt.c, a.tt.n)) patch.fo = focusDoc(focusPassed(readFocus(cur), a.day));
  if (!claude && a.vt?.ok && a.vt.pats.length) {
    // Bestandener Vortest (§4.7): p = max(p, 0,6), aber nur, wenn damit alle Muster des Themas getestet sind.
    const all = patternsOf(topic)?.patterns.map((p) => p.id) ?? [];
    if (all.length && all.every((id) => a.vt?.pats.includes(id))) patch.p = Math.max(num(patch.p, 0), 0.6);
  }

  const errors = errorsOf(cur);
  let overflow: NewRepair | undefined;
  if (a.task.errorT === null && (a.task.type === 'meaning' || (a.task.type === 'find' && a.task.x?.kind === 'find' && a.task.x.err === null))) {
    // Ein Bedeutungspaar und ein fehlerfreier Satz haben keine „falsch → richtig“-Fassung: kein Fehlersatz.
  } else if (a.lost) {
    // „Verstehe ich nicht“ (O4): kein Fehlversuch, auch nicht für einen wiederkommenden Fehlersatz (er bleibt fällig).
  } else if (a.task.errorT !== null) {
    const next = reviewError(errors, a.task.errorT, { ok, given: a.dontKnow ? '' : a.given, grade: a.grade, t, variant: a.task.src !== 'review' });
    if (next) patch.errors = next;
  } else if (!ok && a.aside === true) {
    // Satzkorrektur mit verbessertem Zielfehler (Option A): die Abweichung woanders legt keinen Fehlersatz zum Zielfehler an.
  } else if (!ok && a.ext === 'tempo' && !a.late) {
    // M0 Tempo ehrlich: ein schneller Fehler (innerhalb der Zielzeit) legt keinen Fehlersatz an.
  } else if (!ok) {
    // Jede falsche Antwort und auch „Weiß ich nicht“ (`given` leer, die Anzeige sagt dann „Weiß ich nicht“) ergibt genau einen Fehlersatz.
    const next = addError(errors, { q: a.task.prompt, given: a.dontKnow ? '' : (a.firstWrong ?? a.given), ans: errorAnswer(a.task), t, src: a.task.src, expl: a.task.expl, pat: a.task.pat ?? null, cid: a.task.c1?.id ?? null, pts: a.pts ?? null, h: a.tj?.h ?? null });
    if (next !== errors) patch.errors = next;
    else if (!hasOpenError(errors, a.task.prompt)) overflow = overflowRepair(a);
  }
  // Gelernte „Auch richtig“-Antwort (Tutor-Engine v3 §3.2) im selben Schreibweg; Claude-Aufgaben nie.
  if (a.fit && !claude && !a.dontKnow) {
    const fa = fitAltPatch(cur, a.task.key, a.fit.a ?? a.given, a.fit.by, a.fit.pv, t);
    if (isFitAltPatch(fa)) patch.fitAlt = fa.fitAlt;
  }
  return { patch, ...(overflow ? { overflow } : {}) };
}

/** Die richtige Fassung für den Fehlereintrag: bei „Fehler finden“ der ganze richtige Satz, sonst die Lösung. */
function errorAnswer(t: GrammarAnswer['task']): string {
  return t.type === 'find' && t.x?.kind === 'find' && t.x.fixed ? t.x.fixed : t.answer;
}

/**
 * Musterzähler (`pats`, §8): Antwort buchen (`patPush`), den Einführungstag `i` setzen und für ein schon begonnenes Thema beim ersten Schreiben alle
 * Muster mit dem Tag des ersten `hist`-Eintrags anlegen (§3.2, Datenregel 9), sonst verschwänden geübte Regeln aus den Runden. Höchstens 12 Einträge.
 * `null`, wenn die Aufgabe kein Muster hat.
 */
/**
 * Nicht gewertete Antwort (`aside`) in einem Thema ohne Musterzähler: nur den Einführungstag des Musters festhalten. Sonst sähe `n = 1` ohne `pats` wie
 * Altbestand aus, alle Muster gälten als eingeführt und ihre Regelkarten kämen nie (Prüfbefund learning-scientist 23.12.2026).
 */
function introducedOnly(cur: Doc, a: GrammarAnswer): Record<string, PatEntry> | null {
  const id = a.task.pat;
  const have = patsOf(cur);
  if (!id || have[id]?.i !== undefined || (!Object.keys(have).length && num(cur.n, 0) > 0)) return null;
  const out: Record<string, PatEntry> = { ...have };
  for (const x of a.task.fo === 1 ? groupOf(a.task.topic, id) : [id]) if (out[x]?.i === undefined) out[x] = { ...(out[x] ?? { n: 0, c: 0, h: 0, r: 0, k: 0, dd: [] }), i: a.day };
  return out;
}

function patsPatch(cur: Doc, a: GrammarAnswer, ok: boolean): Record<string, PatEntry> | null {
  const id = a.task.pat;
  if (!id) return null;
  const rawPats = cur.pats && typeof cur.pats === 'object' && !Array.isArray(cur.pats) ? (cur.pats as Record<string, unknown>) : {};
  const out: Record<string, PatEntry> = { ...patsOf(cur) };
  if (!Object.keys(out).length && num(cur.n, 0) > 0) {
    const day = introDay(cur) ?? a.day;
    for (const p of patternsOf(a.task.topic)?.patterns ?? []) out[p.id] = { n: 0, c: 0, h: 0, r: 0, k: 0, dd: [], i: day };
  }
  const prev = out[id];
  // Hilfe-Bit: Tipp, zweiter Versuch, und bei c1x jedes Ergebnis ohne getippten Anteil (Auswahl, Bausteine) und jede zweite Sicht (§3.4): Fest nur über getippte Treffer.
  const help = a.help.level > 0 || a.sup === true || a.firstWrong !== undefined || (!!a.pts && a.free !== true) || a.again === true;
  const next = patPush(prev, { ok, help, day: a.day, t: a.t, form: a.c1k ?? a.task.type });
  next.i ??= a.day;
  // Fokus-Thema, Stufe „Verstehen“: die Regel zeigt beide Muster des Einführungsschritts; mit der ersten Antwort gilt der ganze Schritt als eingeführt.
  if (a.task.fo === 1) for (const sib of groupOf(a.task.topic, id)) if (sib !== id && out[sib]?.i === undefined) out[sib] = { ...(out[sib] ?? { n: 0, c: 0, h: 0, r: 0, k: 0, dd: [] }), i: a.day };
  // Unbekannte Felder eines Eintrags bleiben erhalten (Datenregel 2: nie strippen).
  const rawOld = rawPats[id];
  out[id] = rawOld && typeof rawOld === 'object' && !Array.isArray(rawOld) ? { ...(rawOld as PatEntry), ...next } : next;
  const keys = Object.keys(out);
  if (keys.length > 12) for (const k of keys.sort((x, y) => (out[x]?.last ?? 0) - (out[y]?.last ?? 0))) if (Object.keys(out).length > 12 && k !== id) delete out[k];
  if (a.vt?.ok) for (const pid of a.vt.pats) if (out[pid]) out[pid] = { ...out[pid], i: out[pid]?.i ?? a.day };
  return out;
}

/** Der Fehler als Reparatur-Satz („falsch → richtig“ mit Erklärung), wenn das Thema voll ist. */
function overflowRepair(a: GrammarAnswer): NewRepair | undefined {
  const q = a.task.prompt.trim();
  const ans = errorAnswer(a.task);
  const fill = q.includes('___') ? gapFill(q, ans) : ans;
  if (!q || !fill) return undefined;
  const { wrong, right } = errorSentences(q, a.dontKnow ? '' : (a.firstWrong ?? a.given), fill);
  const why = a.lang === 'de' ? (a.task.expl.de ?? a.task.expl.en) : (a.task.expl.en ?? a.task.expl.de);
  return { wrong, right, why: why ?? null, src: 'lesson' };
}

export function grammarWrite(cur: Readonly<Doc> | undefined, a: GrammarAnswer): GrammarWrite {
  const topic = a.task.topic;
  // Wortschatz-Aufgaben des Aufgabensystems c1x (area 'lex', und `wf` immer: M0 „nie beide Konten“) gehören zu keinem Grammatikthema: nie nach grammar/<topic> buchen.
  if (a.task.c1 && c1Account(a.task.c1) === 'word') return { kind: 'skip', reason: 'unknown_topic' };
  const tp = topicById(topic);
  if (!cur) {
    if (!tp) return { kind: 'skip', reason: 'unknown_topic' };
    const base = defaultTopic(tp);
    const r = patchFor(base, a);
    return { kind: 'create', doc: { ...base, ...r.patch }, ...(r.overflow ? { overflow: r.overflow } : {}) };
  }
  if (!validateDoc(`grammar/${topic}`, cur).ok) return { kind: 'skip', reason: 'invalid' };
  const last = typeof cur.last === 'number' ? cur.last : 0;
  if (last === a.t) return { kind: 'skip', reason: 'already_applied' };
  if (last > a.t) {
    // Ein anderes Gerät hat schon Neueres gebucht: die Antwort selbst bleibt draußen, eine gelernte „Auch richtig“-Antwort geht aber nie verloren
    // (Datenregel 9: parallele Schreiber behalten beide Einträge; `fitAltPatch` ist idempotent).
    const fa = a.fit && a.task.c1?.src !== 'ai' && !a.dontKnow ? fitAltPatch(cur, a.task.key, a.fit.a ?? a.given, a.fit.by, a.fit.pv, a.t) : null;
    return fa && isFitAltPatch(fa) ? { kind: 'update', patch: { fitAlt: fa.fitAlt } } : { kind: 'skip', reason: 'stale_answer' };
  }
  const r = patchFor({ ...cur }, a);
  return { kind: 'update', patch: r.patch, ...(r.overflow ? { overflow: r.overflow } : {}) };
}
