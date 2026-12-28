import { z } from 'zod';

// zod-Schemas für jeden Dokumentpfad der bestehenden Datenbank (Kap. 9, Regel 6).
// Grundlage: docs/datenstruktur.json (Anhang B) und docs/altapp-analyse.md.
//
// Regeln:
// - Jedes Objekt ist `looseObject`: unbekannte Felder bleiben beim Lesen erhalten.
// - Felder sind optional und dürfen `null` sein: echte Altdaten sind lückenhaft, und ein
//   zu strenges Schema würde gültige Dokumente als kaputt melden. Geprüft wird der Typ,
//   sobald ein Wert da ist.
// - Pflicht ist nur, was ein Dokument erst sinnvoll macht (z. B. `word` einer Vokabel).

const str = z.string().nullish();
const num = z.number().nullish();
const bool = z.boolean().nullish();
const strArr = z.array(z.string()).nullish();
const numMap = z.record(z.string(), z.number().nullish()).nullish();
const looseArr = z.array(z.looseObject({})).nullish();
/** Beliebiger Wert oder fehlend. Achtung zod 4: `z.unknown()` allein macht das Feld zur Pflicht. */
const loose = z.unknown().optional();

// ---------------------------------------------------------------- app/*

export const assessDataSchema = z.looseObject({
  level: str,
  cefr: str,
  levelWhy: str,
  trend: str,
  trendWhy: str,
  today: str,
  c1gap: strArr,
  // `ev`: Beleg-Kennungen (neu ab Phase 6, Plan E3); die alte App schreibt sie nicht.
  strengths: z.array(z.looseObject({ title: str, why: str, ev: strArr })).nullish(),
  blockers: z.array(z.looseObject({ title: str, why: str, fix: str, action: str, ev: strArr })).nullish(),
  dims: z.array(z.looseObject({ id: str, level: str, confidence: str, why: str })).nullish(),
  // `channels`: Kanäle des Tagesplans, auf die der Fokus wirkt (Phase 6, Plan §4.6).
  focus: z.looseObject({ title: str, why: str, action: str, days: num, channels: strArr }).nullish(),
  // Neu (Lernplattform 3.0 P45, assess@4): C1-Urteil in Worten `{status, why, missing: [{crit, title}], ev}`, tolerant.
  c1: z.looseObject({ status: str, why: str, missing: looseArr, ev: strArr }).nullish(),
});

/** Die alte App schreibt eine Hülle `{d, t, lang, answers, writings, data}`, Anhang B zeigt den Inhalt flach. */
export const assessSchema = assessDataSchema.extend({
  d: str,
  t: num,
  lang: str,
  // Typ in Anhang B und in der Analyse nicht belegt – tolerant lesen.
  answers: loose,
  writings: loose,
  data: assessDataSchema.nullish(),
  // Neu ab Phase 6 (Plan §4.1), alles tolerant: Version, Vorlage, antwortende Stufe, Belegzählung,
  // Verlauf (≤ 60) und die Tagessperre des automatischen Laufs `run {d, t, by}`.
  v: num,
  pv: str,
  tier: str,
  basis: z.looseObject({}).nullish(),
  hist: looseArr,
  run: z.looseObject({ d: str, t: num, by: str }).nullish(),
});

/** Neu ab Phase 6 (Plan §6.2): Wochenberichte `{items: [{w, lang, t, pv, facts, text}]}`, höchstens 26. */
/** Neu (Lernberatung 27.09., V2): Reparatur-Sätze – eigene falsche Sätze aus freiem Formulieren. */
/** Neu (03.10.2026, Lernpfad): Stufe je Aufgabenart `{v, k: {<art>: {l, w, n, ch}}}`, tolerant gelesen. */
export const levelsSchema = z.looseObject({ v: num, k: z.record(z.string(), z.unknown()).nullish() });

export const repairSchema = z.looseObject({
  items: z
    .array(z.looseObject({ id: str, wrong: str, right: str, why: str, src: str, ctx: str, t: num, box: num, due: num, done: bool, last: num, fix: strArr, pat: str, unclear: num, held: z.looseObject({ r: str, d: str, t: num }).nullish() }))
    .nullish(),
});

/**
 * Neu (Lernberatung 27.09., V3): persönliche „Deutsch-Fallen“ `{d, t, lang, pv, items, history}`,
 * höchstens 8 Muster und 26 Wochen Verlauf (gekappt beim Schreiben). Alles tolerant.
 */
export const patternsSchema = z.looseObject({
  d: str,
  t: num,
  lang: str,
  pv: str,
  items: z
    .array(
      z.looseObject({
        id: str,
        title_de: str,
        title_en: str,
        rule: str,
        examples: z.array(z.looseObject({ wrong: str, right: str })).nullish(),
        count: num,
        keys: strArr,
        tasks: strArr,
      }),
    )
    .nullish(),
  history: z.array(z.looseObject({ w: str, counts: numMap })).nullish(),
  /**
   * Neu (Lernplattform 3.0 P49, nur ergänzend): Protokoll der Wochen-Diagnose, höchstens 12 Einträge
   * `{w, t, st: 'pending' | 'done', dev, pv, lang, rep, out, bad?}` (Beanspruchung und Ergebnis, `domain/tutor/diag.ts`).
   */
  diag: z
    .array(z.looseObject({ w: str, t: num, st: str, dev: str, pv: str, lang: str, rep: num, out: loose, bad: loose }))
    .nullish(),
});

export const weeklySchema = z.looseObject({
  items: z.array(z.looseObject({ w: str, lang: str, t: num, pv: str, facts: loose, text: z.looseObject({}).nullish() })).nullish(),
});

/** Neu ab Phase 7 (Plan §12.3): ausgelagerte Kalenderjahre des Profils `archive/profile-<JJJJ>`. */
export const archiveSchema = z.looseObject({
  v: num,
  year: num,
  from: str,
  t: num,
  days: numMap,
  xpDays: numMap,
  minutes: numMap,
  act: z.record(z.string(), z.record(z.string(), z.number().nullish()).nullish()).nullish(),
  pflicht: z.record(z.string(), z.unknown()).nullish(),
});

// S1-DIKTAT (Relaunch Stufe 1 P7, docs/relaunch/stufe1-plan.md §7.2): Ergebnis der Laptop-Diktat-Probe je Betriebssystem.
// `app/profile.dk = { v: 1, mac?: { ok, t, sig }, win?: { ok, t, sig } }`, kleiner als 200 Byte; `sig` = Betriebssystem und Browser
// („macos-chrome“), nie eine Gerätekennung. Im Profil tolerant gelesen (ein kaputtes `dk` sperrt nie das Profil), streng über `dkSchema`.
const dkOsSchema = z.looseObject({ ok: z.boolean(), t: z.number(), sig: z.string().regex(/^[a-z-]{1,24}$/) });
export const dkSchema = z.looseObject({ v: z.literal(1), mac: dkOsSchema.optional(), win: dkOsSchema.optional() });

export const profileSchema = z.looseObject({
  name: str,
  created: str,
  ctx: str,
  /** Neu ab Lernplattform 3.0 (P46, KT T4): Berufsprofil `{v: 1, role, field, who[], sit[], terms[], t}` (≤ 1 KB). `ctx` bleibt unverändert. */
  ctx2: z.looseObject({ v: num, role: str, field: str, who: loose, sit: loose, terms: loose, t: num }).nullish(),
  /** Neu ab Lernplattform 3.0 (P53): Lernzeit `{t: 'HH:MM', cue}` (< 100 Bytes), nur ein Vorschlag (Plan und Serie lesen sie nie); tolerant gelesen. */
  ii: loose,
  /** Neu (Satzbank, 19.10.2026): Freigabe-Schalter `{start, on, checkedAt?, review?: {hard, unclear}}` (< 200 Bytes); tolerant gelesen (`readGate`), damit das Profil nie daran scheitert. */
  sbGate: loose,
  ctxChecked: bool,
  lang: str,
  voice: str,
  rate: num,
  goal: num,
  /** Neu ab Phase 6 (Plan E11): Tagesziel in Minuten (10/15/20/25/30/40, Standard 25). `goal` (XP) bleibt. */
  goalMin: num,
  /** Neu ab Phase 6 (Plan E12): Töne an/aus, Standard aus (Kap. 4.7). */
  sound: bool,
  newPerDay: num,
  /**
   * Neu (Alltag zuerst, Emrah 28.12.2026, nur ergänzend, tolerant gelesen): `newFocus: 'mix'` = neue Wörter alles gemischt (fehlt = Alltag zuerst;
   * bewusst nicht im strengen `vcfg`, damit eine ältere Fassung die Wörter-Einstellungen weiter liest) · `alltag {up: [Listenplatz…]}` = im
   * Alltags-Check gefehlte Wörter, die zuerst drankommen.
   */
  newFocus: loose,
  alltag: loose,
  xp: num,
  answers: num,
  vAnswers: num,
  gAnswers: num,
  autoNext: bool,
  seen15: bool,
  tour11: bool,
  days: numMap,
  xpDays: numMap,
  minutes: numMap,
  act: z.record(z.string(), z.record(z.string(), z.number().nullish()).nullish()).nullish(),
  canDo: z.record(z.string(), z.unknown()).nullish(),
  disc: z.record(z.string(), z.looseObject({ prep: str, take: str, check: str, use: str }).nullish()).nullish(),
  ema: z.record(z.string(), z.number().nullish()).nullish(),
  n: z.record(z.string(), z.number().nullish()).nullish(),
  mix: z.looseObject({ work: num, life: num }).nullish(),
  gen: z.looseObject({ lp: str, wp: str, ar: str }).nullish(),
  theme: z.looseObject({ m: str, p: str, a: str }).nullish(), // a: Akzent lilac (Standard)|graphite, früher iris|amber (Relaunch P1 S1-TOK)
  plan: z
    .looseObject({
      d: str,
      ids: strArr,
      why: z.array(z.array(z.unknown())).nullish(),
      // Neu ab Phase 1 (Plan dieser App, Daten-Entwurf §3.4)
      v: num,
      duty: strArr,
      goal: z.looseObject({ review: num, due: num, new: num, ahead: num, ch: num }).nullish(),
      lesson: str,
      at: num,
    })
    .nullish(),
  /** Neu: Folgenummer des letzten Sammel-Schreibvorgangs je Tab (gegen Doppelzählung); `null` = gekappt (Phase 2 D7). */
  lxSeq: numMap,
  // `lx`: Tagesbild dieser App (Phase 6, Plan §7.4), Definition in domain/progress/history.ts.
  history: z
    .array(z.looseObject({ d: str, o: num, vo: num, gr: num, co: num, re: num, li: num, wr: num, fl: num, vs: num, lx: num, va: num, vu: num, sa: num, su: num, dc: num }))
    .nullish(),
  feed: z.array(z.looseObject({ act: str, t: num, d: z.looseObject({}).nullish() })).nullish(),
  listen: looseArr,
  /**
   * Sprint-Ergebnisse `{t, score, ok, n, avgMs, combo}` (alte App; Phase 2 hängt dieselbe Form an, ≤ 60).
   * Bewusst tolerant gelesen: ein einzelner fremder Eintrag darf nie das ganze Profil ungültig machen.
   */
  sprints: looseArr,
  vtests: looseArr,
  checks: loose,
  /** Neu ab Phase 1: Lerntag → Pflicht erledigt (wahr/1). */
  pflicht: z.record(z.string(), z.unknown()).nullish(),
  /** Neu (Umbau, Abschluss auf Heute): Meilensteine `{fest100: Lerntag, ch2: Lerntag, place: 'Lerntag~' (still gemerkt), fu: …}`, ≤ 30 Schlüssel, nur ergänzend, nie geändert (`domain/plan/dayStats`, P42). */
  ms: z.record(z.string(), z.unknown()).nullish(),
  /** Neu (Lernplattform 3.0 P50, nur ergänzend): Wochenfokus `[{w: 'JJJJ-Www', a: Musterkennung oder '' (die App entscheidet), t}]`, höchstens 12, nie gelöscht. */
  wf: z.array(z.looseObject({ w: str, a: str, t: num })).nullish(),
  /** Neu (Großpaket B10, Urlaub ankündigen, nur ergänzend): `[{from: 'JJJJ-MM-TT', to: 'JJJJ-MM-TT', t, x?: ms}]`, höchstens 24, je ≤ 31 Tage; `x` = aufgehoben (nie gelöscht). Tolerant gelesen (`vacationDays`). */
  vac: loose,
  /** Neu (Großpaket B10, Ruhetag wählen): 1 = Montag … 7 = Sonntag; fehlt = frei. Nur Anzeige auf Heute, die Serienregel liest ihn nie. */
  restDow: loose,
  /** Kurzer Tag (Emrahs Entscheidung 2A, 04.11.2026), additiv: `{ 'JJJJ-MM-TT': 1 }` je Tag mit verkürztem Tagesweg (höchstens zwei je Kalenderwoche). Nur ergänzt, nie gelöscht. */
  kt: loose,
  /** Fokus 2.0 F3 (Anwenden), additiv: Zähler erledigter (voller) Anwenden-Tage `{n, d}` für die Rotation der Disziplin von Schritt 3; `d` = zuletzt gezählter Lerntag. Tolerant gelesen (`readApplyCount`), nie verkleinert. */
  apc: loose,
  dk: loose, // S1-DIKTAT: Diktat-Probe (streng: dkSchema)
});

export const courseSchema = z.looseObject({
  done: z
    .record(
      z.string(),
      // `last`: letzte Wiederholung einer schon erledigten Lektion (Phase 2 §4.7), der erste Abschluss bleibt stehen.
      z.looseObject({ d: str, n: num, ok: num, t: num, last: z.looseObject({ d: str, n: num, ok: num, t: num }).nullish() }).nullish(),
    )
    .nullish(),
  res: z.record(z.string(), z.unknown()).nullish(),
});

export const radarSchema = z.looseObject({
  events: z.array(z.looseObject({ a: str, c: str, g: str, q: str, s: str, t: num })).nullish(),
});

const exerciseItem = z.looseObject({
  type: str,
  topic: str,
  prompt: str,
  answer: str,
  accepted: z.array(z.unknown()).nullish(),
  options: z.array(z.unknown()).nullish(),
  hint_de: str,
  explanation_de: str,
  explanation_en: str,
  src: str,
  /** Neu (Phase 2): Herkunft einer Pool-Aufgabe, z. B. `daily/2026-09-27`. */
  ref: str,
  /** Neu ab Phase 5: feste Kennung einer Aufgabe aus dem Preply-Import (`pi<ms>-t<i>`). */
  id: str,
  /** Neu (Engine-Verdrahtung 19.10.2026): Ziel-Satz einer von Claude erzeugten Aufgabe `{de, en}` (je ≤ 300 Zeichen); tolerant gelesen. */
  goal: z.unknown().optional(),
});

export const poolSchema = z.looseObject({
  items: z.array(exerciseItem).nullish(),
  t: num,
  /** Neu (Phase 2 §4.10): verarbeitete Tagesaufträge `daily/<k>` → Hash, Zeit, Wörter, Aufgaben, offen, ungültig. */
  lxDaily: z.record(z.string(), z.looseObject({ h: num, t: num, w: num, g: num, open: num, bad: num }).nullish()).nullish(),
});

export const chatSchema = z.looseObject({
  // Neu ab Phase 5 (§5.2): je Nachricht t, lang, ctx, stopped; `since` = Beginn des laufenden Gesprächs.
  msgs: z.array(z.looseObject({ role: str, content: str, t: num, lang: str, ctx: str, stopped: bool })).nullish(),
  since: num,
});

export const lookupSchema = z.looseObject({
  items: z
    .record(
      z.string(),
      // Neu, nur ergänzend (Plan §3.10): note_en, ipa, ex, pv, t.
      z.looseObject({ lemma: str, pos: str, de: str, def: str, note_de: str, level: str, note_en: str, ipa: str, ex: str, pv: str, t: num }).nullish(),
    )
    .nullish(),
});

/** Neu (Kap. 9, Regel 3): Versionsvermerk der Umstellung. */
export const schemaDocSchema = z.looseObject({
  version: z.number(),
  cutover: z.string(),
  migratedAt: z.number(),
  app: str,
  /** Ab diesem Lerntag gilt die Pflicht-Regel der Serie (setzt Phase 1). */
  pflichtSince: str,
  counts: z.record(z.string(), z.number()).nullish(),
});

// ---------------------------------------------------------------- Sammlungen

/** Neu: FSRS-Werte je Karte, zusätzlich zu den alten Feldern (Kap. 9, Regel 2 und 5). */
export const fsrsSchema = z.looseObject({
  v: z.number(),
  due: z.number(),
  stability: z.number(),
  difficulty: z.number(),
  state: z.number(),
  reps: z.number(),
  lapses: z.number(),
  last: z.number().nullable(),
  scheduledDays: z.number(),
  learningSteps: z.number(),
  src: str,
});

// S1-ZEIT (Relaunch Stufe 1 P4): Messwerte je Versuch in `hist` (Vokabeln, Wendungen) und im Tagesprotokoll. Nur gespeichert, nie ausgewertet.
// `fk` ms bis zum ersten Kontakt, `ms` Antwortzeit (in `hist` beim Senden, ohne Wartezeit auf Claude; beide auf 10 ms gerundet, ≤ 600.000),
// `in` Eingabeart (`t` getippt, `d` diktiert, `c` gewählt), `mx` gemischt, `pl` Zeichen des sichtbaren Prompts, `n` zweiter Versuch,
// `bg` Seite war verborgen, `st` Lernstufe vor der Antwort. Streng nur für den NEUEN Verlaufseintrag (`applyReview.ts`); gelesen wird tolerant.
export const ATTEMPT_MS_MAX = 600_000;
export const ATTEMPT_PL_MAX = 9_999;
export const attemptTimingFields = {
  fk: z.number().int().min(0).max(ATTEMPT_MS_MAX).optional(),
  ms: z.number().int().min(0).max(ATTEMPT_MS_MAX).optional(),
  in: z.enum(['t', 'd', 'c']).optional(),
  mx: z.literal(1).optional(),
  pl: z.number().int().min(0).max(ATTEMPT_PL_MAX).optional(),
  n: z.literal(2).optional(),
  bg: z.literal(1).optional(),
  st: z.number().int().min(0).max(5).optional(),
};
/** Lese-Schema der Messwerte in `hist` und im Protokoll: tolerant (Altbestand und fremde Werte blockieren nie eine Karte). */
export const attemptReadFields = { fk: loose, ms: loose, in: loose, mx: loose, sm: loose, pl: loose, n: loose, bg: loose, st: loose };
/** Versuchszeit für die Speicherung: auf 10 ms gerundet, 0 … 600.000 ms (ein Ausreißer sprengt nie Karte oder Log). */
export function attemptMs(v: number): number {
  return Math.min(ATTEMPT_MS_MAX, Math.max(0, Math.round(v / 10) * 10));
}
/** Prompt-Zeichen: ganze Zahl 0 … 9.999, sonst `undefined`. */
export function attemptPl(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(ATTEMPT_PL_MAX, Math.round(v)) : undefined;
}
/** Lernstufe vor der Antwort: ganze Zahl 0 … 5, sonst `undefined`. */
export function attemptSt(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 5 ? v : undefined;
}

const schedulingFields = {
  S: num,
  D: num,
  due: num,
  last: num,
  reps: num,
  lapses: num,
  state: str,
  stage: num,
  hist: z.array(z.looseObject({ g: num, m: str, t: num, ...attemptReadFields })).nullish(),
  modes: z.record(z.string(), z.looseObject({ c: num, w: num }).nullish()).nullish(),
  intro: str,
  /** Erster Fest-Tag (Lernplattform 3.0 P22, `JJJJ-MM-TT`), rein ergänzend, einmal gesetzt. */
  ff: str,
  /** Neu (Wort-Lernen 2, Korrektur 21.10.2026): Lerntag des ersten belegten freien Abrufs nach ≥ 21 Lerntagen Pause (`spacing.ts` → `longGapProven`), einmal gesetzt. Tolerant gelesen. */
  lg: loose,
  hidden: bool,
  fsrs: fsrsSchema.nullish(),
  /** Neu: Trefferbilanz je Übungsart der neuen App. */
  xs: z.record(z.string(), z.looseObject({ c: num, w: num }).nullish()).nullish(),
  /** Neu (Wort-Lernen 2, Wort-Werkstatt): `{n, t, d, p?}` Runden, Zeitpunkt und Lerntag der letzten Runde, `p: 1` = pausiert (`werkstatt.ts`). Tolerant gelesen (`readWk`): ein falscher Typ macht die Karte nicht ungültig. */
  wk: loose,
};

export const vocabSchema = z.looseObject({
  word: z.string().min(1),
  id: str,
  de: str,
  def: str,
  ex: str,
  pos: str,
  level: str,
  src: str,
  lesson: str,
  added: str,
  order: num,
  pa: num,
  ac: num,
  co: num,
  /** Neu (Wörter aktivieren, Stufe 2): geschaffte Aktivierungen der Karte (Fahrplan A1–A5). Nicht zu verwechseln mit `ac` (Fähigkeit „Anwenden“). */
  na: num,
  col: z.array(z.unknown()).nullish(),
  /** Neu: Herkunft einer per Wort-Antippen gespeicherten Karte (Plan §3.4). */
  origin: z.looseObject({ v: num, kind: str, ref: str, title: str, t: num }).nullish(),
  /** Neu: von Claude ergänzte Beispielsätze `[{en, t}]` (nur Englisch, ≤ 3), tolerant gelesen; nur ergänzt, nie ersetzt. */
  xEx: z.array(z.unknown()).nullish(),
  /** Neu (02.10.2026): deutsche Übersetzungen der Beispielsätze `{<Schlüssel>: text}`, einmal von Claude erzeugt, nur ergänzt. */
  exDe: z.record(z.string(), z.unknown()).nullish(),
  /** Neu (Phase 2, M3): Merkhilfe von Claude für hartnäckige Wörter `{text, lang, t}`, einmal erzeugt. */
  mnemo: z.looseObject({ text: str, lang: str, t: num, own: loose }).nullish(),
  /** Neu (Lernplattform 3.0 P26, nur ergänzend): Erklärungen von Claude zu falschen Antworten `[{g, y, w, ex, sig, cf, alt, pv, t, bad}]` (≤ 3), tolerant gelesen. */
  axs: z.array(z.unknown()).nullish(),
  /** Neu (Lernplattform 3.0 P52, nur ergänzend): neue Claude-Sätze für schwache Wörter `[{en, de, sit, t, pv, bad?}]` (≤ 4), tolerant gelesen. */
  wx: z.array(z.unknown()).nullish(),
  /** Neu (Lernplattform 3.0 P52, nur ergänzend): Kontrast-Sätze zu einem verwechselten Wort `[{w, en, why: {de, en}, t, pv, bad?}]` (≤ 2), tolerant gelesen. */
  cfx: z.array(z.unknown()).nullish(),
  /** Neu (Satzbank, Engine-Verdrahtung 19.10.2026, nur ergänzend): Beispielsätze `[{en, de, sit, k, src, t, pv, bad?}]` (≤ 8), tolerant gelesen (`readSb`). */
  sb: z.array(z.unknown()).nullish(),
  /**
   * Neu (Kartenqualität 26.10.2026, nur ergänzend): Einheiten-Prüfung einer Lesekarte `{ok, by: 'rule'|'claude'|'user', t, better?}`, tolerant
   * gelesen (`unitMarkOf`). `ok: true` = feste Einheit bestätigt bzw. von Emrah freigegeben („Doch lernen“).
   */
  lu: loose,
  /**
   * Neu (Wörter-Pflege 25.11.2026, docs/umbau/vokabeln/pflege.md, nur ergänzend, tolerant gelesen im Wörter-Modul): geprüfte Wortfamilie
   * `famx` `[{form, pos, de?, ex}]`, verknüpfte Karten `rel` `[Pfad]`, Stilllegung als Doppel `merged` `{into, t, id, h}` und der
   * Pflege-Verlauf `care` `[{id, t, k, old}]` (alte Werte, nie verworfen).
   */
  famx: loose,
  rel: loose,
  merged: loose,
  care: loose,
  /**
   * Neu (Polierrunde 2 Q1, Emrah F1 = A 12.12.2026, nur ergänzend, tolerant gelesen im Wörter-Modul): der frühere Hauptsatz `found`
   * `{en, de?, t, by}`, wenn die Pflege einen neuen Hauptsatz `ex` setzt. Nur auf der Wortseite klein unter „Gefunden in“, nie abgefragt.
   */
  found: loose,
  /**
   * Neu (Mehrere Bedeutungen 30.11.2026, docs/umbau/vokabeln/bedeutungen.md, nur ergänzend, tolerant gelesen im Wörter-Modul): `sw` (wartet auf)
   * = Pfad der vorigen Bedeutung einer Geschwister-Karte (Kennung `<kennung>~<n>`); `sns` `{t, pv, n}` = Bedeutungen geprüft (Zeit, Vorlage, Anzahl).
   */
  sw: loose,
  sns: loose,
  /** Mehrere Bedeutungen: Hinweiswort je Satz `{<exDe-Schlüssel>: wort}` und typisches Muster `pat` einer Bedeutung (nur ergänzend). */
  scue: loose,
  pat: loose,
  /**
   * Mehrere Bedeutungen (Emrah 30.11.2026, eine Karte je Wort): bis zu 2 weitere Bedeutungen `mns` `[{pos, de, def?, pat?, ex, exDe?, cue?, wx?,
   * col?, t, by}]` und ihre Reihenfolge nach Wichtigkeit `mrk` `[Index…]` (0 = Karte). Tolerant; die alte App liest beides nie.
   */
  mns: loose,
  mrk: loose,
  /**
   * Mehrere Bedeutungen (learning-scientist 10.12.2026): `msh` = schon gezeigte Bedeutungen `[Index…]` (Einführung, Lesekarte „Weitere Bedeutung“;
   * fehlt = nur Bedeutung 0), `mlq` = Index der zuletzt gefragten Bedeutung. Tolerant, nur ergänzend; bewusst nicht im strengen `lex`, damit
   * ältere Fassungen (Rückweg) das Lexem weiter lesen.
   */
  msh: loose,
  mlq: loose,
  /**
   * Alltag zuerst (Emrah 28.12.2026, nur ergänzend, tolerant gelesen im Wörter-Modul): Listenplatz und Niveau `alltag` `{r, lvl, c?}`, geprüfte
   * Verwechslungen `trap` `[{w, de}]` („Nicht verwechseln“) und `rest` `{on, t, by, why?}` = zuletzt pausiert (1) oder wieder geübt (0), von wem.
   * Pausiert ist eine Karte wie bisher über `hidden`.
   */
  alltag: loose,
  trap: loose,
  rest: loose,
  ...schedulingFields,
});

export const chunkSchema = z.looseObject({
  en: z.string().min(1),
  id: str,
  de: str,
  kind: str,
  register: str,
  why: str,
  level: str,
  created: z.union([z.string(), z.number()]).nullish(),
  src: z.union([z.string(), z.looseObject({})]).nullish(),
  also: z.array(z.unknown()).nullish(),
  /** Neu ab Phase 3 (Plan §3.1): Erklärung, Sprache von `why`, Herkunft, gesehen. */
  def: str,
  whyLang: str,
  origin: z.looseObject({ v: num, kind: str, ref: str, title: str, t: num }).nullish(),
  seen: loose,
  /** Neu (Wort-Lernen 2): Merkhilfe `{text, lang, t, own?}` wie bei Vokabeln und geschaffte Aktivierungen A1/A2 (`na`). */
  mnemo: z.looseObject({ text: str, lang: str, t: num, own: loose }).nullish(),
  na: num,
  /**
   * Neu (Wörter-Pflege 25.11.2026, docs/umbau/vokabeln/pflege.md, nur ergänzend, tolerant gelesen im Wörter-Modul): geprüfte Wortfamilie
   * `famx` `[{form, pos, de?, ex}]`, verknüpfte Karten `rel` `[Pfad]`, Stilllegung als Doppel `merged` `{into, t, id, h}` und der
   * Pflege-Verlauf `care` `[{id, t, k, old}]` (alte Werte, nie verworfen).
   */
  famx: loose,
  rel: loose,
  merged: loose,
  care: loose,
  /**
   * Neu (Polierrunde 2 Q1, Emrah F1 = A 12.12.2026, nur ergänzend, tolerant gelesen im Wörter-Modul): der frühere Hauptsatz `found`
   * `{en, de?, t, by}`, wenn die Pflege einen neuen Hauptsatz `ex` setzt. Nur auf der Wortseite klein unter „Gefunden in“, nie abgefragt.
   */
  found: loose,
  /** Alltag zuerst (28.12.2026): wie bei Vokabeln. */
  alltag: loose,
  rest: loose,
  ...schedulingFields,
});

export const grammarSchema = z.looseObject({
  id: str,
  p: num,
  anchor: num,
  anchorD: str,
  n: num,
  c: num,
  due: num,
  last: num,
  recent: z.array(z.number()).nullish(),
  seen: strArr,
  seenText: strArr,
  hist: z.array(z.looseObject({ d: str, p: num })).nullish(),
  errors: z
    .array(
      z.looseObject({
        q: str,
        given: str,
        ans: str,
        t: num,
        box: num,
        due: num,
        done: bool,
        last: num,
        /** Neu (Phase 2): Quelle der Aufgabe und FSRS-Schatten (steuert nichts, D1). */
        src: str,
        fsrs: loose,
        /** Neu (Umbau): Erklärung der Aufgabe `{de, en}` für das „Warum“ beim Wiederholen (nur ergänzend). */
        expl: loose,
        /** Neu (Lernplattform 3.0 §3.4, nur ergänzend): ID der c1x-Aufgabe, die den Fehler verursacht hat, und die Punkte `[n, n]` der Antwort. */
        cid: str,
        pts: loose,
        /** Neu (Lernplattform 3.0 P26, nur ergänzend): Erklärung von Claude zur falschen Antwort (`explain-answer@2`), höchstens 1 KB; `cf` = Kontrastmuster. */
        ax: loose,
        cf: str,
        /** Neu (Paket FK, nur ergänzend): Zeitpunkt von „Kann ich nicht nachvollziehen“ (Merker, nie löschen). */
        unclear: num,
        /** Polierrunde 2 Q3: ruht (Lehrkraft: kein echter, eindeutiger Fehler) `{r, d?, t}`; nie gelöscht, zählt und kommt nicht mehr. */
        held: loose,
        /** Neu (Tutor-Engine v3 §3.2, nur ergänzend): Ursache der falschen Antwort (`form`, `confuse` …, ≤ 12 Zeichen). */
        h: str,
      }),
    )
    .nullish(),
  /** Neu (Tutor-Engine v3 §3.2, nur ergänzend): gelernte „Auch richtig“-Antworten `{[taskKey]: {[hash]: {a, t, by:'ai'|'me', pv} | null}}`,
   *  höchstens 8 je Aufgabe, 60 je Thema, ≤ 8 KB; verdrängte Einträge stehen als `null` (das Zusammenführen von `update` kann keine Schlüssel entfernen). */
  fitAlt: loose,
  /** Neu (Kapitel-Arbeiten, 11.10.2026, nur ergänzend): letzter Themen-Test `{d, c, n, ok, k}` (Tag, richtig, gestellt, je bestanden, Versuche);
   *  `w` = schwache Muster des letzten Versuchs (Liste von Kennungen, ≤ 12, tolerant gelesen). */
  tt: z.looseObject({ d: str, c: num, n: num, ok: bool, k: num, w: loose }).nullish(),
  /** Neu (M0 Beleg-Türen, 04.11.2026, nur ergänzend): Lerntag der letzten BKT-Wirkung aus Tempo/c1x-Praxis (`ext`), höchstens eine je Thema und Lerntag.
   *  Tolerant gelesen (kein Text → kein Deckel), geschrieben nur im selben `transform` wie der BKT-Schritt. */
  xd: loose,
});

export const lessonSchema = z.looseObject({
  v: num,
  t: num,
  words: z.array(z.looseObject({ en: str, de: str, def: str, ex: str, pos: str })).nullish(),
  dialogue: z.looseObject({ title: str, lines: z.array(z.looseObject({ sp: str, en: str, de: str })).nullish() }).nullish(),
  questions: z
    .array(
      z.looseObject({
        q: str,
        answer: str,
        options: z.array(z.unknown()).nullish(),
        // Sprache der Frage (fehlt bei alten Lektionen = de) und die andere Fassung.
        lang: str,
        q_alt: str,
        answer_alt: str,
        options_alt: z.array(z.unknown()).nullish(),
      }),
    )
    .nullish(),
  tasks: z.array(exerciseItem.extend({ hint: str, expl: str, expl_en: str })).nullish(),
  output: z.looseObject({ de: str, en: str, mustUse: strArr }).nullish(),
  /** Neu (Phase 2): Herkunft des Inhalts (`pv`, Sprache, Nachbesserung). */
  lx: loose,
});

export const logSchema = z.looseObject({
  date: str,
  // `given`/`ans` sind je nach Übungsart Text oder Liste (z. B. Satzbau) – tolerant lesen.
  entries: z
    .array(
      z.looseObject({
        t: num,
        ok: bool,
        k: str,
        id: str,
        m: str,
        given: loose,
        ans: loose,
        g: num,
        ms: num,
        lang: str,
        type: str,
        q: str,
        ctx: str,
        // Neu bzw. aus der alten App belegt (Phase 2 §4.4).
        topic: str,
        src: str,
        lesson: str,
        // Neu (Phase 2, M4): Einspruch „Ich lag richtig".
        override: bool,
        // S1-ZEIT (Relaunch Stufe 1 P4): Messwerte je Versuch (fk, in, mx, sm, pl, n, bg, st; `ms` steht schon oben).
        // Nur gespeichert, nie ausgewertet; Altbestand ohne die Felder bleibt gültig.
        fk: num,
        in: str,
        mx: num,
        sm: num,
        pl: num,
        n: num,
        bg: num,
        st: num,
        // Korrekturrunde P3 (Punkt 4): beim Verlassen gebucht (geprüft, nicht mit „Weiter“ bestätigt). Nur gespeichert.
        left: bool,
      }),
    )
    .nullish(),
  // Großpaket G6: „Aufgabe war unfair“ – gemeldete Aufgaben des Tages mit Satz, Antwort und Grund. Bewusst NICHT in `entries`:
  // sie zählen nirgends (keine Zählung, kein Lernstand); gelesen nur von der Inhaltsprüfung (Lehrkraft-Routine). Höchstens 40 je Tag.
  flags: z.array(z.looseObject({ t: num, id: str, topic: str, q: str, given: str, ans: str, r: str, c: bool })).nullish(),
});

/** Vom Claude-Tagesauftrag geschrieben – Format bleibt exakt erhalten, die App liest nur. */
export const dailySchema = z.looseObject({
  grammarItems: z.array(exerciseItem).nullish(),
  newWords: z.array(z.looseObject({ word: str, de: str, def: str, ex: str, level: str, pos: str })).nullish(),
});

export const feedSchema = z.looseObject({
  id: str,
  d: str,
  items: z
    .array(
      z.looseObject({
        id: str,
        kind: str,
        title: str,
        level: str,
        mins: num,
        url: str,
        source: str,
        gist: str,
        excerpt: str,
        excerptBy: str,
        topic_de: str,
        topic_en: str,
        why_de: str,
        why_en: str,
        task_de: str,
        task_en: str,
        taskChunks: strArr,
        // Ergänzt ab Phase 4 (Plan §3.9), nur lesen: Kategorie, englischer Titel, Hörhilfe.
        cat: str,
        title_en: str,
        guide_de: strArr,
        guide_en: strArr,
        chunks: z.array(z.looseObject({ en: str, de: str, note_de: str, note_en: str })).nullish(),
        questions: z
          .array(
            z.looseObject({
              a: num,
              q_de: str,
              q_en: str,
              opts_de: z.array(z.unknown()).nullish(),
              opts_en: z.array(z.unknown()).nullish(),
              why_de: str,
              why_en: str,
            }),
          )
          .nullish(),
      }),
    )
    .nullish(),
});

export const writingSchema = z.looseObject({
  id: str,
  lesson: str,
  date: str,
  text: str,
  words: num,
  t: num,
  // Ergänzt ab Phase 4 (Plan §3.7/§3.9), tolerant: Altfelder der Schreibaufgabe und neue Felder.
  promptId: str,
  title: str,
  task: str,
  genre: str,
  rev: num,
  lang: str,
  domain: str,
  res: z
    .looseObject({
      cefr: str,
      scores: z.record(z.string(), z.number().nullish()).nullish(),
      errors: looseArr,
      /** Neu (Phase 2 §4.9): Urteil zum Can-Do-Ziel und Vorlage. */
      cando: str,
      summary: loose,
      strengths: loose,
      improved: loose,
      upgrades: loose,
      phrases: loose,
      next: loose,
      usHints: looseArr,
      lang: str,
      pv: str,
    })
    .nullish(),
});

/** Szenen der alten App plus Ergänzungen ab Phase 3 (Plan §3.1); alles tolerant. */
export const sceneSchema = z.looseObject({
  id: str,
  title: str,
  title_de: str,
  situation: str,
  situation_de: str,
  goal: str,
  goal_de: str,
  persona: z.looseObject({ name: str, role: str, org: str, traits: str }).nullish(),
  stake: str,
  objection: str,
  opening: str,
  useful: z.array(z.looseObject({ en: str, de: str })).nullish(),
  level: str,
  ts: num,
  done: loose,
  band: loose,
  runs: num,
  lastRun: num,
  src: str,
  pv: str,
  /** Neu: Fokus einer KI-Szene (Grammatikthema-ID, Wörter). */
  gram: str,
  words: strArr,
});
export const preplySchema = z.looseObject({
  t: num,
  kind: str,
  title: str,
  done: bool,
  applied: bool,
  // Altfelder und neue Felder ab Phase 5 (§5.9), alle tolerant: Strings oder Altformen.
  lang: str,
  pv: str,
  minutes: num,
  doneT: num,
  appliedT: num,
  heldDay: str,
  heldMin: num,
  corrections: looseArr,
  words: looseArr,
  items: looseArr,
  watch: looseArr,
  tasks: z.array(z.unknown()).nullish(),
  homework: z.array(z.unknown()).nullish(),
  warmup: z.array(z.unknown()).nullish(),
  talk: z.array(z.unknown()).nullish(),
  say: z.array(z.unknown()).nullish(),
  hwDone: z.record(z.string(), z.string().nullish()).nullish(),
  sel: z.looseObject({}).nullish(),
  res: z.looseObject({}).nullish(),
  ctx: z.looseObject({}).nullish(),
});
// Lesen, Hören, Schreibaufgaben: Altformat plus additive Felder ab Phase 4 (Plan §3.3–3.6, §3.9).
export const articleSchema = z.looseObject({
  id: str,
  level: str,
  title: str,
  text: str,
  topic: str,
  topic_de: str,
  topic_en: str,
  teaser: str,
  keypoints: strArr,
  glossary: looseArr,
  questions: looseArr,
  domain: str,
  src: str,
  t: num,
  pv: str,
});
export const readingSchema = z.looseObject({
  t: num,
  date: str,
  articleId: str,
  title: str,
  level: str,
  summary: str,
  words: num,
  readSec: num,
  res: z
    .looseObject({ score: loose, covered: loose, misunderstood: loose, language: loose, feedback: loose, model_summary: loose, lang: str, pv: str })
    .nullish(),
  quiz: z.looseObject({ n: num, ok: num }).nullish(),
  domain: str,
  ref: str,
});
export const lpoolSchema = z.looseObject({
  level: str,
  title: str,
  text: str,
  questions: looseArr,
  topic_de: str,
  topic_en: str,
  genre: str,
  vocab: looseArr,
  domain: str,
  src: str,
  t: num,
  pv: str,
});
export const wpromptSchema = z.looseObject({
  p: z
    .looseObject({
      id: str,
      title_de: str,
      title_en: str,
      genre: str,
      level: str,
      task_en: str,
      task_de: str,
      words: z.array(z.number()).nullish(),
      focus_de: str,
      focus_en: str,
      useful: strArr,
      src: str,
      domain: str,
    })
    .nullish(),
  t: num,
});

/** Neu ab Phase 3: Gesprächsläufe eines Monats (`talk/<JJJJ-MM>`, Plan §3.4). */
export const talkSchema = z.looseObject({
  v: num,
  month: str,
  runs: z
    .array(
      z.looseObject({
        id: z.string(),
        t: num,
        day: str,
        scene: str,
        title: str,
        turns: num,
        ms: num,
        goal: str,
        clean: num,
        errs: z.record(z.string(), z.number().nullish()).nullish(),
        taken: strArr,
        lines: looseArr,
        report: z.looseObject({}).nullish(),
        lang: str,
        tier: str,
      }),
    )
    .nullish(),
});

/**
 * Neu (Lernberatung 27.09., V1/V2): „Sag es“ – freie Antworten eines Monats (`say/<JJJJ-MM>`),
 * je Eintrag Situation, beide Fassungen und die Rückmeldungen. Tolerant gelesen.
 */
export const saySchema = z.looseObject({
  v: num,
  month: str,
  items: z
    .array(
      z.looseObject({
        id: z.string(),
        t: num,
        day: str,
        sit: str,
        kind: str,
        a1: str,
        a2: str,
        fb1: z.looseObject({}).nullish(),
        fb2: z.looseObject({}).nullish(),
        ms: num,
        lang: str,
        ai: bool,
      }),
    )
    .nullish(),
});

/**
 * Neu (Lernberatung 27.09., V6): Flüssigkeit 90 – 60 – 45 – Durchgänge eines Monats
 * (`fluency/<JJJJ-MM>`), je Eintrag Frage, drei Runden mit Kennzahlen und Rückmeldung. Tolerant gelesen.
 */
export const fluencySchema = z.looseObject({
  v: num,
  month: str,
  items: z
    .array(
      z.looseObject({
        id: z.string(),
        t: num,
        day: str,
        q: str,
        kind: str,
        rounds: z.array(z.looseObject({ sec: num, text: str, ms: num, words: num, wpm: num, sentences: num, full: num })).nullish(),
        fb: z.looseObject({}).nullish(),
        ms: num,
        lang: str,
        ai: bool,
      }),
    )
    .nullish(),
});

/**
 * Neu (Lernberatung 27.09., V4): „Mein nächster Termin“ – echte Termine eines Monats
 * (`meeting/<JJJJ-MM>`) mit Vorbereitung, Generalprobe-Szene und Nachbesprechungen. Tolerant gelesen.
 */
export const meetingSchema = z.looseObject({
  v: num,
  month: str,
  items: z
    .array(
      z.looseObject({
        id: z.string(),
        t: num,
        day: str,
        who: str,
        topic: str,
        tricky: str,
        notes: str,
        when: str,
        prep: z.looseObject({}).nullish(),
        sceneId: str,
        debrief: looseArr,
        lang: str,
      }),
    )
    .nullish(),
});

/**
 * Neu (Lernberatung 27.09., Vorschlag 8): „Eine Botschaft, drei Tonlagen“ – Einträge eines Monats
 * (`tones/<JJJJ-MM>`), je Eintrag Sachverhalt, drei Fassungen und die Rückmeldung. Tolerant gelesen.
 */
export const tonesSchema = z.looseObject({
  v: num,
  month: str,
  items: z
    .array(
      z.looseObject({
        id: z.string(),
        t: num,
        day: str,
        msg: str,
        kind: str,
        texts: z.looseObject({}).nullish(),
        fb: z.looseObject({}).nullish(),
        ms: num,
        lang: str,
        ai: bool,
      }),
    )
    .nullish(),
});

/** Neu ab Phase 3: Business-Einheiten eines Monats (`biz/<JJJJ-MM>`, Plan §3.5). */
export const bizSchema = z.looseObject({
  v: num,
  month: str,
  items: z.array(z.looseObject({ id: z.string(), t: num, day: str, kind: str })).nullish(),
});

export type Profile = z.infer<typeof profileSchema>;
export type Course = z.infer<typeof courseSchema>;
export type Assess = z.infer<typeof assessSchema>;
export type Weekly = z.infer<typeof weeklySchema>;
export type AssessData = z.infer<typeof assessDataSchema>;
export type Vocab = z.infer<typeof vocabSchema>;
export type Chunk = z.infer<typeof chunkSchema>;
export type Grammar = z.infer<typeof grammarSchema>;
export type SchemaDoc = z.infer<typeof schemaDocSchema>;
export type FsrsStored = z.infer<typeof fsrsSchema>;

// ---------------------------------------------------------------- Neubau (docs/neubau/plan.md §4.10)
// Tolerant (A6.6, A6.16): Die Pakete schreiben nur über `writer.transform`, feldweise.

const deckFilterSchema = z.looseObject({
  kinds: strArr,
  src: strArr,
  stage: z.looseObject({ min: num, max: num }).nullish(),
  due: bool,
  hard: bool,
  query: str,
  ids: strArr,
});

/** Stapel = gespeicherte Filter (`app/decks`, architektur.md §4.4; ≤ 40 Stapel, ≤ 500 IDs, < 64 KiB). Schreibt P3. */
export const decksSchema = z.looseObject({
  v: num,
  decks: z
    .record(
      z.string(),
      z.looseObject({
        name: str,
        order: num,
        created: str,
        mode: str,
        size: num,
        hidden: bool,
        filter: deckFilterSchema.nullish(),
      }),
    )
    .nullish(),
  builtin: z.record(z.string(), z.looseObject({ mode: str, size: num })).nullish(),
  prefs: z.looseObject({ dir: str, grades: num, mode: str }).nullish(),
  flagged: strArr,
});

/**
 * Wochenthema und Wochenziele (`app/week`; ≤ 26 Wochen in `hist`, < 8 KiB). Schreibt P1,
 * `preplyNext` und `hint` P5 (`hint`: Termin-/Preply-Thema mit Vorrang beim Vorschlag, N17; ein Eintrag).
 */
export const weekSchema = z.looseObject({
  v: num,
  cur: z.looseObject({ wk: str, theme: str, by: str, at: num }).nullish(),
  hist: z.array(z.looseObject({ wk: str, theme: str, by: str })).nullish(),
  preplyNext: str,
  targets: z.looseObject({ wk: str, traps: strArr, tool: str, preply: str }).nullish(),
  hint: z.looseObject({ wk: str, theme: str, src: str }).nullish(),
});

/**
 * „Claude merkt sich“ (Backlog B5): `{v, items: [{id, text, src, t, lang}]}`, höchstens 40 Fakten
 * zu je ≤ 160 Zeichen, ≤ 5 je Gespräch/Termin (gekappt beim Schreiben, domain/memory). Tolerant.
 */
export const memorySchema = z.looseObject({
  v: num,
  items: z.array(z.looseObject({ id: str, text: str, src: str, t: num, lang: str })).nullish(),
});

const compareSide = z.looseObject({
  text: str,
  sec: num,
  m: z.looseObject({ words: num, traps: num, per100: num, wpm: num, phrases: strArr }).nullish(),
});

/**
 * Monatliche Vergleichsaufgabe (Backlog B1): `{v, items: [{month, day, t, task, speak, write, base,
 * verdict}]}`, höchstens 12 Läufe, Texte ≤ 1.500 Zeichen (gekappt beim Schreiben, domain/compare). Tolerant.
 */
export const compareSchema = z.looseObject({
  v: num,
  items: z
    .array(
      z.looseObject({
        month: str,
        day: str,
        t: num,
        task: str,
        base: str,
        speak: compareSide.nullish(),
        write: compareSide.nullish(),
        verdict: z.looseObject({ summary: str, better: strArr, next: str, level: str, lang: str, pv: str }).nullish(),
      }),
    )
    .nullish(),
});

/**
 * Lehrer-Feedback je Monat (`teacher/<JJJJ-MM>`, 28.09.2026, ersetzt die Preply-Brücke): der
 * eingefügte Text und das Ergebnis, je Verarbeitung ein Eintrag. Grenzen wie `out/<Monat>`
 * (Kap. 9, Regel 6): ≤ 200 Einträge, `raw` ≤ 4 KB, das Dokument bleibt unter 200 KiB.
 */
export const teacherSchema = z.looseObject({
  v: num,
  items: z
    .array(
      z.looseObject({
        id: z.string(),
        t: num,
        lang: str,
        raw: str,
        title: str,
        summary: str,
        corrections: looseArr,
        words: looseArr,
        tasks: strArr,
        // Stunden-Runde (O5, additiv, tolerant): Lücken der Lehrkraft, eigene Antworten, Themen, Auswertung des Sprechens, geübte Aufgaben.
        gaps: loose,
        own: loose,
        topics: loose,
        talk: loose,
        done: loose,
      }),
    )
    .nullish(),
});

/** Ergebnisse der neuen Übungen je Monat (`out/<JJJJ-MM>`; ≤ 400 Einträge, `text`/`fb` je ≤ 2 KB). Schreibt P7. */
export const outSchema = z.looseObject({
  v: num,
  items: z
    .array(
      z.looseObject({
        id: z.string(),
        k: z.string(),
        d: z.string(),
        theme: str,
        ok: bool,
        text: str,
        fb: loose,
        ms: num,
      }),
    )
    .nullish(),
});

/**
 * Sammelakte der Aktivierungen je Monat (`act/<JJJJ-MM>`, Fortsetzung `act/<JJJJ-MM>-b`, `-c` …; Wörter aktivieren, Stufe 2, docs/umbau/aktivierung.md):
 * `{v: 1, month, nx?, e: {<Kennung>: Eintrag}}`. Die Einträge stehen als Objekt-Map (nie als Liste: `update` ersetzt Listen ganz), jede Kennung genau einmal
 * (deterministisch aus Zeitstempel und Karte). `nx: 1` = voll (200 KiB), weiter in der Fortsetzung. Einträge werden einzeln geprüft (`actEntrySchema`):
 * ein ungültiger wird gemeldet und ausgelassen, nie das ganze Dokument verworfen.
 */
export const actSchema = z.looseObject({
  v: num,
  month: str,
  nx: num,
  e: z.record(z.string(), z.unknown()).nullish(),
});

/**
 * Grammatik-Buch (Emrah 08.11.2026, docs/umbau/buch/plan.md): EIN Dokument `app/book`. `ls[thema][A|B|C|T]` = bestes und letztes Ergebnis je Seite
 * (`c` richtig von `n`, `t` Zeit, `k` Versuche); `ex[kapitel]` = Klausur-Versuche (höchstens 10 je Kapitel, `g` Note, `p` Prozent, `w` schwache
 * Lektionen). Etwa 47 × 4 kleine Einträge + 70 Klausuren: weit unter 256 KiB. Tolerant gelesen.
 */
const bookPage = z.looseObject({ c: num, n: num, t: num, k: num, best: num });
export const bookSchema = z.looseObject({
  v: num,
  ls: z.record(z.string(), z.looseObject({ A: bookPage.nullish(), B: bookPage.nullish(), C: bookPage.nullish(), T: bookPage.nullish() })).nullish(),
  ex: z.record(z.string(), z.array(z.looseObject({ t: num, c: num, n: num, p: num, g: num, w: strArr }))).nullish(),
});

/**
 * C1-Programm (Lernplattform 3.0 §4.8, P31): `{v: 1, place?, checks[], gates[], prod[], bad[]}`. Höchstwerte stehen in `domain/c1/c1doc.ts`
 * (checks ≤ 24, gates ≤ 35, prod ≤ 150, bad ≤ 300; Dokument < 30 KB). Der Kapitelstand steht hier NIE, er wird abgeleitet. Tolerant gelesen.
 */
export const c1Schema = z.looseObject({
  v: num,
  place: z.looseObject({ d: str, se: num, n: num, skip: strArr, it: z.array(z.unknown()).nullish() }).nullish(),
  checks: z.array(z.looseObject({ d: str, f: str, inp: str, p: z.array(z.unknown()).nullish(), pts: num, max: num })).nullish(),
  gates: z.array(z.looseObject({ d: str, ch: num, g: z.array(z.unknown()).nullish(), w: z.array(z.unknown()).nullish(), ok: bool })).nullish(),
  prod: z.array(z.looseObject({ d: str, s: str, w: num, e: num, id: str, u: bool })).nullish(),
  bad: strArr,
  /** Neu (Kapitel-Arbeiten, 11.10.2026, nur ergänzend): gewähltes Kapitel `{n: 1–7, d: Lerntag}` und Verlauf `[[n, d]]` (≤ 20). */
  ch: z.looseObject({ n: num, d: str }).nullish(),
  chh: z.array(z.unknown()).nullish(),
});

// S1-START (Relaunch Stufe 1 P6, docs/relaunch/stufe1-plan.md §4.3): Startbild `app/today`.
/**
 * Abbild des Tages für den schnellen Start (`app/today`): `{v: 1, d, th?, b?, rest?, ring?, go?, at?}`. Abgeleitet aus
 * `app/profile.plan`/`pflicht` über `metrics.todaySummary`, immer als Ganzes ersetzt (`REPLACEABLE`), ≤ 2 KiB, nie live abonniert.
 * Alle Felder außer `v` und `d` optional; `bt` ist für Stufe 4 reserviert.
 */
export const todayBlockSchema = z.looseObject({ st: str, n: num, of: num, k: str, bl: num, m: num, f: str, id: str });
export const todaySchema = z.looseObject({
  v: z.number(),
  d: z.string(),
  th: z.looseObject({ k: str, id: str, nm: z.looseObject({ de: str, en: str }).nullish(), ch: num }).nullish(),
  b: z.record(z.string(), todayBlockSchema).nullish(),
  rest: num,
  ring: num,
  go: z.looseObject({ k: str, id: str }).nullish(),
  at: num,
});

/**
 * Stift-Werkzeug (Emrah 09.11.2026, ersetzt das Kommentarfeld von claude.ai): eine Rückmeldung je Dokument `pen/<id>` mit Art
 * (Funktion/Design/Fehler), Text, Stelle und Bildschirmfoto (JPEG als data-URL, < 180 KB). Claude Code liest die Sammlung.
 */
export const penSchema = z.looseObject({
  t: num,
  kind: str,
  text: str,
  img: str,
  screen: loose,
  target: loose,
  done: loose,
});
