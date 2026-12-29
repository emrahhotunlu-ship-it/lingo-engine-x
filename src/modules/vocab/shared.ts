// Wörter-Modul, Tür nach innen (docs/umbau/vokabeln/plan.md §2.1): die EINZIGE Datei im Modul, die aus dem Rest der App importiert.
// Erlaubnisliste in tests/unit/vocab/isolation.test.ts. Kein Import aus src/domain/srs: das Modul ist neu, keine Reparatur am Alten.

export { addDays, dayKey, dayStartOf, daysBetween, isDayKey, learningDayEnd, learningDayStart, DAY_START_HOUR } from '../../domain/date';
export type { Writer, TransformOp } from '../../data/writer';
export { logError, logWarn } from '../../platform/diagnostics';
// V2: britische Schreibweise ist in Emrahs Eingaben richtig (A7, Tippfehler-Regel (h)); dieselbe Liste wie im Rest der App.
export { britishSpelling, toUSText } from '../../domain/text/british';
// UX-Neuanfang C (02.11.2026): Die Wörter-Zeit kommt aus dem Tagesziel (eine Quelle für Heute, Runde und Einstellungen). Rein.
export { dayMinutes } from '../../domain/plan/dayMinutes';
export { normGoalMin } from '../../domain/progress/settings';
// V3: Grundformen einer Wortform (*brought* → *bring*), um die Lücke im Satz zu finden (domain/card.ts). Rein, dieselbe Liste wie im Rest der App.
export { lemmaCandidates } from '../../domain/text/lemma';
// Großpaket T (07.11.2026): Übungssätze mit Lücke/Verb-Hinweis sind nie ein Wort-Satz (rein).
export { isDrillSentence } from '../../domain/text/drillSentence';
// V4 (Großpaket A Schritt 5): Bausteine der drei Claude-Vorlagen (prompts/): Kopfzeile, Kürzen, Sprachtreue, tolerantes Lesen,
// Nachprüfung der korrigierten Fassung (britisch → US, Selbstprüfung). Nur reine Funktionen und Typen; der Aufruf selbst (KI-Tor) kommt von außen.
export { block, clip, fenced, header, langName } from '../../prompts/common';
export type { PromptTemplate, UiLang } from '../../prompts/types';
export { clipped } from '../../prompts/tolerant';
export { correctionRules, withFixedGate } from '../../prompts/fixedGate';
export { isWrongLang } from '../../domain/lang/detect';
export { FALSE_FRIEND_NOTE, falseFriendLines } from '../../content/falseFriends';
// Großpaket A S7 (V5): Rohdaten der Quellen neuer Wörter, nur per dynamischem Import (schwer; nie in der Einstiegsdatei). Wort-Atlas als Text
// wie im Atlas selbst (`domain/atlas/atlas.ts`, ohne dessen Kartencode aus domain/srs), Wortpartner-Charge als JSON. Lizenzen: content/LICENSE-wordlists.md.
export const loadAtlasText = (): Promise<string> => import('../../content/atlas/atlas.json?raw').then((m: { default: string }) => m.default);
/** Großpaket WT: geprüfte Wortkarten (Business Service List, Lehrer-geprüft), `src/content/wt/bsl.json`. */
export const loadWtBank = (): Promise<unknown> => import('../../content/wt/bsl.json').then((m: { default: unknown }) => m.default);
export const loadColCharge = (): Promise<unknown> => import('../../content/col/charge1.json').then((m: { default: unknown }) => m.default);
/**
 * Alltagswörter bis B2 (Emrah 28.12.2026): kleines Verzeichnis (Anzahl je Portion und Niveau) und die Portionen selbst, je eine eigene Teil-Datei.
 * Eine neue Portion (`alltag-2.json` …) wird von selbst gefunden; danach `node scripts/alltag-index.mjs`.
 */
export { default as ALLTAG_INDEX } from '../../content/wt/alltag-index.json';
/** Alle Stichwörter der Liste, kurz (`[r, w, p, d, lvl]`), nur für die Karte „Alltagswörter“. */
export const loadAlltagHeads = (): Promise<unknown> => import('../../content/wt/alltag-koepfe.json').then((m: { default: unknown }) => m.default);
const alltagFiles = import.meta.glob<{ default: unknown }>(['../../content/wt/alltag.json', '../../content/wt/alltag-[0-9]*.json']);
export const loadAlltagFile = async (file: string): Promise<unknown> => {
  const load = alltagFiles[`../../content/wt/${file}.json`];
  if (!load) throw new Error(`Portion fehlt: ${file}`);
  return (await load()).default;
};
