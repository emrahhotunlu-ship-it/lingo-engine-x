import type { TeacherCorrection, TeacherItem, TeacherWord } from '../teacher/store';

// Stunden-Runde (Offensive O5, 23.12.2026): aus Lehrer-Feedback oder Mitschrift einer Stunde werden interaktive Aufgaben.
// Alles hängt an einem Eintrag in `teacher/<Monat>`; die Zusatzfelder sind freiwillig, alte Einträge (bis v133) bleiben gültig und übbar.

/** Lücke aus einer Übung der Lehrkraft (Satz steht so im eingefügten Text). `ai`: die Lösung stammt von Claude, nicht aus dem Text. */
export type LessonGap = { s: string; a: string; accept: string[]; de: string; why: string; ai?: boolean; /** Auswahl der Lehrkraft zu genau dieser Lücke („effect / affect“). */ opts?: string[]; /** Vorgegebenes Wort in Klammern („She ___ (work) here“): die Form ist gesucht. */ base?: string };
/** Eigene Antwort: Hausaufgabe, Gesprächsfrage oder Übungsidee, als EINE antippbare Schreibaufgabe. `target` = Wendung, die vorkommen soll (oder leer). */
export type LessonOwn = { q: string; de: string; target: string; /** Fassung der Lehrkraft zu einem Satz, der natürlicher klingen soll (`from` = Ausgangssatz); steht nach dem Prüfen immer da. */ model?: { from: string; text: string; why: string } };

export const ERROR_TYPES = ['tense', 'preposition', 'article', 'plural', 'word_order', 'verb_form', 'word_choice', 'other'] as const;
export type ErrorType = (typeof ERROR_TYPES)[number];

/** Auswertung des Sprechens (nur bei einer Mitschrift). Alle Zahlen zählt die App selbst, jede Aussage hat ein Zitat aus der Mitschrift. */
export type LessonTalk = {
  /** Wörter von Emrah und von der anderen Seite. */
  own: number;
  other: number;
  /** Zahl der gefundenen Fehler je Art (nur belegte). */
  types: Partial<Record<ErrorType, number>>;
  /** Die Liste war voll: die Zahlen sind eine Untergrenze und werden nicht verglichen. */
  full?: boolean;
  /** Mitschrift war zu lang; ausgewertet wurde nur der Anfang. */
  cut?: boolean;
  /** Gelungene Stellen mit Zitat. */
  good: Array<{ quote: string; why: string }>;
  /** C1-Fassungen eigener Sätze. */
  up: Array<{ quote: string; say: string; why: string }>;
};

export type LessonCorrection = TeacherCorrection & {
  /** Woran sich ein wiederkehrender Fehler erkennen lässt („depend on“). */
  key?: string;
  /** Der falsche Satz steht wörtlich im Text; sonst ist er ein Beispiel zur Notiz der Lehrkraft. */
  said?: boolean;
  type?: ErrorType;
  /** Kein Fehler, nur eine natürlichere Fassung der Lehrkraft: wird frei umformuliert (nie als Fehler abgefragt, gespeichert oder gezählt). */
  style?: boolean;
};
export type LessonWord = TeacherWord & { exDe?: string };

export type Lesson = Omit<TeacherItem, 'corrections' | 'words'> & {
  corrections: LessonCorrection[];
  words: LessonWord[];
  gaps?: LessonGap[];
  own?: LessonOwn[];
  topics?: string[];
  talk?: LessonTalk;
  /** Geübte Aufgaben der Runde: Kennung → 1 richtig, 0 noch offen. */
  done?: Record<string, number>;
};
