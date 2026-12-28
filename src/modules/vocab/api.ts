import { dayKey, dayMinutes, logWarn, normGoalMin } from './shared';
import type { Writer } from './shared';
import { lexOf } from './data/lex';
import { type DayMark, partOf, planCount, type PlanEntry } from './domain/dayCount';
import { headwordOf } from './domain/dupes';
import { groupOf } from './domain/ladder';
import type { SessionKind } from './domain/session';
import type { DayPlan } from './domain/day';
import { countCfg, DEFAULT_CFG, type Lex, type VocabCfg } from './domain/types';
import { vcfgSchema } from './data/schemas';
import type { BridgeLex, BridgeUseInput, BridgeUseResult } from './data/bridge';
import type { VlogTuple } from './domain/vlog';
export type { RoundReport } from './domain/session';
export type { VocabAi, VocabLate } from './aiPort';
import type { VocabAi } from './aiPort';

// Wörter-Modul, Tür nach außen (plan.md §2.2). Andere Bereiche nutzen NUR diese Funktionen; sie planen nie selbst.
// V1: unsichtbar, hinter dem Schalter `app/profile.vcfg.mod` (Standard 0 = aus). Der alte Wörter-Bereich bleibt bis V5 aktiv und ist der Rückweg.
// Statisch nur leichte Teile (Erlaubnisliste in tests/unit/vocab/isolation.test.ts). Schwere Teile (Planer, Runde, Umrechnung) kommen per dynamischem Import, damit `todayBlock` keinen Planer-Code in die Einstiegsdatei zieht.

type Doc = Record<string, unknown>;

/**
 * Wörter-Minuten am Tag (UX-Neuanfang C, Emrah 02.11.2026: „mindestens 10 Minuten und immer 40 % vom Tagesziel“): aus dem Tagesziel
 * in `app/profile.goalMin`, nicht mehr aus `vcfg.min` (das Feld bleibt gespeichert und gilt für den Rückweg).
 */
export function wordsMinutes(profile: Doc | null | undefined, nowMs: number = Date.now()): number {
  // Kurzer Tag (2A, 04.11.2026): an einem Tag mit `app/profile.kt[heute] = 1` plant ein neu eingefrorener Wörter-Plan nur SHORT_DAY_WORDS_MIN.
  if (isShortDay(profile, nowMs)) return SHORT_DAY_WORDS_MIN;
  return dayMinutes(normGoalMin(profile?.goalMin)).words;
}

/** Ist heute ein kurzer Tag (`app/profile.kt[heute] = 1`)? */
export function isShortDay(profile: Doc | null | undefined, nowMs: number = Date.now()): boolean {
  const kt = profile?.kt;
  return !!kt && typeof kt === 'object' && !Array.isArray(kt) && (kt as Doc)[dayKey(nowMs)] === 1;
}

/** Neue Wörter am kurzen Tag höchstens so viele (die Regel „mindestens 5 ohne Rückstand“ gilt dann nicht, sonst würde der Tag nicht kurz). */
export const SHORT_DAY_NEW = 2;

/** Wörter-Minuten am kurzen Tag (gleich `SHORT_DAY_MIN` in domain/day.ts, geprüft in tests/unit/shortDay.test.ts). */
export const SHORT_DAY_WORDS_MIN = 5;

/** Einstellungen aus `app/profile` (vcfg + newPerDay), tolerant: Ungültiges fällt auf den Standard zurück. `min` = Wörter-Minuten aus dem Tagesziel. */
export function vocabCfg(profile: Doc | null | undefined): VocabCfg {
  const raw = profile && typeof profile.vcfg === 'object' ? vcfgSchema.safeParse(profile.vcfg) : null;
  const npd = profile && typeof profile.newPerDay === 'number' && [0, 2, 5, 10, 15].includes(profile.newPerDay) ? profile.newPerDay : DEFAULT_CFG.newPerDay;
  const min = wordsMinutes(profile);
  const short = isShortDay(profile);
  const newPerDay = short ? Math.min(npd, SHORT_DAY_NEW) : npd;
  const sh = { ...(short ? { short: true } : {}), ...focusOf(profile) };
  // Großpaket WT: auch ohne gespeicherte Wörter-Einstellungen gilt das Standard-Tagesziel in Wörtern (50), mit Zeit-Notbremse.
  if (!raw?.success) return { ...DEFAULT_CFG, ...countCfg(undefined, min, short), newPerDay, ...sh };
  const c = countCfg(raw.data.cnt, min, short);
  return { ...sh, min: c.min, cnt: c.cnt, ret: raw.data.ret, mod: raw.data.mod, newPerDay, restDow: raw.data.rd ?? null, anki: raw.data.anki === 1, pre: raw.data.pre !== 0, ...(raw.data.w ? { w: raw.data.w } : {}) };
}

/** „Alles gemischt“ gewählt? Fehlt die Angabe, gilt „Alltag zuerst“ (Emrah 28.12.2026). */
export const focusOf = (profile: Doc | null | undefined): Pick<VocabCfg, 'focus'> => (profile?.newFocus === 'mix' ? { focus: 'mix' } : {});

/** Kommen neue Wörter gerade nur aus Alltag und Unterricht? Dann ruht auch der tägliche Zulauf aus dem C1-Paket. */
export const everydayFirst = (profile: Doc | null | undefined): boolean => vocabModuleOn(profile) && !focusOf(profile).focus;

/** Ist das neue Modul eingeschaltet? (Rückweg-Schalter in der Datenbank, gilt auf allen Geräten.) */
export function vocabModuleOn(profile: Doc | null | undefined): boolean {
  return vocabCfg(profile).mod === 1;
}

export type TodayBlock = { min: number; due: number; fresh: number; why: string; done: boolean };

/**
 * Wörter-Block für Heute aus dem eingefrorenen `vmod/day` (kein Planer-Code). `doneOf(path)` sagt, ob ein Eintrag heute erledigt ist.
 * `null`, wenn es für heute noch keinen Plan gibt.
 */
export function todayBlock(dayDoc: Doc | null | undefined, nowMs: number, doneOf: (path: string, track: string) => boolean): TodayBlock | null {
  if (!dayDoc || dayDoc.d !== dayKey(nowMs) || !Array.isArray(dayDoc.plan)) return null;
  const plan = dayDoc.plan as [string, string, string][];
  const open = plan.filter(([p, tr]) => !doneOf(p, tr));
  const total = Math.max(1, plan.length);
  const min = typeof dayDoc.min === 'number' ? Math.round((dayDoc.min * open.length) / total) : 0;
  return { min, due: plan.filter((e) => e[1] !== 'n').length, fresh: plan.filter((e) => e[1] === 'n').length, why: typeof dayDoc.why === 'string' ? dayDoc.why : '', done: open.length === 0 };
}

/** Einträge des heutigen eingefrorenen Wörter-Plans aus `vmod/day` (`null` = kein Plan für diesen Lerntag). */
export function wordsDayPlan(dayDoc: Doc | null | undefined, day: string): PlanEntry[] | null {
  if (!dayDoc || dayDoc.d !== day || !Array.isArray(dayDoc.plan)) return null;
  return (dayDoc.plan as unknown[]).filter((e): e is [string, string, string] => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string');
}

/**
 * Heutigen Wörter-Plan lesen (für Heute, K11): der Pfad bleibt im Modul; der Aufrufer reicht nur das Lesen eines Dokuments herein
 * (`undefined` = fehlt oder unlesbar). Wirft bei Lesefehlern.
 */
export async function loadWordsDayPlan(read: (path: string) => Promise<Doc | undefined>, day: string): Promise<{ plan: PlanEntry[]; min: number | null } | null> {
  const { VMOD_DAY_PATH } = await import('./registry');
  const doc = await read(VMOD_DAY_PATH);
  const plan = wordsDayPlan(doc, day);
  return plan ? { plan, min: typeof doc?.min === 'number' && Number.isFinite(doc.min) ? doc.min : null } : null;
}

/**
 * Minuten der Wörter-Runde, wie Start der Runde, Heute und der gespeicherte Tagesplan sie nennen (Polierrunde 2 Q4 Punkt 3: EINE Regel, sonst
 * sagt Heute „ca. 18 Min.“ und die Runde „ca. 16 Min.“). Füllt der eingefrorene Plan die Wörter-Zeit fast (bis 1,5 Min. darunter), steht die
 * gewählte Wörter-Zeit da; nur eine deutlich kürzere Runde nennt ihre eigene Dauer.
 */
export function wordsMinShown(planMin: number, cfgMin: number): number {
  return planMin >= cfgMin - 1.5 ? cfgMin : Math.max(1, Math.round(planMin));
}

/**
 * Stand der Wörter für Heute (K11/K12/K13): dieselbe Zählregel wie der Zähler der Runde (`domain/dayCount.ts`), aus dem eingefrorenen
 * Plan und den Live-Dokumenten. `docOf(path)` liefert das Wort-Dokument; ausgeblendete und zusammengeführte Wörter zählen wie in der Runde nicht.
 */
export function wordsDayCount(plan: readonly PlanEntry[], day: string, docOf: (path: string) => Doc | null | undefined): { done: number; total: number } {
  const { done, total } = planCount(plan, (path) => dayMarkOf(docOf(path), day), day);
  return { done, total };
}

const dayStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
function dayMarkOf(doc: Doc | null | undefined, today: string): DayMark | null {
  if (!doc || doc.hidden === true) return null;
  const lex = doc.lex;
  if (!lex || typeof lex !== 'object' || Array.isArray(lex)) return null;
  const l = lex as Doc;
  if (typeof l.of === 'string' && l.of) return null;
  // Offener Lernschritt von heute: das Wort kommt heute noch einmal (ist die Runde zu Ende, gilt der Schritt auf Heute ohnehin als erledigt).
  const st = l.step as { n?: unknown; at?: unknown } | null | undefined;
  const open = !!st && typeof st.n === 'number' && typeof st.at === 'number' && dayKey(st.at) === today;
  return { day: dayStr(l.day), dayU: dayStr(l.dayU), intro: dayStr(l.intro), ...(open ? { part: partOf(st as { n: number }) } : {}) };
}

/** Stand eines Lexems (nur lesen): Stufe, Gruppe und beide Termine. */
export function lexemeState(doc: Doc | null | undefined): { lv: number; group: 'recognize' | 'onway' | 'produce'; u: number | null; b: number | null; isNew: boolean } | null {
  const lex = lexOf(doc);
  if (!lex) return null;
  return { lv: lex.lv, group: groupOf(lex.lv), u: lex.intro ? lex.u.due : null, b: lex.b?.due ?? null, isNew: lex.intro === null };
}

/**
 * „Wörter im Lernen“ aus EINER Quelle (Kap. 2 Nr. 2; ux-reviewer 05.11.2026 Nr. 14): eingeführte, nicht pausierte Wörter und Wendungen der
 * Wörter-App (`vocab/*`, `chunk/*` mit Lexem, ohne Verweis `of` und ohne leeren Kopf). Heute und der Reiter Wörter zählen damit dasselbe
 * (dort: Erkennst du + Auf dem Weg + Bildest du selbst).
 */
export function learningCount(collections: Iterable<readonly [kind: 'vocab' | 'chunk', docs: Iterable<readonly [string, Doc]>]>): number {
  let n = 0;
  for (const [kind, docs] of collections) {
    for (const [, doc] of docs) {
      const lex = lexOf(doc);
      if (!lex || lex.of || lex.intro === null || doc.hidden === true) continue;
      const head = kind === 'chunk' ? doc.en : doc.word;
      if (typeof head !== 'string' || !head.trim()) continue;
      n++;
    }
  }
  return n;
}

export type LexemeRef = { path: string; head: string };

/** Lexem zu einem Wort oder einer Wendung (Stichwort-Vergleich; Doppel führen zum führenden Lexem). */
export function findLexeme(text: string, docs: Iterable<readonly [string, Doc]>): LexemeRef | null {
  const want = headwordOf(text);
  if (!want) return null;
  // Mehrere Bedeutungen (S1): gleiches Stichwort in mehreren Karten → die erste Bedeutung (Hauptkarte, ohne `~n`) gewinnt.
  let sib: LexemeRef | null = null;
  for (const [path, doc] of docs) {
    if (!/^(vocab|chunk)\//.test(path)) continue;
    const head = path.startsWith('chunk/') ? doc.en : doc.word;
    if (typeof head !== 'string' || headwordOf(head) !== want) continue;
    const lex = lexOf(doc);
    if (/~\d$/.test(path) || lex?.sense) {
      sib ??= { path: lex?.of ?? lex?.sense ?? path, head };
      continue;
    }
    return { path: lex?.of ?? path, head };
  }
  return sib;
}

export type AddLexemeInput = { word: string; de: string; ex: string; pos?: string; src: string; kind?: 'vocab' | 'chunk'; core?: boolean; nowMs: number };
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/**
 * Neues Lexem mit Ursprungssatz (Pflicht, Kap. 15). Legt das Dokument nur an, wenn es fehlt (nie überschreiben); die Einführung plant das Modul.
 * Liefert den Pfad oder `null` (kein Satz, Wort fehlt im Satz nicht geprüft – das macht die Oberfläche in V3/V5).
 */
export async function addLexeme(writer: Writer, i: AddLexemeInput): Promise<string | null> {
  const word = i.word.trim();
  const ex = i.ex.trim();
  if (!word || !ex) return null;
  const kind = i.kind ?? 'vocab';
  const id = slug(word) || `w-${i.nowMs.toString(36)}`;
  const path = `${kind}/${id}`;
  const k: Lex['k'] = kind === 'chunk' ? 'ch' : word.includes(' ') ? 'col' : 'w';
  const { emptyLex } = await import('./domain/planner');
  const lex = emptyLex(k, i.core ? 'core' : 'edge', i.nowMs);
  const doc: Doc =
    kind === 'chunk'
      ? { id, en: word, de: i.de, src: i.src, created: i.nowMs, ex, lex }
      : { id, word, de: i.de, ex, pos: i.pos ?? '', src: i.src, added: dayKey(i.nowMs), order: i.nowMs, state: 'new', col: [], lex };
  const r = await writer.createIfMissing(path, doc);
  return r === 'created' || r === 'exists' ? path : null;
}

/**
 * Mehrere Bedeutungen je Wort (Emrah 30.11.2026, eine Karte je Wort): nach dem Speichern eines NEUEN Worts im Hintergrund die wichtigen Bedeutungen
 * holen und als `mns` an dieselbe Karte schreiben (`ui/senses.ts`, nachgeladen). Liefert die Zahl der ergänzten Bedeutungen. Wirft nie; ohne
 * Claude, mit ausgeschalteter Wörter-App oder bei Fehlern passiert nichts Sichtbares (nur Protokoll).
 */
export async function addWordSenses(path: string, ai: VocabAi): Promise<number> {
  try {
    const { startSenses } = await import('./ui/senses');
    return (await startSenses(path, ai)).added;
  } catch (err) {
    logWarn('vocab:senses', err, path);
    return 0;
  }
}

/** Arten der Runde (`startSession`): Pflicht, „Noch 5“, freies Üben, Abend-Check, Wochen-Check, „Dieses Wort üben“, Fehlwörter. */
export type { SessionKind };

/** Runde starten: lädt Planer und Runde nach (eigenes Stück im Build). */
export async function startSession(kind: SessionKind, o: { docs: Iterable<readonly [string, Doc]>; dayDoc: Doc | null; profile: Doc | null; nowMs: number; paths?: string[] }) {
  const [{ Catalog }, { SessionRun }] = await Promise.all([import('./domain/catalog'), import('./domain/session')]);
  const items = [];
  let i = 0;
  for (const [path, doc] of o.docs) {
    const lex = lexOf(doc);
    if (lex && doc.hidden !== true) items.push({ path, lex, order: typeof doc.order === 'number' ? doc.order : i++ });
  }
  const cat = new Catalog(items);
  const plan = o.dayDoc && o.dayDoc.d === dayKey(o.nowMs) ? (o.dayDoc as unknown as DayPlan) : null;
  return { cat, run: new SessionRun(kind, cat, plan, o.nowMs, { cfg: vocabCfg(o.profile), ...(o.paths ? { paths: o.paths } : {}) }) };
}

export type Evidence = { lexeme: string; kind: 'seen' | 'recalled' | 'used'; src: string; ok: boolean; typed: boolean; cued: boolean; text?: string; t: number };

/** Umgebung eines Belegs: Schreibweg, Gerätekennung, Bestand, Profil und (Pflicht-Schutz) das eingefrorene `vmod/day`. */
export type EvidenceCtx = { writer: Writer; device: string; docs: Iterable<readonly [string, Doc]>; profile: Doc | null; dayDoc?: Doc | null };

/** Ohne mitgegebene Umgebung: `legacy` = der alte Weg des Aufrufers (z. B. `saveCard`); er läuft nur, wenn das Wörter-Modul aus ist. */
export type EvidenceOpts = { legacy?: () => Promise<unknown> };

/** Steht das Lexem im heute eingefrorenen Wörter-Plan (`vmod/day`)? */
function inTodayPlan(dayDoc: Doc | null | undefined, lexeme: string, t: number): boolean {
  if (!dayDoc || dayDoc.d !== dayKey(t) || !Array.isArray(dayDoc.plan)) return false;
  return dayDoc.plan.some((x) => Array.isArray(x) && x[0] === lexeme);
}

/**
 * Die eine Meldefunktion für andere Bereiche (plan.md §2.2). Planwirkung nur, wenn: abgerufen oder benutzt, getippt, das Lexem war NICHT
 * sichtbar, an diesem Lerntag noch keine Planwirkung, Abrufwahrscheinlichkeit < 0,95 und (M0, Kap. 15) das Lexem steht NICHT im heute
 * eingefrorenen Pflichtplan – ein freiwilliger Beleg zählt nie zur Pflicht. Dann richtig → Good, falsch → Again. Sonst nur ein Beleg im Verlauf
 * (N6). Jede Verlaufszeile trägt `FLAG.ext`. Liefert, ob der Plan verändert wurde.
 *
 * M0: Ohne `EvidenceCtx` holt die Tür Schreibweg, Gerät, Bestand, Profil und `vmod/day` selbst (nachgeladen: `ui/evidenceCtx`, nie statisch).
 * Ist das Modul aus (`vocabModuleOn`), läuft nur `legacy` (der alte Weg bleibt der Rückweg). Ist es an, läuft `legacy` nie: ein zusätzliches
 * `saveCard` ließe das Nachholen (`doc.last > lex.sync`) die Antwort ein zweites Mal buchen.
 */
export async function reportEvidence(e: Evidence, o?: EvidenceCtx | EvidenceOpts): Promise<boolean> {
  let ctx: EvidenceCtx;
  if (o && 'writer' in o) ctx = o;
  else {
    const { evidenceCtx } = await import('./ui/evidenceCtx');
    const live = await evidenceCtx();
    // Ohne Schreibweg oder mit ausgeschaltetem Modul gilt der alte Weg des Aufrufers (er prüft den Schreibweg selbst).
    if (!live || !vocabModuleOn(live.profile)) {
      if (o?.legacy) await o.legacy();
      return false;
    }
    ctx = live;
  }
  const [{ evidencePlans, FLAG }, { Catalog }, { writeAnswer, writeVlog }, { tuple }] = await Promise.all([import('./domain/planner'), import('./domain/catalog'), import('./data/store'), import('./domain/vlog')]);
  const items = [];
  let i = 0;
  for (const [path, doc] of ctx.docs) {
    const lex = lexOf(doc);
    if (lex) items.push({ path, lex, order: i++ });
  }
  const cat = new Catalog(items);
  const lex = cat.get(e.lexeme)?.lex ?? null;
  const deps = { writer: ctx.writer, device: ctx.device };
  const answer = { t: e.t, form: 'gap' as const, outcome: e.ok ? ('ok' as const) : ('wrong' as const), hint: 0, ms: 0, fk: 0, sentence: null, flags: FLAG.ext };
  if (lex && evidencePlans(lex, e, { inPlan: inTodayPlan(ctx.dayDoc, e.lexeme, e.t) })) {
    const r = await writeAnswer(deps, e.lexeme, answer, { cfg: vocabCfg(ctx.profile), cat, med: {}, planned: true });
    return !!r && r.booked.length > 0;
  }
  if (lex) await writeVlog(deps, [tuple({ t: e.t, path: e.lexeme, track: 0, form: e.typed ? 'gap' : 'choice', note: 0, outcome: e.ok ? 'ok' : 'wrong', ms: 0, fk: 0, hint: 0, sentence: null, lv: lex.lv, flags: FLAG.ext })], ctx.device);
  return false;
}

/**
 * Heute legt einen neuen Tagesplan an: Wörter-Tagesplan gleich mit einfrieren und seine Minuten liefern (Befund ux 4b Nr. 1), damit Block 1
 * dieselbe Zahl nennt wie der Start der Runde. Nachgeladen wie die Bildschirme. `null` = nicht möglich, dann gilt die gewählte Wörter-Zeit.
 */
export function prepareDay(aiReady?: () => boolean): Promise<number | null> {
  const p = (async () => {
    await catchUpDone();
    const { prepareDay: run } = await import('./ui/LearnScreen');
    return run(aiReady);
  })();
  preparing = p;
  void p.then(
    () => {
      if (preparing === p) preparing = null;
    },
    () => {
      if (preparing === p) preparing = null;
    },
  );
  return p;
}

/** Laufendes Vorab-Einfrieren (nach dem Öffnen, nach dem Einschalten der Wörter-App). */
let preparing: Promise<number | null> | null = null;

/**
 * Wartet auf ein laufendes Vorab-Einfrieren des heutigen Wörter-Plans (sofort fertig, wenn keines läuft). Wirft nie. „Heute nur kurz“ verkleinert
 * erst danach – sonst fand das Verkleinern noch keinen Plan, und das Einfrieren mit dem Profil OHNE kurzen Tag legte danach den vollen Plan ab
 * (Polierrunde 2 Q4 Punkt 8, b10 „Kurzer Tag“).
 */
export function prepareDone(): Promise<void> {
  const p = preparing;
  return p ? p.then(() => undefined, () => undefined) : Promise.resolve();
}

/** Kurzer Tag (2A, 04.11.2026): den heutigen Wörter-Plan einmal verkleinern (ca. 5 Minuten). Liefert die neuen Minuten oder `null`. Nachgeladen. */
export async function shrinkToday(writer: Writer, nowMs: number): Promise<number | null> {
  const { shrinkToday: run } = await import('./data/shrink');
  return run(writer, nowMs);
}

/** V3: Bildschirme der neuen Lernrunde, nur nachgeladen (nie statisch, Ladezeit-Test). Der Bereich Wörter hängt sie hinter `vcfg.mod = 1` ein. */
export function loadScreens() {
  return import('./ui/LearnScreen');
}

/** Wort-Seite (Großpaket A S6): eigene Teil-Datei, erst beim Öffnen geladen. */
export function loadWordPage() {
  return import('./ui/WordPage');
}

/** Übersicht und Einstellungen Wörter (Großpaket A S6): eigene Teil-Datei, erst beim Öffnen geladen. */
export function loadOverview() {
  return import('./ui/Overview');
}

/** Nachgekommene Ergebnisse eigener Sätze (Offensive O8): in der Teil-Datei der Runde (keine zusätzlichen Dateien). */
export function loadLate() {
  return import('./ui/LearnScreen');
}

/** Reiter Wörter im neuen Aussehen (Großpaket B3): Üben-Karte, Suche, Liste, freie Runden. Eigene Teil-Datei, erst beim Öffnen geladen. */
export function loadHome() {
  return import('./ui/Home');
}

/** Einstufungstest (Großpaket A S7c): eigene Teil-Datei, erst beim Öffnen geladen. */
export function loadPlace() {
  return import('./ui/PlaceScreen');
}

/** „Neue Wörter-App einschalten“ (plan.md §9.3/9.4): Probelauf, Übernehmen, Rückweg. Eigene Teil-Datei, erst in Einstellungen › Wortschatz geladen. */
export function loadSwitch() {
  return import('./ui/SwitchPanel');
}

/** Automatisch einschalten beim App-Start (Emrah 02.11.2026): Umrechnung und Schalter, eigene Teil-Datei, nie in der Einstiegsdatei. */
export function loadAutoSwitch() {
  return import('./ui/switch');
}

/**
 * Nachholen beim Start (Emrah 04.11.2026): Antworten aus dem alten Wörter-Bereich (z. B. die alte App am Vormittag) werden übernommen, bevor
 * der Wörter-Tagesplan eingefroren wird. `prepareDay` und der Start der Runde warten darauf (`catchUpDone`).
 */
let catchUpP: Promise<unknown> | null = null;
let starter: (() => Promise<unknown>) | null = null;
export function startCatchUpOnce(run: () => Promise<unknown>): Promise<unknown> {
  // Kein stiller Fehler: `run` protokolliert selbst (autoSwitch `logError`); hier nur, damit Wartende nie hängen bleiben.
  catchUpP ??= run().catch(() => null);
  return catchUpP;
}
/** Der Start des Nachholens (autoSwitch): so kann eine Runde, die vor dem ersten Abgleich startet, es selbst anstoßen (data-guard 04.11.2026). */
export function registerCatchUp(run: () => Promise<unknown>): void {
  starter = run;
}
/** Wartet auf das Nachholen dieses Starts; ist es noch nicht angestoßen, stößt es an (die Wächter prüft `startCatchUp` selbst). */
export const catchUpDone = (): Promise<unknown> => catchUpP ?? (starter ? startCatchUpOnce(starter) : Promise.resolve(null));

/** Zahl der Fehlwörter der letzten 14 Lerntage (Runde `mistakes`, dieselbe Rechnung wie im Wörter-Reiter). Nachgeladen, nie in der Einstiegsdatei. */
export async function countMistakes(nowMs: number): Promise<number> {
  const { readMistakes } = await import('./ui/mistakes');
  return (await readMistakes(nowMs)).length;
}

// ---------------------------------------------------------------- P4 „Anwenden als Brücke“ (13.11.2026), rein ergänzend

export type { BridgeLex, BridgeUseInput, BridgeUseResult } from './data/bridge';

/**
 * Lexeme für die Zielwahl der Brücken-Sätze (Anwenden): Stufe, Einführungstag, letzter Übungstag laut Verlauf `vlog` (die letzten zwei
 * Lerntage, träge gelesen), eigene geprüfte Sätze, gelernte Bedeutung, Kartensatz. Nur lesen. `null` = Wörter-App aus oder kein Zugriff
 * (dann nimmt Anwenden die Wörter des alten Wegs). Nachgeladen.
 */
export async function loadBridgeWords(nowMs: number = Date.now()): Promise<BridgeLex[] | null> {
  // EIN nachgeladenes Stück (Umgebung, Zielwahl, Verlauf), damit die Brücke die übrigen Stücke der Wörter-App nicht neu aufteilt.
  const { bridgeCtx, bridgeWordsOf, readVlogRecent } = await import('./ui/bridgeCtx');
  const ctx = await bridgeCtx();
  if (!ctx || !vocabModuleOn(ctx.profile)) return null;
  // Ist der Verlauf nicht lesbar, gelten die Tagesmarken der Lexeme (`bridgeWordsOf`): lieber eine etwas gröbere Wahl als keine.
  const vlog = await readVlogRecent(ctx.read, nowMs, 2).catch((err: unknown): VlogTuple[] => {
    logWarn('vocab:bridge', err, 'vlog');
    return [];
  });
  return bridgeWordsOf(ctx.docs, vlog, nowMs);
}

/**
 * Rückfluss eines von Claude beurteilten Brücken-Satzes an die Wörter-App (`data/bridge.ts`): Verlaufseintrag, „richtig“ ab Stufe 5 einmal je
 * Lerntag als eigener geprüfter Satz (Stufe 7) samt „Deine Sätze“, Planwirkung nur außerhalb des heutigen Pflichtplans. `null` = nichts gebucht
 * (Wörter-App aus, kein Schreibweg, Lexem unbekannt, schon gebucht). Wirft nie wegen eines fehlenden Lexems; Schreibfehler gehen an den Aufrufer.
 */
export async function reportBridgeUse(i: BridgeUseInput): Promise<BridgeUseResult | null> {
  const { bridgeCtx, bookBridgeUse } = await import('./ui/bridgeCtx');
  const ctx = await bridgeCtx();
  if (!ctx || !vocabModuleOn(ctx.profile)) return null;
  return bookBridgeUse({ writer: ctx.writer, device: ctx.device }, i, { docs: ctx.docs, cfg: vocabCfg(ctx.profile), dayDoc: ctx.dayDoc ?? null });
}
