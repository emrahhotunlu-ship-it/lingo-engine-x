import { addDays, dayKey, dayStartOf, daysBetween } from '../shared';
import { type Catalog, danger, dueOn, formFor as formForLex, formMs, freshOk, isNewLex } from './catalog';
import { pickFresh } from './fresh';
import { learnedOn } from './ladder';
import { safeDays } from './tracks';
import type { Form, FormStats, Lex, TrackKey, VocabCfg } from './types';

// Wörter-Modul V1: Tagesplan, eingefroren je Lerntag (`vmod/day`, Kap. 15; plan.md §4.4; M12, M13, M21).
//  - Offensive O1 (23.12.2026, Befunde B2/B3): Ein Rückstand wird ABGEBAUT, nicht mehr verschoben. Vorher legte der Plan täglich 20–30 Randwörter
//    auf die nächsten Tage (`lex.mv`, bis zu dreimal); dort lagen sie wieder ungeübt, 146 Karten waren im Mittel 18 Tage überfällig. Jetzt bleibt
//    fällig, was fällig ist; der Plan füllt die Wörter-Zeit in der Reihenfolge von `orderDue`. Reicht die Zeit nicht für alles, bekommen Wörter,
//    die noch sicher sitzen (fällig nur wegen des Abstands-Deckels), einmal den Termin, an dem sie zu kippen beginnen (`safeUntil`). Das Feld
//    `lex.mv` alter Stände bleibt stehen und hat keine Wirkung mehr.
//  - Politur P2 (Emrah 13.11.2026, E3 „A: Wiederholungen zuerst“; ersetzt „das Kontingent kommt immer“ vom 08.11.): Im Minuten-Modus kommen
//    die WIEDERHOLUNGEN ZUERST. Der erste Abruf nach dem Einführungstag („gestern gelernt“) steht immer im Plan. Die Wiederholungen bekommen
//    mindestens 60 % der Wörter-Zeit (`REVIEW_SHARE`) und alles darüber hinaus, was sie brauchen – bis auf den Platz für die Mindestzahl neuer
//    Wörter. Neue = was übrig bleibt: mindestens `MIN_NEW` (bei sehr kurzer Wörter-Zeit 1), höchstens das Tempo des Tages (`newPerDay`,
//    domain/tempo.ts). Vorher rechnete der Plan „Zeit − neue × Kosten“: bei Tagesziel 30/35 blieben 10 neue und 1 Wiederholung (Prüfbericht S1).
//    Bei Tempo 0 keine neuen (Emrahs Antwort 5). Nie zwei verwechselbare neue am selben Tag, nie eine Kollokation am Einführungstag ihres Kernworts.
//  - „25 Min., etwa 5 Wörter“ (Emrah 28.12.2026): Ab `NEW_FULL_MIN` Wörter-Minuten (Tagesziel 25) sind es fünf neue am Tag statt drei. Vorher kamen
//    drei, weil bei Rückstand nur die Mindestzahl `MIN_NEW` reserviert war und das Tempo nach vielen Fehlern auf seine Untergrenze (auch drei) fiel.
//    Weniger werden es nur bei echtem Rückstand (`backlogDays`: so viele Tage bräuchte er allein für die gefährdeten Wörter) oder schlechtem Behalten
//    (domain/tempo.ts), nie unter zwei. Die Wörter-Zeit bleibt der Deckel: die Wiederholungen bekommen den Rest, die gefährdetsten zuerst.
//  - „Fokus 80 % auf die Basis-Alltagswörter“ (Emrah 28.12.2026, abends; „Alltag zuerst“, Minuten-Modus): Mindestens `EVERYDAY_SHARE` der Wörter-Zeit
//    gehört den Alltagswörtern: erst ihre Wiederholungen, die übrige Zeit bekommen neue (bis `EVERYDAY_NEW_MAX`, gebremst nur von ihrem eigenen Rückstand).
//    Alles andere – ältere Wiederholungen und höchstens ein neues Wort aus Unterricht oder eigenen Funden – teilt sich höchstens den Rest. Was dort nicht
//    drankommt, bleibt fällig und wartet; es bremst die Alltagswörter nicht und erscheint nicht als „verteilt auf die nächsten Tage“.
//  - Wörter-Zahl-Modus (`cfg.cnt`, Großpaket WT): unverändert – jedes Wort zählt 1, das ganze Kontingent neuer Wörter kommt.

export const BACKLOG_BUDGETS = 1;
export const SPREAD_DAYS = 7;
/** Ziel neuer Wörter je Lerntag auch bei Rückstand, soweit sie in den Anteil passen, der nicht den Wiederholungen gehört (`minNewFor`; wenn das Tempo sie erlaubt). */
export const MIN_NEW = 3;
/** Ziel neuer Wörter je Lerntag ab so vielen Wörter-Minuten (Tagesziel 25 Minuten = 18 Wörter-Minuten). */
export const NEW_FULL = 5;
export const NEW_FULL_MIN = 17;
/** … und nie weniger als so viele. */
export const NEW_LOW = 2;
/** Je Schwelle (Tage Arbeit an gefährdeten Wörtern) kommt ein neues Wort weniger (learning-scientist 28.12.2026, Nr. 2). */
export const BACKLOG_STEPS: readonly number[] = [2, 3, 4];
/**
 * Höchstens so viele neue Wörter am Tag passen auf Dauer in die Wörter-Zeit: fünf, bei mehr Zeit eins je 3,5 Minuten (jedes neue Wort zieht in den
 * nächsten Wochen Wiederholungen nach sich). Damit beginnt das Tempo (domain/tempo.ts); gut behalten hebt es an.
 */
export const newTarget = (minutes: number, everyday = false): number =>
  everyday ? Math.min(EVERYDAY_NEW_MAX, Math.max(NEW_FULL, Math.floor(minutes * EVERYDAY_NEW_PER_MIN))) : Math.max(NEW_FULL, Math.floor(minutes / 3.5));
/** „Alltag zuerst“ (Emrah 28.12.2026: „Fokus 80 % auf die Basis-Alltagswörter“): dieser Anteil der Wörter-Zeit gehört ihnen (neue und Wiederholungen). */
export const EVERYDAY_SHARE = 0.8;
/** … höchstens so viele neue am Tag: so viele, wie in die 80 % passen, solange es noch kaum Wiederholungen von ihnen gibt (rund 75 Sekunden je Wort). */
export const EVERYDAY_NEW_MAX = 10;
const EVERYDAY_NEW_PER_MIN = 0.64;
/** Anteil der Wörter-Zeit, der den Wiederholungen mindestens gehört. */
const reviewShare = (budgetMs: number): number => (budgetMs >= NEW_FULL_MIN * 60_000 ? REVIEW_SHARE_FULL : REVIEW_SHARE);
/** Bei Rückstand (`safeUntil`): bis zu dieser Abrufwahrscheinlichkeit darf ein Wort ab dieser Stufe warten, höchstens so viele Tage nach der letzten Abfrage. */
export const BACKLOG_RET = 0.85;
export const BACKLOG_MIN_LV = 3;
export const WAIT_MAX_DAYS = 30;
/** … neue Wörter (eingeführt vor weniger als so vielen Tagen) erst nach so vielen Lerntagen mit freiem richtigem Abruf. */
export const WAIT_MIN_AGE = 30;
export const WAIT_MIN_EV = 2;
/** So viele Lerntage nach einem Fehler hat das Wort Vorrang. */
export const MISSED_DAYS = 3;
/** Jeder so vielte Platz gehört dem am längsten wartenden Wort. */
export const OLDEST_EVERY = 5;
/** Politur P2 (E3): mindestens dieser Anteil der Wörter-Zeit gehört den Wiederholungen. */
export const REVIEW_SHARE = 0.6;
/** … mit fünf neuen Wörtern am Tag die Hälfte. */
export const REVIEW_SHARE_FULL = 0.5;

/**
 * Mindestzahl neuer Wörter an einem Lerntag im Minuten-Modus: `MIN_NEW` (ab `NEW_FULL_MIN` Minuten `NEW_FULL`, bei Rückstand weniger), aber nie mehr als das Tempo und nie mehr, als in den Anteil passt,
 * der nicht den Wiederholungen gehört – bei sehr kurzer Wörter-Zeit (kurzer Tag) 1, damit an keinem Lerntag gar kein neues Wort kommt (Kap. 15).
 */
export function minNewFor(quota: number, budgetMs: number, nc: number, backlogDays = 0): number {
  if (quota <= 0) return 0;
  const full = budgetMs >= NEW_FULL_MIN * 60_000;
  const want = full ? Math.max(NEW_LOW, NEW_FULL - BACKLOG_STEPS.filter((d) => backlogDays > d).length) : MIN_NEW;
  const fit = nc > 0 ? Math.floor(((1 - reviewShare(budgetMs)) * budgetMs) / nc) : want;
  return Math.min(quota, Math.max(1, Math.min(want, fit)));
}

/** Echter Rückstand: so viele Tage bräuchte er für die Wörter, die nicht warten dürfen (`riskMs`), wenn täglich fünf neue dazukommen. */
export function backlogDays(riskMs: number, budgetMs: number, nc: number): number {
  return riskMs / Math.max(REVIEW_SHARE_FULL * budgetMs, budgetMs - NEW_FULL * nc);
}

/** So viel der Wörter-Zeit dürfen die Wiederholungen belegen: alles bis auf den Platz der Mindestzahl neuer Wörter, nie unter ihrem Anteil (`reviewShare`). */
export function reviewCapMs(quota: number, budgetMs: number, nc: number, backlog = 0): number {
  return Math.max(reviewShare(budgetMs) * budgetMs, budgetMs - minNewFor(quota, budgetMs, nc, backlog) * nc);
}

/**
 * Neue Wörter eines Lerntags im Minuten-Modus (eine Regel für Tagesplan und Vorschau, domain/overview.ts): was nach den Wiederholungen
 * (`reviewMs`) übrig bleibt, mindestens `minNewFor`, höchstens das Tempo `quota`.
 */
export function freshFor(x: { quota: number; budgetMs: number; reviewMs: number; nc: number; backlog?: number }): number {
  if (x.quota <= 0) return 0;
  const room = Math.max(0, x.budgetMs - x.reviewMs);
  return Math.min(x.quota, Math.max(minNewFor(x.quota, x.budgetMs, x.nc, x.backlog), x.nc > 0 ? Math.floor(room / x.nc) : 0));
}
/** Vorgezogen (M15): bis zu dieser Zahl Lerntage voraus, nur solange der Plan unter AHEAD_FILL × Zielzeit liegt. */
export const AHEAD_DAYS = 2;
export const AHEAD_FILL = 0.9;
/** Nur Lexeme mit einem Abstand von mindestens so vielen Tagen werden vorgezogen (ein 1-Tages-Abstand früher geprüft bringt nichts). */
export const AHEAD_MIN_IVL = 7;
/** Vorlauf höchstens 15 % des Abstands (learning-scientist V1, Befund 2): 7–13 Tage → 1 Tag, ab 14 Tagen 2 Tage. */
export const aheadDays = (sd: number): number => Math.min(AHEAD_DAYS, Math.max(1, Math.floor(0.15 * sd)));
const startOfOffset = (day: string, n: number): number => dayStartOf(addDays(day, n));

/** Ein Eintrag im eingefrorenen Plan: Pfad, Spur (`n` = neu), Form. */
export type PlanEntry = [string, TrackKey | 'n', Form];
/** `sp` (V3 Schritt 4): Rückstand, der heute nicht drankommt, je Lerntag (verschoben bzw. als Kernwort morgen zuerst); fehlt ohne Rückstand. */
/** `ry` (Großpaket A S6): Ziel-Behaltensrate junger Wörter für diesen Lerntag, wenn die App nachsteuert („Junge Wörter früher“). */
export type DayPlan = { d: string; plan: PlanEntry[]; min: number; due: number; fresh: number; ahead: number; moved: number; why: string; sp?: [string, number][]; ry?: number };

/** Neuer Termin für ein gefestigtes Wort, das noch sitzt (nur bei Rückstand): der Tag, an dem es zu kippen beginnt (`safeUntil`). */
export type Move = { path: string; day: string; to: string };

/** Der erste Abruf nach der Einführung gilt so viele Lerntage als „immer im Plan“ (danach ordnet ihn die Gefährdung ohnehin nach vorn). */
export const FIRST_RECALL_DAYS = 3;

/**
 * Steht der erste Abruf nach dem Einführungstag noch aus („gestern gelernt, heute zum ersten Mal wieder“)? Eingeführt in den letzten
 * `FIRST_RECALL_DAYS` Lerntagen vor `day` und seither nicht gebucht. Diese Abrufe stehen immer im Tagesplan und kommen zuerst: ohne sie ist
 * das neue Wort nach zwei Tagen wieder weg. Übernommene Wörter (älterer Einführungstag) fallen nicht darunter.
 */
export function firstRecallOpen(l: Pick<Lex, 'intro' | 'day'>, day: string): boolean {
  return l.intro !== null && l.intro < day && daysBetween(l.intro, day) <= FIRST_RECALL_DAYS && (l.day === null || l.day <= l.intro);
}

/** Zuletzt falsch beantwortet (Abstand 1 Tag) und höchstens `MISSED_DAYS` Lerntage her. */
function missedLately(l: Lex, day: string): boolean {
  const tr = l.b ?? l.u;
  return tr.last !== null && tr.sd <= 1 && tr.reps > 1 && daysBetween(dayKey(tr.last), day) <= MISSED_DAYS;
}

type Ranked = { path: string; lex: Lex; r: number; first: boolean };

/**
 * Bis zu welchem Lerntag darf dieses fällige Wort bei Rückstand warten? `null` = gar nicht. Fällig ist es dann nur wegen des Abstands-Deckels
 * (cap.ts): eine Vorsicht, die bei Rückstand den länger wartenden Wörtern die Zeit wegnimmt.
 *  - Gefestigt (ab Stufe `BACKLOG_MIN_LV`) und rechnerisch mindestens `BACKLOG_RET`: bis es darauf fällt, höchstens `WAIT_MAX_DAYS` nach der
 *    letzten Abfrage. Im echten Verlauf (Nov/Dez 2026) war die Trefferquote dort nach 15 und mehr Tagen so gut wie nach 1–3 Tagen (je rund 74 %).
 *  - Jung (Stufe 1–2 oder neu: `WAIT_MIN_AGE`, `WAIT_MIN_EV`): nie. FSRS lag dort klar zu hoch (vorhergesagt ≥ 90 %, richtig 55–70 %).
 *  - Nie: erster Abruf nach der Einführung, zuletzt falsch (Abstand 1 Tag), offene Verwechslung.
 */
export function safeUntil(l: Lex, day: string, ret: number): string | null {
  if (l.ct || l.lv < BACKLOG_MIN_LV) return null;
  // Neues Wort: Stufe 3 ist schon am Einführungstag erreichbar, FSRS lag bei neuen Wörtern klar zu hoch (learning-scientist O1).
  if (l.intro === null || (daysBetween(l.intro, day) < WAIT_MIN_AGE && l.ev.f.length < WAIT_MIN_EV)) return null;
  const end = dayStartOf(addDays(day, 1));
  let to: string | null = null;
  // Jede heute fällige Spur muss für sich sicher sein (data-guard O1: ein Fehler nur beim Verstehen lässt Benutzen stark aussehen).
  for (const tr of [l.u, l.b]) {
    if (!tr || tr.due >= end) continue;
    if (tr.last === null || !(tr.s > 0) || tr.sd < 2) return null;
    const at = addDays(dayKey(tr.last), Math.min(WAIT_MAX_DAYS, safeDays(tr, Math.min(ret, BACKLOG_RET))));
    if (at <= day) return null;
    if (to === null || at < to) to = at;
  }
  return to;
}

/**
 * Reihenfolge der Fälligen (Offensive O1, Befund B3): erste Abrufe („gestern gelernt“) · zuletzt falsche · gefährdete Wörter · was noch sicher sitzt. Unter den
 * gefährdeten die Kernwörter, dann, was am ehesten noch zu retten ist (höchste Abrufwahrscheinlichkeit: weniger Fehler, mehr Wörter in derselben Zeit); jeder
 * `OLDEST_EVERY`. Platz gehört dem am längsten wartenden Wort, damit keins liegen bleibt. Passt alles in den Tag, ändert die
 * Reihenfolge nichts daran, was drankommt.
 */
export function orderDue<T extends Ranked>(due: readonly T[], ret: number, day: string): T[] {
  const by = (key: (x: T) => number) => (a: T, b: T) => key(a) - key(b) || a.path.localeCompare(b.path);
  const first = due.filter((x) => x.first).sort(by((x) => x.r));
  // Zuletzt falsch: „kommt morgen wieder“ gilt, bevor ältere Wörter Zeit bekommen (learning-scientist O1).
  const missed = due.filter((x) => !x.first && missedLately(x.lex, day)).sort(by((x) => x.r));
  const rest = due.filter((x) => !x.first && !missedLately(x.lex, day));
  const safe = rest.filter((x) => safeUntil(x.lex, day, ret)).sort(by((x) => x.r));
  const risk = rest.filter((x) => !safeUntil(x.lex, day, ret));
  const save = [...risk].sort(by((x) => (x.lex.pri === 'core' ? 0 : 1) - x.r / 2));
  const oldest = [...risk].sort(by((x) => (x.lex.b ?? x.lex.u).last ?? 0));
  const out: T[] = [];
  const seen = new Set<string>();
  const take = (l: T[]) => {
    let x: T | undefined;
    while ((x = l.shift()) && seen.has(x.path));
    if (x) {
      seen.add(x.path);
      out.push(x);
    }
  };
  while (out.length < risk.length) take(out.length % OLDEST_EVERY === OLDEST_EVERY - 1 ? oldest : save);
  return [...first, ...missed, ...out, ...safe];
}

/** Minuten für ein neues Lexem: Einführung + Schritt A + Schritt B. */
export function newCostMs(med: FormStats): number {
  return formMs('intro', med) + formMs('gap_hint', med) + formMs('gap', med);
}

/** Nach dem letzten eingeführten Alltagswort gilt der Vorrang noch so viele Lerntage (danach ist die Liste aufgebraucht: alte Mischung). */
export const EVERYDAY_TAIL_DAYS = 7;
/** Läuft „Alltag zuerst“? Nur solange Alltagswörter warten oder gerade erst dazugekommen sind; „Alles gemischt“ schaltet es ab. */
export const everydayRuns = (cat: Catalog, cfg: Pick<VocabCfg, 'focus'>, day: string): boolean =>
  cfg.focus !== 'mix' && cat.items().some((it) => it.src === 'alltag' && !it.hidden && (freshOk(it) || (it.lex.intro !== null && daysBetween(it.lex.intro, day) <= EVERYDAY_TAIL_DAYS)));

/** Kommt heute noch ein neues Wort aus dem Unterricht oder den eigenen Funden (höchstens eins am Tag, domain/fresh.ts)? */
const guestWaits = (cat: Catalog, day: string): boolean => {
  const other = cat.items().filter((it) => it.src !== 'alltag' && (it.teacher !== undefined || it.lesson === true || (it.src ?? 'own') === 'own'));
  return !other.some((it) => learnedOn(it.lex, day)) && other.some((it) => freshOk(it));
};

/** Ältere Wörter gleichmäßig zwischen die Alltagswörter streuen, ein Alltagswort zuerst (beide Reihen behalten ihre Reihenfolge). */
function mixGuests<T extends { guest?: boolean }>(taken: readonly T[]): T[] {
  const base = taken.filter((x) => !x.guest);
  const guests = taken.filter((x) => x.guest);
  const out: T[] = [];
  let g = 0;
  base.forEach((x, i) => {
    out.push(x);
    while (g < guests.length && (g + 1) * base.length <= (i + 1) * guests.length) out.push(guests[g++]!);
  });
  return [...out, ...guests.slice(g)];
}

export function buildDayPlan(cat: Catalog, nowMs: number, cfg: VocabCfg, med: FormStats): { plan: DayPlan; moves: Move[] } {
  const day = dayKey(nowMs);
  // Großpaket WT (Emrah 10.11.2026): mit Tagesziel in Wörtern (`cfg.cnt`) zählt jedes Wort im Plan 1 statt seiner Minuten; die Zeit bleibt Notbremse
  // (`cfg.min`, im Lauf). Die Bremse „unter 20 Minuten höchstens 5 neue“ gilt dann nicht.
  const byCount = (cfg.cnt ?? 0) > 0;
  const costOf = (f: Form): number => (byCount ? 1 : formMs(f, med));
  const budgetMs = byCount ? (cfg.cnt as number) : cfg.min * 60_000;
  type Due = { path: string; lex: Lex; track: TrackKey; form: Form; ms: number; r: number; first: boolean; guest?: boolean };
  const due: Due[] = [];
  // Kurzer Tag und Wörter-Zahl-Modus kennen den Vorrang nicht (dort zählt, was gerade noch geht bzw. die Zahl).
  const everyday = !byCount && cfg.short !== true && everydayRuns(cat, cfg, day);
  let introducedToday = 0;
  for (const it of cat.items()) {
    if (learnedOn(it.lex, day)) introducedToday++;
    if (it.lex.day === day) continue; // heute schon gebucht
    if (cat.rests(it.path, day)) continue; // Paar-Regel (M14), Problemwort-Pause (Politur P2)
    const d = dueOn(it.lex, day, it.av);
    if (d) due.push({ path: it.path, lex: it.lex, ...d, ms: costOf(d.form), r: danger(it.lex, nowMs), first: firstRecallOpen(it.lex, day), ...(everyday && it.src !== 'alltag' ? { guest: true } : {}) });
  }
  // Der erste Abruf nach dem Einführungstag zuerst (E3: „Abrufe für gestern eingeführte Wörter immer“), dann Kernwörter, dann nach Gefährdung.
  const queue = orderDue(due, cfg.ret, day);

  const quota = Math.max(0, cfg.newPerDay - introducedToday);
  const nc = byCount ? 1 : newCostMs(med);
  // Wörter-Zahl-Modus: das ganze Kontingent hat Platz (wie bisher). Minuten-Modus: nur die Mindestzahl ist reserviert, der Rest gehört den Wiederholungen.
  const backlog = byCount || cfg.short ? 0 : backlogDays(queue.reduce((a, x) => a + (x.guest || safeUntil(x.lex, day, cfg.ret) ? 0 : x.ms), 0), budgetMs, nc);
  const minNew = byCount ? quota : minNewFor(quota, budgetMs, nc, backlog);
  // Kurzer Tag (2A, learning-scientist 6): Rückstand höchstens ein Tagesbudget, nichts verschieben, nichts vorziehen (wie `shrinkDayPlan`).
  const short = cfg.short === true;
  const cap = byCount ? (short ? 1 : BACKLOG_BUDGETS) * budgetMs - minNew * nc : reviewCapMs(quota, budgetMs, nc, backlog);
  const taken: Due[] = [];
  const rest: Due[] = [];
  const moves: Move[] = [];
  /** Ältere Wörter, die warten, solange die Alltagswörter Vorrang haben. */
  let waits = 0;
  let used = 0;
  // „Alltag zuerst“: der Rest neben den 80 % – davon ist der Platz für das eine neue Wort aus Unterricht oder eigenen Funden schon abgezogen.
  const guestCap = everyday ? (1 - EVERYDAY_SHARE) * budgetMs - (guestWaits(cat, day) ? Math.min(quota, 1) * nc : 0) : 0;
  let guestMs = 0;
  // Sie kommen zuerst in die Rechnung (höchstens ihr Anteil), danach füllen die Alltagswörter den Tag.
  for (const x of everyday ? [...queue.filter((q) => q.guest), ...queue.filter((q) => !q.guest)] : queue) {
    const fits = x.guest ? guestMs + x.ms <= guestCap : used + x.ms <= Math.max(cap, x.ms) || taken.length === 0;
    // Erste Abrufe stehen immer im Plan (am kurzen Tag gilt auch für sie die Zeit).
    if ((x.first && !short) || fits) {
      taken.push(x);
      used += x.ms;
      if (x.guest) guestMs += x.ms;
    } else {
      const to = short ? null : safeUntil(x.lex, day, cfg.ret);
      if (to) moves.push({ path: x.path, day, to });
      else if (x.guest) waits++;
      else rest.push(x);
    }
  }
  // Neue Lexeme.
  const nFresh = byCount ? (quota === 0 ? 0 : Math.min(quota, Math.max(minNew, Math.floor(Math.max(0, budgetMs - used) / nc)))) : freshFor({ quota, budgetMs, reviewMs: used, nc, backlog });
  // Auswahl und Reihenfolge der neuen Wörter: eine Regel für Plan und Extra-Runden (domain/fresh.ts).
  const fresh = pickFresh(cat, day, nFresh, { w: cfg.w, focus: cfg.focus });
  // Vorgezogen gleitend (M15): Bleibt das Budget unter der Zielzeit, kommen Lexeme dazu, die in den nächsten AHEAD_DAYS Lerntagen fällig
  // werden (früheste zuerst). FSRS rechnet die frühere Abfrage mit kleinerem Zuwachs (Abrufwahrscheinlichkeit), der Folgetag wird leichter.
  let total = used + fresh.length * nc;
  const ahead: Due[] = [];
  if (!short && total < budgetMs * AHEAD_FILL) {
    const limit = startOfOffset(day, AHEAD_DAYS + 1);
    const cands = cat
      .items()
      .filter((it) => !isNewLex(it.lex) && (!everyday || it.src === 'alltag') && it.lex.day !== day && !dueOn(it.lex, day, it.av) && !cat.rests(it.path, day) && !(it.lex.step && dayKey(it.lex.step.at) === day) && (it.lex.b ?? it.lex.u).sd >= AHEAD_MIN_IVL)
      .map((it) => ({ it, at: Math.min(it.lex.u.due, it.lex.b?.due ?? Infinity), lead: aheadDays((it.lex.b ?? it.lex.u).sd) }))
      .filter((x) => x.at < startOfOffset(day, x.lead + 1) && x.at < limit)
      .sort((a, b) => a.at - b.at || a.it.path.localeCompare(b.it.path));
    for (const { it } of cands) {
      const track: TrackKey = it.lex.b ? 'b' : 'u';
      const form: Form = it.lex.b ? formForLex(it.lex, it.av) : 'gap';
      const ms = costOf(form);
      if (total + ms > budgetMs) break;
      ahead.push({ path: it.path, lex: it.lex, track, form, ms, r: 1, first: false });
      total += ms;
    }
  }
  const order = everyday ? mixGuests(taken) : taken;
  const plan: PlanEntry[] = [...order.map((x): PlanEntry => [x.path, x.track, x.form]), ...ahead.map((x): PlanEntry => [x.path, x.track, x.form]), ...fresh.map((p): PlanEntry => [p, 'n', 'intro'])];
  // Minuten immer als echte Schätzung (Anzeige), auch im Wörter-Modus.
  const estMs = byCount ? [...taken, ...ahead].reduce((a, x) => a + formMs(x.form, med), 0) + fresh.length * newCostMs(med) : total;
  const minutes = Math.round((estMs / 60_000) * 10) / 10;
  const why = `${taken.length} due, most at risk first · ${fresh.length} new${ahead.length ? ` · ${ahead.length} ahead` : ''}${rest.length + waits ? ` · ${rest.length + waits} waiting` : ''}`;
  // Vorschau des Rückstands für den Start-Bildschirm: gleich viele Wiederholungen je Lerntag wie heute, auf höchstens `SPREAD_DAYS` Tage.
  const sp: [string, number][] = [];
  const perDay = Math.max(1, taken.length, Math.ceil(rest.length / SPREAD_DAYS));
  for (let i = 1, left = rest.length; left > 0; i++) {
    const n = Math.min(left, perDay);
    sp.push([addDays(day, i), n]);
    left -= n;
  }
  return { plan: { d: day, plan, min: minutes, due: taken.length, fresh: fresh.length, ahead: ahead.length, moved: moves.length, why, ...(sp.length ? { sp } : {}) }, moves };
}

/** Die am Lerntag `m.day` fälligen Termine auf `m.to` legen; ein späterer Termin der anderen Spur, Stabilität, Stufe und Belege bleiben. */
export function applyMove(lex: Lex, m: Move, startOf: (day: string) => number): Lex {
  const at = startOf(m.to);
  const end = startOf(addDays(m.day, 1));
  const move = <T extends { due: number }>(tr: T): T => (tr.due < end ? { ...tr, due: at } : tr);
  return { ...lex, u: move(lex.u), b: lex.b ? move(lex.b) : null };
}

/** Neues Wort `from` war schon gekonnt: im eingefrorenen Plan tritt `to` an seine Stelle (`null` = keins mehr da). `null` = steht nicht im Plan. */
export function swapEntry(p: DayPlan, from: string, to: string | null): DayPlan | null {
  const i = p.plan.findIndex((e) => e[0] === from && e[1] === 'n');
  if (i < 0) return null;
  // Hat ein zweites Gerät `to` schon nachgerückt, entfällt nur der Eintrag: kein Wort steht doppelt im Plan.
  const add = to !== null && !p.plan.some((e) => e[0] === to) ? to : null;
  const plan = add ? p.plan.map((e, k): PlanEntry => (k === i ? [add, 'n', 'intro'] : e)) : p.plan.filter((_, k) => k !== i);
  return { ...p, plan, fresh: Math.max(0, p.fresh - (add ? 0 : 1)) };
}

/** Tage seit dem Plan (für den Abbau-Test). */
export const planAge = (p: DayPlan, nowMs: number): number => daysBetween(p.d, dayKey(nowMs));

/** Kurzer Tag (Emrahs Entscheidung 2A, 04.11.2026): Wörter-Minuten des verkürzten Tagesplans. */
export const SHORT_DAY_MIN = 7;
/** Kurzer Tag: höchstens so viele neue Wörter bleiben beim Verkleinern. */
export const SHORT_NEW = 2;

/**
 * Kurzer Tag: den eingefrorenen Plan von heute verkleinern (rein). Behalten werden die ersten fälligen Einträge (gefährdetste zuerst, wie
 * eingefroren) so weit, wie `targetMin` reicht, und höchstens `SHORT_NEW` neue. Was wegfällt, bleibt fällig (es wird nichts verschoben) und
 * kommt am nächsten Lerntag mit (die gefährdetsten zuerst); nicht eingeführte neue Wörter bleiben neu. Minuten je Eintrag wie im Plan gemittelt. `null`, wenn der Plan
 * schon klein genug ist.
 */
export function shrinkDayPlan(p: DayPlan, targetMin: number): DayPlan | null {
  if (!p.plan.length || p.min <= targetMin) return null;
  const per = p.min / p.plan.length;
  const fresh = p.plan.filter((e) => e[1] === 'n').slice(0, SHORT_NEW);
  const old = p.plan.filter((e) => e[1] !== 'n');
  const room = Math.max(0, targetMin - fresh.length * per);
  const keepOld = old.length ? Math.max(1, Math.min(old.length, Math.floor(room / per))) : 0;
  const kept = [...old.slice(0, keepOld), ...fresh];
  if (kept.length >= p.plan.length) return null;
  const due = Math.min(p.due, keepOld);
  // Weggefallene Wiederholungen kommen am nächsten Lerntag mit (learning-scientist 3): die Verteilung `sp` der Startkarte zählt sie dort.
  const dropped = old.length - keepOld;
  const tomorrow = addDays(p.d, 1);
  const sp = new Map<string, number>(p.sp ?? []);
  if (dropped > 0) sp.set(tomorrow, (sp.get(tomorrow) ?? 0) + dropped);
  const spList = [...sp.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, 8);
  return {
    ...p,
    ...(spList.length ? { sp: spList } : {}),
    plan: kept,
    min: Math.round(kept.length * per * 10) / 10,
    due,
    ahead: Math.max(0, keepOld - due),
    fresh: fresh.length,
    why: `${p.why} · short day`.slice(0, 200),
  };
}
