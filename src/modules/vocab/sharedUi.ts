// Wörter-Modul V3 (v3-bau.md §5): zweite Tür nach außen, nur für die Oberfläche (Lernkarte, Band, Runde).
// Getrennt von shared.ts, damit `registry.ts` (von src/data/paths.ts und src/i18n geladen) Oberfläche, Texte und Datenzugang nicht mit
// hereinzieht (sonst entstünde eine Import-Schleife i18n → registry → i18n bzw. data/paths → registry → … → data/paths). Darum importiert
// NIE eine Datei, die von registry.ts oder api.ts statisch erreichbar ist, aus sharedUi.ts (tests/unit/vocab/isolation.test.ts hält das fest).
// Nur Durchreichen, keine Logik; die Erlaubnisliste prüft ebenfalls tests/unit/vocab/isolation.test.ts.

// Rahmen: Bereich, Navigation
export type { ScreenProps } from '../../app/registry';
export { useNav } from '../../app/nav';

// Texte
export { useT } from '../../i18n';
export type { MessageKey } from '../../i18n';

// Bausteine der Übungsseite
export { ExerciseShell, SentenceInput, useSettled } from '../../ui/exercise';
export { TutorButton } from '../../ui/exercise/TutorButton';
// Lernkarte eines neuen Worts (Emrah 28.12.2026): Schnellfragen an Claude.
export { ClaudeAskBox } from '../../ui/exercise/ClaudeAskBox';
// Live-Kommentar 24.11.2026: Satz auf Deutsch in der Rückmeldung (gespeichert sofort, sonst „Auf Deutsch“ auf Tipp über das KI-Tor).
export { SentenceDe } from '../../ui/exercise/SentenceDe';
export { companionOpenedSince } from '../../features/companion/store';
export { PrimaryAction } from '../../ui/ActionBar';
export type { ShellAction, ShellFeedback, ShellSecondary, ShellStatus } from '../../ui/exercise';
export { Button } from '../../ui/Button';
export { Skeleton } from '../../ui/Skeleton';
export { Icon } from '../../ui/Icon';
export { toast } from '../../ui/Toast';
export { keepHyphens } from '../../ui/keepHyphens';
// Übersicht und Einstellungen Wörter (Großpaket A S6): Auswahl als Radiogruppe.
export { Segmented } from '../../ui/Segmented';
export { Disclosure } from '../../ui/Disclosure';
export { Switch } from '../../ui/Switch';
// Anki-Modus (S6b-3): Nochmal · Schwer · Gut · Leicht in der Aktionsleiste.
export { GradeButtons } from '../../ui/GradeButtons';
// Großpaket B3: Reiter Wörter im neuen Aussehen (Bausteine der Vorschau).
export { VButton, VCard, VChip, VRow } from '../../ui/v';

// Lücke, antippbarer Text, Eingabe
export { EnglishText } from '../../engine/EnglishText';
// Einstufungstest (S7c): vier Bedeutungen zur Wahl, ohne Rückmeldung je Wort.
export { Choices } from '../../engine/Choices';
export { KineticGap } from '../../engine/KineticGap';
export type { GapState } from '../../engine/KineticGap';
export { tapLeadMs, useHiddenInput } from '../../engine/HiddenInput';
export { useHotkeys } from '../../engine/useHotkeys';
export { MicButton } from '../../engine/MicButton';
export { lookupOpenMs } from '../../engine/wordTap';
export { maskOf } from '../../domain/answer/mask';

// Wörterbuch (Auswertung „ist das ein Wort?“, Bedeutung des getippten Worts)
export { dictLookup, isDictWord } from '../../domain/lexicon/dict';
// Wort-Seite (Großpaket A S6): Lautschrift und Vorlesen (Wort und Satz, normal und langsam).
export { ipaOf } from '../../domain/lexicon/pron';
export { planSpeech, planSpeechWanted, speak, stopSpeech, useSpeakWaiting, useSpeech } from '../../platform/speech';
export { usePrefetchSpeech } from '../../engine/usePrefetchSpeech';
export { SpeakButton } from '../../engine/SpeakButton';
// „Satz vor dem Prüfen anhören“ (S6b-3): die Lücke als kurzer Ton.
export { playGapTone, primeGapTone } from '../../platform/sound';
// „Nach der Antwort vorlesen“ als Punkt im Menü „…“ der Übungsleiste (Emrah 29.12.2026).
export { setBandSay } from '../../ui/exercise/bandStore';
// Uhr der App (alle 30 s, Tageswechsel 04:00): Zeit im Zeichnen nur über sie, nie `Date.now()`.
export { useClock } from '../../app/clock';

// Daten: Live-Ansicht, der eine Schreibpfad, Einzel-Lesen, Browser-Speicher (nur Entwurf und Gerätekennung)
export { liveReady, useLive } from '../../data/live';
export { getWriter } from '../../data';
export { readDoc } from '../../data/reads';
export { getDb } from '../../platform/capabilities';
// Großpaket T (07.11.2026): Touch oder Tastatur – am Touch-Gerät öffnet sich kein Feld von selbst (Tastatur nur auf Tipp).
export { inputProfile, useInputProfile } from '../../platform/input';
export { local } from '../../platform/storage';
