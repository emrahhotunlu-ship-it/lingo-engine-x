import type { AiPriority, ModelTier } from './types';

// Tempo je Anfrage (Offensive O2, 23.12.2026). Neu seit Laufzeit-Vertrag 0.2.111 (contract/0.2.111/sample.d.ts): `effort` bestimmt, wie lange Claude vor dem ersten
// Wort nachdenkt, `fast: false` bittet um normales Tempo, wo niemand wartet. Der alte Stand 0.2.49 übergeht unbekannte Optionen („Members this
// runtime does not know are ignored“) – derselbe Aufruf läuft also mit beiden Ständen.
// Eine Stelle für alle Vorlagen, damit Tempo und Güte zusammen geprüft werden (Vergleich alt/neu: docs/umbau/offensive/wartezeiten.md).

export type Effort = 'low' | 'medium' | 'high';
export type SpeedOptions = { effort?: Effort; fast?: false };

/**
 * Vorlagen mit eigenem Denkaufwand – bewusst leer. Blindvergleich 23.12.2026 (english-teacher, 28 Satzprüfungen und Wortkarten): `low` war 2-mal
 * besser, 7-mal schlechter, sonst gleich, und in der Messung nicht schneller. Einschalten erst, wenn die Probe-Seite auf Emrahs Gerät einen
 * deutlichen Gewinn zeigt und die Güte erneut geprüft ist.
 */
const EFFORT: Readonly<Record<string, Effort>> = {};

export function speedOf(id: string, tier: ModelTier, priority: AiPriority = 'user', table: Readonly<Record<string, Effort>> = EFFORT): SpeedOptions {
  if (priority === 'background') return { fast: false };
  const effort = table[id];
  // `quick` denkt laut Vertrag nicht vor: kein `effort`.
  return effort && tier !== 'quick' ? { effort } : {};
}
