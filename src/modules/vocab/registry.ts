// Wörter-Modul, Tür 2 (wie modules/read/registry.ts): nur, was die Datenschicht zur Registrierung braucht. Leicht (nur zod-Schemas),
// damit die Einstiegsdatei keinen Planer-Code lädt (plan.md §2.1 Ladezeit).
//  - `vlogSchema`, `vmodSchema`: Schemas der Sammlungen `vlog` und `vmod` für COLLECTIONS (src/data/paths.ts) → Sicherung, Export, Zählung.
//  - `VMOD_DAY_PATH`: das eingefrorene Tagesdokument, das `transform` per `replace` ersetzen darf (src/data/writer.ts, REPLACEABLE).

export { vlogSchema, vmodSchema } from './data/schemas';
export const VMOD_DAY_PATH = 'vmod/day';
export const VOCAB_LOCK_PATH = 'vmod/lock';
/** Großpaket A S5c: Alltags-Lage und „Später prüfen lassen“ (`vmodUseWriteSchema`). */
export const VMOD_USE_PATH = 'vmod/use';
/** Emrah 07.11.2026 (Tageszeit): echte Planungszeit je Form (`vmodPaceWriteSchema`). */
export const VMOD_PACE_PATH = 'vmod/pace';
// V3 Schritt 1: `vlog` ist träge; Verzeichnis `vmod/ix`, Zählung und Suchliste für die Sicherung.
export { VLOG_INDEX_PATH, vlogIdsOf, vlogDocCountOf, vlogProbeIds, nextVlogPart, vlogPath, vlogIdOfPath } from './domain/vlogIndex';
/** Großpaket A S7c: Einstufung (Grenze in der Häufigkeitsliste, gekonnte Stichwörter). */
export const VMOD_PLACE_PATH = 'vmod/place';
/** Politur P2 (E3): Tempo neuer Wörter des Lerntags mit Grund (`vmodTempoWriteSchema`, data/tempo.ts). */
export const VMOD_TEMPO_PATH = 'vmod/tempo';
/** Wörter-Pflege (Emrah 25.11.2026): Aufträge der wöchentlichen Lehrer-Routine (korrigieren, zusammenführen, verknüpfen, Wortfamilie; data/care.ts). */
export const VMOD_CARE_PATH = 'vmod/care';
/** Polierrunde 2 Q1: Karten-Gesundheit – was die Kartenprüfung in den Runden als auffällig erkennt (`vmodHealthWriteSchema`, data/health.ts). */
export const VMOD_HEALTH_PATH = 'vmod/health';
