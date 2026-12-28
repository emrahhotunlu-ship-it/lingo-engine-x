import { dayKey } from '../shared';
import { FLAG } from './planner';
import { DEFAULT_FORM_MS, type Form, type FormStats } from './types';
import type { VlogTuple } from './vlog';

// Echte Zeit je Karte (Emrah 07.11.2026, Wahl „A“: „Tageszeit 25 min, aber der erste Teil dauert schon 30 min“). Geplant wird mit der GANZEN Zeit,
// die ein Eintrag in der Runde kostet: Antwort + Rückmeldung lesen + Wiederkehr nach einem Fehler.
//
// Offensive O1 (23.12.2026, Befunde B4/B5): Vorher kam der Wert aus den 2–6 Karten einer Runde (`vmod/pace`, gleitend) – eine Karte mit neun
// Minuten Pause machte jede Lücke im Plan 50 s teuer, der Tag hatte nur noch 14 Abfragen und ein neues Wort. Jetzt wird die Zeit aus dem
// Verlauf (`vlog`, letzte 30 Tage) gerechnet: viele Karten, Pausen zählen nicht, je Form gegen den Startwert abgesichert. `vmod/pace` ist nur noch
// der Zwischenstand dieser Rechnung; überhöhte Werte von früher ersetzt der nächste neue Tagesplan von selbst. Rein.

/** Ohne Messwerte: Startwerte × 2 (≈ 28 s je Lücke; im echten Verlauf Okt–Dez 2026 im Mittel 23–35 s je Wort). */
export const PLAN_START_FACTOR = 2;
/** Ein gespeicherter Wert zählt höchstens als das Dreifache des Startwerts (heilt überhöhte Werte, bis neu gerechnet ist). */
export const PLAN_MAX_FACTOR = 3;
/** Grenzen je Form (ms). */
export const PACE_MIN_MS = 5_000;
export const PACE_MAX_MS = 300_000;
/** Antwortzeit einer Karte und Lesezeit ihrer Rückmeldung zählen höchstens so viel: was darüber liegt, ist Pause. */
export const PACE_ANSWER_CAP_MS = 60_000;
export const PACE_READ_CAP_MS = 30_000;
/** Ab diesem Abstand zwischen zwei Karten war die Runde unterbrochen: dann zählt eine übliche Lesezeit. */
export const PACE_BREAK_MS = 5 * 60_000;
export const PACE_READ_DEFAULT_MS = 7_000;
/** Rollendes Fenster je Form (jüngste Beobachtungen). */
export const PACE_WINDOW = 60;
/** Gewicht des Startwerts gegen die Beobachtungen, damit wenige Karten den Plan nicht kippen. */
export const PACE_PRIOR_N = 8;

const clamp = (ms: number): number => Math.round(Math.min(PACE_MAX_MS, Math.max(PACE_MIN_MS, ms)));

/** Planungszeiten je Form: gemessener Wert (höchstens {@link PLAN_MAX_FACTOR} × Startwert), sonst Startwert × {@link PLAN_START_FACTOR}. */
export function planMed(stored: FormStats | null | undefined): FormStats {
  const out: FormStats = {};
  for (const f of Object.keys(DEFAULT_FORM_MS) as Form[]) {
    const base = DEFAULT_FORM_MS[f];
    out[f] = clamp(Math.min(stored?.[f] ?? base * PLAN_START_FACTOR, base * PLAN_MAX_FACTOR));
  }
  return out;
}

/** Kosten jeder Karte des Verlaufs in ms (Antwort + Rückmeldung lesen), Pausen abgeschnitten. `log` nach Zeit sortiert. */
export function cardCosts(log: readonly VlogTuple[]): number[] {
  return log.map((tp, i) => {
    const next = log[i + 1];
    let read = PACE_READ_DEFAULT_MS;
    if (next && next[0] - tp[0] < PACE_BREAK_MS) read = Math.min(PACE_READ_CAP_MS, Math.max(0, next[0] - tp[0] - next[6]));
    return Math.min(PACE_ANSWER_CAP_MS, Math.max(0, tp[6])) + read;
  });
}

/**
 * Ganze Kosten je geplantem Eintrag aus dem Verlauf, je Form (jüngste zuletzt): Wiederholung = alle Auftritte des Worts an diesem Lerntag;
 * neues Wort = `intro` (Einführung samt Auswahl), `gap_hint` (Schritt A samt Wiederkehr) und `gap` (letzter freier Abruf).
 */
export function paceObs(tuples: readonly VlogTuple[]): Map<Form, number[]> {
  // Sofort gewusste Wörter (Note „Leicht“ an einem Lernschritt gibt es nur dort) sagen nichts über die Dauer einer Wiederholung.
  const log = tuples.filter((tp) => (tp[11] & (FLAG.ext | FLAG.mig)) === 0 && !(tp[4] === 4 && (tp[11] & FLAG.step) !== 0) && tp[3] !== 'transfer' && tp[3] !== 'own').sort((a, b) => a[0] - b[0]);
  const costs = cardCosts(log);
  type Seen = { form: Form | null; fresh: boolean; intro: number; a: number; ms: number };
  const byWord = new Map<string, Seen>();
  log.forEach((tp, i) => {
    const key = `${dayKey(tp[0])}|${tp[1]}`;
    const x = byWord.get(key) ?? byWord.set(key, { form: null, fresh: false, intro: 0, a: 0, ms: 0 }).get(key)!;
    const ms = costs[i] as number;
    if (tp[3] === 'intro') x.fresh = true;
    if (tp[3] === 'intro' || tp[3] === 'choice') x.intro += ms;
    else if (x.fresh && tp[4] === 0) x.a += ms;
    else {
      if (x.form === null && tp[4] > 0) x.form = tp[3];
      x.ms += ms;
    }
  });
  const obs = new Map<Form, number[]>();
  const add = (f: Form, ms: number) => {
    if (ms > 0) (obs.get(f) ?? obs.set(f, []).get(f)!).push(ms);
  };
  for (const x of byWord.values()) {
    if (x.fresh) {
      add('intro', x.intro);
      add('gap_hint', x.a);
    }
    if (x.form !== null) add(x.form, x.ms);
  }
  return obs;
}

/**
 * Planungszeiten aus dem Verlauf: je Form der Mittelwert der jüngsten {@link PACE_WINDOW} Beobachtungen, abgesichert mit dem Startwert
 * (Gewicht {@link PACE_PRIOR_N}). Der Startwert selbst folgt dem gemessenen Gesamttempo. `null` = kein Verlauf.
 */
export function paceFromLog(tuples: readonly VlogTuple[]): { med: FormStats; n: Partial<Record<Form, number>> } | null {
  const obs = paceObs(tuples);
  if (!obs.size) return null;
  let got = 0;
  let base = 0;
  let count = 0;
  const win = [...obs].map(([f, xs]) => [f, xs.slice(-PACE_WINDOW)] as const);
  for (const [f, xs] of win) {
    got += xs.reduce((a, b) => a + b, 0);
    base += DEFAULT_FORM_MS[f] * xs.length;
    count += xs.length;
  }
  const w = count / (count + PACE_PRIOR_N);
  const factor = Math.min(PLAN_MAX_FACTOR, w * (got / base) + (1 - w) * PLAN_START_FACTOR);
  const med: FormStats = {};
  const n: Partial<Record<Form, number>> = {};
  for (const [f, xs] of win) {
    const prior = DEFAULT_FORM_MS[f] * factor;
    med[f] = clamp((prior * PACE_PRIOR_N + xs.reduce((a, b) => a + b, 0)) / (PACE_PRIOR_N + xs.length));
    n[f] = xs.length;
  }
  return { med, n };
}

/**
 * Zeitdeckel (Wahl „A“): Ist die Wörter-Zeit um, endet die Pflichtrunde. Der eingefrorene Plan behält nur, was heute erledigt ist – so sagen
 * Heute und Zähler „erledigt“ (Kap. 2 Nr. 2). Der Rest kommt morgen (die gefährdetsten zuerst, wie beim kurzen Tag). `null` = nichts wegzunehmen.
 */
export function capPlanToDone<E extends readonly [string, string, string]>(plan: readonly E[], isDone: (e: E) => boolean): { kept: E[]; dropped: number } | null {
  const kept = plan.filter(isDone);
  if (kept.length >= plan.length) return null;
  return { kept, dropped: plan.length - kept.length };
}
