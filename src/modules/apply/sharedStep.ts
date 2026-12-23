// Modul Anwenden, dritte Tür nach außen (Offensive O4, 23.12.2026): alles, was nur die nachgeladenen Bildschirme brauchen. Getrennt von sharedUi.ts, weil
// index.ts (früh geladen) jene Datei einbindet – die Grammatik-Aufgabe gehört nicht in die Einstiegsdatei. Nur Durchreichen, keine Logik.
export { GrammarItem } from '../../features/grammar/GrammarItem';
export { saveUnclear, wasUnclear } from '../../features/grammar/unclear';
export { learnRecorder } from '../../features/progress/persist';
export { recordFlag } from '../../features/tutor/flagLog';
export { saveLadder } from '../../features/apply/bridgeStore';
export { useCapabilities } from '../../platform/capabilities';
export { defineCheck, dismissCheck, retryCheck, submitCheck, useChecks, useCheckText } from '../../ai/checks';
export type { CheckItem } from '../../ai/checks';
export { readPartial } from '../../ai/partial';
export { useTouchTyping } from '../../features/grammar/useTouchTyping';
export { KeyboardRoom } from '../../features/grammar/KeyboardRoom';
