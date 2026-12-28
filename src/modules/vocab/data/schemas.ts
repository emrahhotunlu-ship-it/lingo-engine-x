import { z } from 'zod';
import { FORMS, OS_MAX, OS_TEXT_MAX } from '../domain/types';
import { PLACE_BANDS } from '../domain/place';

// Wörter-Modul V1: Schemas (plan.md §3; data-guard V0 Befund 2). Gelesen wird tolerant (`looseObject`, eine höhere Version wird nie
// zurückgeschrieben, wie `isFutureFsrs`), geschrieben wird streng (`lexWriteSchema`).

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const int = z.number().int();

export const trackSchema = z
  .object({
    due: int.nonnegative(),
    s: z.number().min(0).max(36_500),
    d: z.number().min(0).max(10),
    st: int.min(0).max(3),
    reps: int.min(0),
    lapses: int.min(0),
    last: int.positive().nullable(),
    sd: int.min(0),
    ls: int.min(0),
  })
  .strict();

export const LEX_VERSION = 1;

const formEnum = z.enum(FORMS as unknown as [string, ...string[]]);
/** V2: Formen-Statistik je Lexem (`lex.fq`, optional: Lexeme aus V1 haben sie nicht). Klein gehalten: ≤ 27 Formen × 2 Zahlen, ≤ 8 Ausweichwörter. */
export const fqSchema = z
  .object({
    l: formEnum.nullable(),
    c: int.min(0).max(100_000),
    h: z.partialRecord(formEnum, z.tuple([int.min(0), int.min(0)])),
    nb: int.min(0).max(9),
    ak: z.union([z.literal(0), z.literal(1)]).nullable(),
    ew: z.array(z.string().min(1).max(60)).max(8),
    xf: int.min(0).max(9).optional(),
    e: z.array(z.enum(['prep', 'plural', 'order'])).max(3).optional(),
  })
  .strict()
  .refine((f) => Object.values(f.h).every((x) => !x || x[1] <= x[0]), { message: 'fq.h: richtig ≤ Versuche' });

/** Streng, für jedes Schreiben von `lex`. */
export const lexWriteSchema = z
  .object({
    v: z.literal(LEX_VERSION),
    k: z.enum(['w', 'pv', 'col', 'ch']),
    of: z.string().regex(/^(vocab|chunk)\/[^/]+$/).nullable(),
    core: z.string().regex(/^(vocab|chunk)\/[^/]+$/).nullable(),
    sense: z.string().regex(/^(vocab|chunk)\/[^/]+$/).nullable(),
    lv: int.min(1).max(7),
    u: trackSchema,
    b: trackSchema.nullable(),
    day: day.nullable(),
    dayU: day.nullable(),
    step: z.object({ n: int.min(1).max(99), at: int.positive(), gap: int.min(0).max(99) }).strict().nullable(),
    ev: z.object({ f: z.array(day).max(8), o: int.min(0), s: int.min(0) }).strict(),
    sn: z.array(z.tuple([z.string().min(1).max(80), day])).max(12),
    gr: z
      .object({ pat: z.string().max(60).optional(), cnt: z.enum(['u', 'c', 'uc']).optional(), sep: z.union([z.literal(0), z.literal(1)]).optional(), var: z.array(z.string().max(60)).max(8).optional() })
      .strict()
      .nullable(),
    reg: z.enum(['f', 'n', 'i']).nullable(),
    pri: z.enum(['core', 'edge']),
    lc: int.min(0),
    pair: z.string().regex(/^(vocab|chunk)\/[^/]+$/).nullable(),
    mv: int.min(0).max(3),
    sync: int.min(0),
    mig: z.object({ t: int.positive(), from: z.literal('srs1'), h: int.min(0), full: z.union([z.literal(0), z.literal(1)]) }).strict().nullable(),
    intro: day.nullable(),
    fq: fqSchema.optional(),
    ct: z.object({ at: int.positive(), w: z.string().min(1).max(60).nullable() }).strict().optional(),
    /** Großpaket A S6: „Deine Sätze“ (`[Zeit, Satz, gesprochen]`, neueste zuerst). */
    os: z.array(z.tuple([int.positive(), z.string().min(1).max(OS_TEXT_MAX), z.union([z.literal(0), z.literal(1)])])).max(OS_MAX).optional(),
  })
  .strict()
  .refine((l) => l.of === null || l.of !== l.core, { message: 'of und core verschieden' });

/** Tolerant: nur die Version wird geprüft; der Rest beim Schreiben. */
export const lexReadSchema = z.looseObject({ v: z.number() });

/** `vlog/<JJJJ-MM>-a|b[n]`: `{v: 1, e: {Schlüssel: Tupel | null}}` (null = rückgängig). */
export const vlogSchema = z.looseObject({ v: z.number().optional(), e: z.record(z.string(), z.unknown()).optional() });

/** `vmod/day` (eingefroren je Lerntag) und `vmod/stats` (Median-Zeiten, Behaltensrate, offenes vlog-Dokument). Tolerant gelesen. */
export const vmodSchema = z.looseObject({});

/** `vmod/ix`: Verzeichnis der Verlaufsdokumente (V3 Schritt 1). Kennung ohne `vlog/` → 1. */
export const vmodIxWriteSchema = z
  .object({ v: z.literal(1), docs: z.record(z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])-[ab][2-9]?$/), z.literal(1)) })
  .strict();

export const vmodDayWriteSchema = z
  .object({
    v: z.literal(1),
    d: day,
    plan: z.array(z.tuple([z.string(), z.enum(['u', 'b', 'n']), z.string().max(12)])).max(400),
    min: z.number().min(0).max(600),
    due: int.min(0),
    fresh: int.min(0),
    ahead: int.min(0),
    moved: int.min(0),
    why: z.string().max(200),
    /** V3 Schritt 4: Rückstand je Lerntag (höchstens SPREAD_DAYS Tage). Optional: ältere Pläne haben es nicht. */
    sp: z.array(z.tuple([day, int.min(1)])).max(8).optional(),
    /** Großpaket A S6: Ziel-Behaltensrate junger Wörter an diesem Lerntag („Junge Wörter früher“). Fehlt, wenn die App nicht nachsteuert. */
    ry: z.number().min(0.86).max(0.97).optional(),
  })
  .strict();

export const vmodStatsWriteSchema = z
  .object({
    v: z.literal(1),
    med: z.record(z.string(), int.min(0).max(600_000)),
    n: z.record(z.string(), int.min(0)),
    cur: z.string().regex(/^vlog\/\d{4}-\d{2}-[ab]\d*$/).nullable(),
    ret: z.object({ ok: int.min(0), all: int.min(0) }).strict(),
    /** V2 (M39): Median der Zeit bis zum ersten Zeichen je Form (ms, gekappt bei 45 s) und Zahl der Antworten je Form. */
    fk: z.partialRecord(formEnum, int.min(0).max(45_000)).optional(),
    fkn: z.partialRecord(formEnum, int.min(0)).optional(),
    t: int.positive(),
  })
  .strict();

/** `vmod/pace` (Emrah 07.11.2026, Tageszeit „A“): echte Kosten je geplanter Karte und Form in ms (gleitend), Zahl der letzten Beobachtungen, Zeitpunkt. */
export const vmodPaceWriteSchema = z
  .object({
    v: z.literal(1),
    med: z.partialRecord(formEnum, int.min(5_000).max(300_000)),
    n: z.partialRecord(formEnum, int.min(0)),
    t: int.positive(),
  })
  .strict();

/**
 * `vmod/tempo` (Politur P2, E3 „neue Wörter nach Behalten“): Tempo `n` neuer Wörter am Lerntag `d`, begonnen bei der Einstellung `base`,
 * mit Grund `why` und der Quote „am Folgetag frei richtig“ (`ok` von `all` in 14 Lerntagen) zum Zeitpunkt der Rechnung.
 */
export const vmodTempoWriteSchema = z
  .object({
    v: z.literal(1),
    d: day,
    n: int.min(0).max(15),
    base: int.min(0).max(15),
    why: z.enum(['start', 'up', 'down', 'keep', 'few', 'backlog', 'top', 'floor', 'fixed']),
    ok: int.min(0),
    all: int.min(0),
    t: int.positive(),
  })
  .strict();

/** `vmod/health` (Polierrunde 2 Q1): je Karte die Gründe der Kartenprüfung, erster/letzter Lerntag, Zahl der Lerntage, wieder sauber seit. */
export const vmodHealthWriteSchema = z
  .object({
    v: z.literal(1),
    t: int.positive(),
    items: z
      .array(
        z
          .object({
            p: z.string().regex(/^(vocab|chunk)\/[^/]{1,80}$/),
            r: z.array(z.string().min(1).max(24)).max(16),
            f: day,
            d: day,
            n: int.min(1),
            ok: day.optional(),
          })
          .strict(),
      )
      .max(300),
  })
  .strict();

/** Großpaket A S5c: höchstens so viele Texte warten auf „Später prüfen lassen“ (die ältesten fallen weg). */
export const USE_LATER_MAX = 6;
const useFrame = z.enum(['mail', 'slack', 'call', 'pitch', 'life']);

/** Ein Text, der ohne Claude geschrieben wurde und später geprüft wird (nur Belege, keine Planwirkung). `w` = [Pfad, Stufe beim Schreiben]. */
export const useLaterSchema = z
  .object({
    t: int.positive(),
    form: z.enum(['transfer', 'own']),
    frame: useFrame,
    sit: int.min(0).max(9),
    text: z.string().min(1).max(1200),
    spoken: z.boolean(),
    w: z.array(z.tuple([z.string().regex(/^(vocab|chunk)\//), int.min(0).max(7)])).min(1).max(5),
  })
  .strict();
export type UseLater = z.infer<typeof useLaterSchema>;

/** `vmod/use` (Großpaket A S5c): letzter Tag mit Alltags-Lage (einmal pro Woche) und die Liste „Später prüfen lassen“. */
export const vmodUseWriteSchema = z
  .object({ v: z.literal(1), life: day.nullable(), later: z.array(useLaterSchema).max(USE_LATER_MAX) })
  .strict();

/** `app/profile.vcfg` (plan.md §3.5). `mod` = Rückweg-Schalter für alle Geräte (§9.4). */
export const vcfgSchema = z
  .object({
    min: z.union([z.literal(10), z.literal(15), z.literal(20), z.literal(30)]),
    ret: z.union([z.literal(0.85), z.literal(0.9), z.literal(0.95)]),
    mod: z.union([z.literal(0), z.literal(1)]),
    w: z.object({ col: z.number().min(0).max(1), job: z.number().min(0).max(1), own: z.number().min(0).max(1), band: z.number().min(0).max(1) }).strict().optional(),
    rd: int.min(0).max(6).nullable().optional(),
    /** Großpaket A S6b-3: Anki-Modus (Aufdecken, nur Verstehen; A7/F3). Fehlt = aus. */
    anki: z.union([z.literal(0), z.literal(1)]).optional(),
    /** Satz vor dem Prüfen anhören (Lücke als kurzer Ton, Bild s2-13). Fehlt = an. */
    pre: z.union([z.literal(0), z.literal(1)]).optional(),
    /** Großpaket WT (Emrah 10.11.2026): Tagesziel in Wörtern (Abfragen) statt Minuten; 0 = nach Minuten wie bisher. Fehlt = WORDS_PER_DAY. */
    cnt: z.union([z.literal(0), z.literal(30), z.literal(40), z.literal(50), z.literal(60)]).optional(),
  })
  .strict();

/** `app/schema.vocabModule`: Versionsmarke der Umrechnung (§9.1). */
export const vocabModuleMarkSchema = z.object({ v: z.literal(1), t: int.positive(), state: z.enum(['dry', 'running', 'done']) }).strict();

/** Großpaket A S7c: höchstens so viele gekonnte Stichwörter merkt die Einstufung (5 Stufen × 8 Wörter = 40; Luft für spätere Stufen). */
export const PLACE_OK_MAX = 200;
/** `vmod/place` (Einstufung, Bild s3-04): Zeitpunkt, Grenze (Rang), je Stufe [von, Status, erkannt, gebildet], gekonnte Stichwörter. */
export const vmodPlaceWriteSchema = z
  .object({
    v: z.literal(1),
    t: int.positive(),
    edge: int.min(0).max(100_000),
    bands: z.array(z.tuple([int.min(0).max(100_000), z.enum(['ok', 'bad', 'skip']), int.min(0).max(6), int.min(0).max(2)])).max(PLACE_BANDS.length),
    ok: z.array(z.string().min(1).max(80)).max(PLACE_OK_MAX),
  })
  .strict();
export type PlaceDoc = z.infer<typeof vmodPlaceWriteSchema>;

// ---------------------------------------------------------------- Wörter-Pflege (Emrah 25.11.2026, docs/umbau/vokabeln/pflege.md)

/** Kartenpfad `vocab/<id>` oder `chunk/<id>`. */
const cardPath = z.string().regex(/^(vocab|chunk)\/[^/]{1,80}$/);
/** Kennung einer Pflege-Operation (Schlüssel in `ops`). */
export const CARE_ID = /^[a-z0-9][a-z0-9_-]{0,47}$/;
/** Weitere Teil-Dokumente neben `vmod/care` (wenn eines an 256 KiB heranreicht): Kennung ohne `vmod/`. */
export const CARE_PART = /^care-[a-z0-9-]{1,24}$/;
export const CARE_PARTS_MAX = 12;
/** Höchstens so viele Formen je Wortfamilie (Verb, Nomen, Adjektiv, Adverb und zwei weitere). */
export const FAM_MAX = 6;
/** Höchstens so viele verknüpfte Karten je Karte. */
export const REL_MAX = 12;
/** Höchstens so viele Einträge im Pflege-Verlauf einer Karte (`care`); der vollständige Auftrag bleibt in `vmod/care`. */
export const CARE_HIST_MAX = 50;

/** Wortart einer Form, wie der Lehrer sie schreibt (kurz oder lang); abgefragt werden nur Nomen, Verb, Adjektiv und Adverb. */
const famPos = z.enum(['noun', 'verb', 'adj', 'adv', 'adjective', 'adverb', 'phrasal verb', 'phrase', 'preposition', 'conjunction']);
/**
 * Eine Form der Wortfamilie (`famx` am Kartendokument): Wort, Wortart, deutsche Bedeutung und ein geprüfter Satz, in dem genau diese Form in
 * eckigen Klammern steht (*The [implementation] took three months.*). Die Klammer darf eine gebeugte Form tragen (*[implemented]*).
 */
export const famEntrySchema = z
  .object({
    form: z.string().trim().min(2).max(40),
    pos: famPos,
    de: z.string().trim().min(1).max(80).optional(),
    ex: z
      .string()
      .trim()
      .min(8)
      .max(200)
      .refine((s) => (s.match(/\[[^\]]+\]/g) ?? []).length === 1 && !/[[\]]/.test(s.replace(/\[[^\]]+\]/, '')), { message: 'genau eine [Form] im Satz' }),
  })
  .strict();
export type FamEntry = z.infer<typeof famEntrySchema>;
export const famListSchema = z.array(famEntrySchema).min(1).max(FAM_MAX);

/** Alt → neu je Feld einer Korrektur. `from: null` = Feld fehlt bzw. ist leer. */
const fixField = z.object({ from: z.string().max(400).nullable(), to: z.string().trim().min(1).max(400) }).strict();
const opBase = {
  /** Zeitpunkt des Auftrags (ms); angewendet wird in dieser Reihenfolge. */
  t: int.positive(),
  /** `open` wartet · `done` angewendet (oder war schon so) · `skip` übersprungen (alter Wert passt nicht mehr) · `err` Fehler. */
  st: z.enum(['open', 'done', 'skip', 'err']),
  /** Begründung des Lehrers (Deutsch, kurz). */
  why: z.string().max(200).optional(),
  /** Wer den Auftrag schrieb (z. B. `pflege@1`). */
  by: z.string().max(40).optional(),
  /** Vom Gerät beim Anwenden gesetzt: Zeitpunkt und Grund (`skip`/`err`, z. B. `stale`, `missing`). */
  at: int.positive().nullable().optional(),
  msg: z.string().max(80).nullable().optional(),
};
export const careFixSchema = z
  .object({
    ...opBase,
    k: z.literal('fix'),
    p: cardPath,
    /** Felder: `de`, `pos`, `ex`, `def` (englische Kurzdefinition, Mehrere Bedeutungen 30.11.2026) und `word` (Vokabel) bzw. `en` (Wendung). */
    set: z.partialRecord(z.enum(['de', 'word', 'en', 'pos', 'ex', 'def']), fixField).refine((s) => Object.keys(s).length > 0, { message: 'mindestens ein Feld' }),
    /**
     * Polierrunde 2 Q1 (Emrah F1 = A): deutsche Übersetzung des neuen Hauptsatzes `set.ex`. Die App legt sie unter dem Schlüssel des neuen Satzes
     * in `exDe` ab und behält den früheren Hauptsatz als `found` (Wortseite „Gefunden in“). Nur zusammen mit `set.ex`.
     */
    exDe: z.string().trim().min(4).max(300).optional(),
  })
  .strict()
  .refine((o) => o.exDe === undefined || o.set.ex !== undefined, { message: 'exDe nur mit set.ex' });
export const careMergeSchema = z
  .object({
    ...opBase,
    k: z.literal('merge'),
    keep: cardPath,
    drop: cardPath,
    /** Erwartete Stichwörter (Schutz gegen einen inzwischen anders belegten Pfad). */
    kw: z.string().min(1).max(80),
    dw: z.string().min(1).max(80),
    /** Emrahs „OK“ (Tag), ohne das nie zusammengeführt wird. */
    ok: day,
  })
  .strict()
  .refine((o) => o.keep !== o.drop, { message: 'keep und drop verschieden' });
export const careLinkSchema = z
  .object({
    ...opBase,
    k: z.literal('link'),
    /** Erwartete Stichwörter je Karte der Gruppe (2–6 Karten). */
    hs: z.record(cardPath, z.string().min(1).max(80)).refine((h) => Object.keys(h).length >= 2 && Object.keys(h).length <= 6, { message: '2–6 Karten' }),
    /** Lehrer-Hinweis „eigentlich ein Doppel“ (nur Vorschlag für Emrahs nächstes OK; ohne Wirkung in der App). */
    sm: z.boolean().optional(),
  })
  .strict();
export const careFamSchema = z
  .object({
    ...opBase,
    k: z.literal('fam'),
    p: cardPath,
    /** Erwartetes Stichwort der Karte. */
    w: z.string().min(1).max(80),
    /** Erwarteter bisheriger Stand von `famx` (`null` = noch keine Familie). */
    from: famListSchema.nullable(),
    fam: famListSchema,
  })
  .strict();
/** Höchstens so viele neue Bedeutungen je `sense`-Auftrag (Hauptkarte + 2 Geschwister = 3 Bedeutungen, docs/umbau/vokabeln/bedeutungen.md). */
export const SENSE_NEW_MAX = 2;
/** Wortarten einer Bedeutung (wie `word-senses@1`, kurz oder lang). */
const sensePosEnum = z.enum(['noun', 'verb', 'adj', 'adv', 'adjective', 'adverb', 'phrasal verb', 'phrase', 'preposition', 'conjunction']);
/** Satz einer neuen Bedeutung: englisch mit dem Stichwort (Fundstelle sucht die App, Klammern erlaubt), deutsche Übersetzung. */
const senseSent = z.object({ en: z.string().trim().min(12).max(300), de: z.string().trim().min(4).max(300), cue: z.string().trim().min(2).max(30).optional() }).strict();
/** Wortpartner einer neuen Bedeutung: Wendung, Deutsch, optional ein Satz mit genau einer `[Wendung]` (ohne Satz nur gespeichert, nie geübt). */
const senseCol = z
  .object({
    p: z.string().trim().min(2).max(60),
    de: z.string().trim().min(1).max(80),
    ex: z
      .string()
      .trim()
      .min(8)
      .max(220)
      .refine((x) => (x.match(/\[[^\]]+\]/g) ?? []).length === 1, { message: 'genau eine [Wendung]' })
      .optional(),
  })
  .strict();
export const senseEntrySchema = z
  .object({
    pos: sensePosEnum,
    de: z.string().trim().min(1).max(60),
    def: z.string().trim().min(3).max(160).optional(),
    /** Typisches Muster dieser Bedeutung (optional). */
    pat: z.string().trim().min(2).max(60).optional(),
    sents: z.array(senseSent).min(1).max(3),
    col: z.array(senseCol).max(4).optional(),
  })
  .strict();
export type SenseEntry = z.infer<typeof senseEntrySchema>;
/**
 * Neue Bedeutungen einer Karte (`sense`, Emrah 30.11.2026: eine Karte je Wort): als `mns` an DIESELBE Karte, höchstens 3 Bedeutungen insgesamt.
 * Die Karte selbst (Bedeutung 1) passt ein `fix` an (`de`, `pos`, `def`). Idempotent: eine Bedeutung mit gleicher `de` ist schon da.
 */
export const careSenseSchema = z
  .object({
    ...opBase,
    k: z.literal('sense'),
    p: z.string().regex(/^vocab\/[^/~]{1,76}$/),
    /** Erwartetes Stichwort der Hauptkarte. */
    w: z.string().min(1).max(80),
    senses: z.array(senseEntrySchema).min(1).max(SENSE_NEW_MAX),
    /** Optional: Reihenfolge nach Wichtigkeit danach (`mrk`; 0 = Karte, 1–2 = `mns`), z. B. `[1, 0, 2]`. */
    rank: z.array(int.min(0).max(2)).min(2).max(3).optional(),
  })
  .strict();
/** Wo der Satz einer Karte steht (`sent`): Claude-Sätze `wx`, gespeicherte Beispiele `xEx`, Satzbank `sb`, Wortpartner `col` (Satz `ex`). */
export const SENT_SRC = ['xEx', 'wx', 'sb', 'col'] as const;
/**
 * Einen Satz einer Karte stilllegen (`sent`): beim passenden Eintrag `bad: 1` und `why` (nie gelöscht; stillgelegte Sätze und Wortpartner kommen
 * in keiner Übung und auf keiner Seite mehr). `to`: Geschwister-Bedeutung derselben Gruppe, zu der der Satz als neuer Satz wandert.
 */
export const careSentSchema = z
  .object({
    ...opBase,
    k: z.literal('sent'),
    p: z.string().regex(/^vocab\/[^/]{1,80}$/),
    src: z.enum(SENT_SRC),
    /** Genauer Satztext (bei `col` der `ex` mit Klammern; ohne `ex` die Wendung `p`). Verglichen ohne Groß/klein, Satzzeichen und Klammern. */
    en: z.string().trim().min(2).max(300),
    to: z.string().regex(/^vocab\/[^/]{1,80}$/).optional(),
  })
  .strict()
  .refine((o) => o.to !== o.p, { message: 'to und p verschieden' });
/**
 * Karte pausieren oder wieder üben lassen (`rest`, Emrah 28.12.2026: seltene Wörter machen Pause). `on: true` = pausieren (`hidden`, Lernstand
 * bleibt vollständig), `false` = zurückholen. `w` (optional): erwartetes Stichwort. Hat Emrah die Karte nach dem Auftrag selbst pausiert oder
 * zurückgeholt, gewinnt seine Wahl.
 */
export const careRestSchema = z.object({ ...opBase, k: z.literal('rest'), p: cardPath, on: z.boolean(), w: z.string().min(1).max(80).optional() }).strict();
export const careOpSchema = z.union([careFixSchema, careMergeSchema, careLinkSchema, careFamSchema, careSenseSchema, careSentSchema, careRestSchema]);
export type CareOp = z.infer<typeof careOpSchema>;
export type CareStatus = CareOp['st'];

/** `vmod/care` und seine Teile: `{v: 1, ops: {Kennung: Operation}, parts?: [Teil-Kennungen]}`. Tolerant gelesen, je Operation geprüft. */
export const careDocSchema = z.looseObject({
  v: z.literal(1),
  ops: z.record(z.string(), z.unknown()).optional(),
  parts: z.array(z.string().regex(CARE_PART)).max(CARE_PARTS_MAX).optional(),
});
