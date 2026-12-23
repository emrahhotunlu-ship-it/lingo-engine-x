import { addDays, daysBetween } from '../../date';
import { vacationDays } from '../../streak';
import { weekDays } from '../weekly';

// Paket O6: Wochenziel in Lerntagen. Ein Lerntag = Pflicht erledigt ODER mindestens 10 Minuten gelernt. Verpasste Tage heißen „frei“, nie „verpasst“.
// Die Serie (`domain/streak.ts`) bleibt unverändert; sie wird hier weder gelesen noch geschrieben.

type Doc = Readonly<Record<string, unknown>>;
const obj = (v: unknown): Doc => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Doc) : {});

export const WEEK_TARGET = 5;
export const WEEK_TARGETS = [3, 4, 5, 6, 7] as const;
/** Ab so vielen Minuten zählt ein Tag auch ohne erledigte Pflicht. */
export const LEARN_DAY_MIN = 10;

/** `app/profile.wz` (Lerntage je Woche, 3 bis 7); fehlt oder ungültig → 5. */
export function weekTarget(profile: unknown): number {
  const v = obj(profile).wz;
  return (WEEK_TARGETS as readonly unknown[]).includes(v) ? (v as number) : WEEK_TARGET;
}

export function isLearnDay(profile: unknown, day: string): boolean {
  const p = obj(profile);
  const done = obj(p.pflicht)[day];
  if (done !== undefined && done !== null && done !== false && done !== 0) return true;
  const min = obj(p.minutes)[day];
  return typeof min === 'number' && Number.isFinite(min) && min >= LEARN_DAY_MIN;
}

/** `learned` · `today` (heute, noch kein Lerntag) · `free` (vergangen, nicht gelernt) · `pause` (eingetragene Pause) · `ahead` (kommt noch). */
export type LearnDayState = 'learned' | 'today' | 'free' | 'pause' | 'ahead';
export type LearnDay = { day: string; state: LearnDayState; today: boolean };

export type LearnWeek = {
  /** `JJJJ-Www`. */
  w: string;
  days: LearnDay[];
  done: number;
  /** Ziel, bei einer Pause höchstens so viele Tage, wie die Woche noch hat. */
  goal: number;
  reached: boolean;
  /** Noch erreichbar (heute und kommende Tage eingerechnet)? */
  possible: boolean;
};

/** Die Woche (Mo bis So), in der `day` liegt, aus Sicht von `today`. */
export function learnWeek(profile: unknown, day: string, today: string): LearnWeek {
  const { w, days: list } = weekDays(day);
  const pause = vacationDays(obj(profile).vac);
  const days = list.map((d): LearnDay => {
    const state: LearnDayState = isLearnDay(profile, d) ? 'learned' : pause.has(d) ? 'pause' : d > today ? 'ahead' : d === today ? 'today' : 'free';
    return { day: d, state, today: d === today };
  });
  const done = days.filter((d) => d.state === 'learned').length;
  const paused = days.filter((d) => d.state === 'pause').length;
  const goal = Math.min(weekTarget(profile), 7 - paused);
  const left = days.filter((d) => d.state === 'ahead' || d.state === 'today').length;
  return { w, days, done, goal, reached: goal > 0 && done >= goal, possible: done + left >= goal };
}

/** Die Woche des Rückblicks: am Sonntag die laufende, sonst die letzte abgeschlossene. */
export function reviewDay(today: string): string {
  const { days } = weekDays(today);
  return days[6] === today ? today : addDays(days[0]!, -1);
}

/** Patch für `recordProfileFields`: nur `wz`, nur bei Änderung, nur gültige Werte. */
export function weekTargetPatch(cur: unknown, n: number): { wz: number } | null {
  if (!(WEEK_TARGETS as readonly number[]).includes(n) || weekTarget(cur) === n) return null;
  return { wz: n };
}

export const daysAgo = (day: string, today: string): number => daysBetween(day, today);
