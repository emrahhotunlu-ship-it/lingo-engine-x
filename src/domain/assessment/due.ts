import { addDays } from '../date';
import type { AssessRead } from './types';

// Wann wird neu eingeschätzt? Rein; die Auslöser sind Handlungen (Mein Stand öffnen, Pflicht erledigt), nie ein Timer (contract/sample.d.ts, Plan W1).
// Paket O6 (23.12.2026): fester Rhythmus statt „alle 3 Tage oder alle 300 Antworten“. Termine sind der 1. und der 15. des Monats. Geschätzt wird beim
// ersten Öffnen ab dem Termin, wenn seit der letzten Einschätzung genug neue Antworten da sind (sonst sagt sie nur dasselbe noch einmal).

export type DueReason = 'none' | 'lang' | 'date' | 'first';

export const FIRST_MIN_ANSWERS = 100;
/** So viele neue Antworten braucht eine neue Einschätzung mindestens. */
export const NEW_ANSWERS_MIN = 40;

/** Der jüngste Termin (1. oder 15.) am oder vor `day`. */
export const lastAssessDay = (day: string): string => `${day.slice(0, 8)}${day.slice(8) >= '15' ? '15' : '01'}`;

/** Der nächste Termin nach heute; ist der laufende noch offen (nicht eingeschätzt), gilt heute. */
export function nextAssessDay(today: string, a: Pick<AssessRead, 'd'> | null): string {
  if (a?.d && a.d < lastAssessDay(today)) return today;
  if (today.slice(8) < '15') return `${today.slice(0, 8)}15`;
  return `${addDays(`${today.slice(0, 8)}28`, 4).slice(0, 8)}01`;
}

export function assessDue(i: {
  assess: AssessRead | null;
  uiLang: 'de' | 'en';
  today: string;
  profileAnswers: number;
  lastAutoDay: string | null;
}): DueReason {
  if (i.lastAutoDay === i.today) return 'none';
  const a = i.assess;
  if (!a) return i.profileAnswers >= FIRST_MIN_ANSWERS ? 'first' : 'none';
  if (a.lang !== i.uiLang) return 'lang';
  if (a.d === i.today) return 'none';
  // Einschätzung der alten App (ohne Verlauf): einmal in der neuen Form.
  if (!a.d || !a.hist.length) return 'first';
  if (a.d < lastAssessDay(i.today) && i.profileAnswers - a.answers >= NEW_ANSWERS_MIN) return 'date';
  return 'none';
}
