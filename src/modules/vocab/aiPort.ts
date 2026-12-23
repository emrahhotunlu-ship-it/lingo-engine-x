import type { PromptTemplate } from './shared';

// Großpaket A S5c-3: Anschluss des Wörter-Moduls an Claude. Das Modul kennt das KI-Tor (src/ai) nicht (Isolation); der Bereich Wörter
// (src/areas/wortschatz.tsx) reicht es in dieser Form herein. Eigene Datei ohne Oberfläche, damit api.ts den Typ weitergeben darf.

/** Eine abgegebene Prüfung (Ablage in src/ai/checks.ts). */
export type LateItem = {
  id: string;
  kind: string;
  state: 'open' | 'done' | 'failed';
  meta: Readonly<Record<string, unknown>>;
  data?: unknown;
  booked?: boolean;
  /** Gesehen, aber noch nicht gebucht: nicht mehr zeigen. */
  gone?: boolean;
  error?: string;
};

/** Prüfen, ohne zu warten (Offensive O8): abgeben, weiterlernen; das Ergebnis überlebt Bildschirmwechsel und Neuladen. */
export type VocabLate = {
  /** Art anmelden; `done` bucht (wiederholbar) und wirft, wenn es nicht geklappt hat. */
  define: <V, O>(def: { kind: string; template: PromptTemplate<V, O>; done: (o: { id: string; meta: Readonly<Record<string, unknown>>; data: O }) => Promise<void> }) => void;
  submit: (kind: string, vars: unknown, meta: Readonly<Record<string, unknown>>) => string;
  /** Alle Abgaben (stabile Liste, neu nur bei Änderung). */
  items: () => readonly LateItem[];
  /** Fertige Felder der noch laufenden Antwort (nur Anzeige). */
  partial: (id: string) => Record<string, unknown>;
  subscribe: (fn: () => void) => () => void;
  retry: (id: string) => void;
  dismiss: (id: string) => void;
};

/** KI-Tor von außen: `ask` liefert die geprüfte Antwort der Vorlage oder wirft; `fail` ordnet den Fehler ein; `ready` = Claude nutzbar. */
export type VocabAi = {
  ready(): boolean;
  ask<V, O>(template: PromptTemplate<V, O>, vars: V, signal: AbortSignal): Promise<O>;
  /** Hintergrund (Budget der Vorlage, still, nie ein Dialog): fehlt = keine Hintergrundaufrufe (Großpaket W2, Wort-Wissen). */
  bg?<V, O>(template: PromptTemplate<V, O>, vars: V, signal: AbortSignal): Promise<O>;
  /** abgebrochen · Claude nicht nutzbar (Muster und Selbstvergleich) · „Erneut versuchen“ mit Text-Schlüssel (`null` = allgemeiner Text). */
  fail(err: unknown): { kind: 'cancelled' | 'noai' | 'retry'; key: string | null };
  /** Eigenen Satz abgeben und weiterlernen; fehlt = die Karte wartet auf das Ergebnis. */
  late?: VocabLate;
};
