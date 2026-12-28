import { createWriter } from '../../../src/data/writer';
import { addDays, dayKey, dayStartOf } from '../../../src/domain/date';
import { type CheckDict } from '../../../src/modules/vocab/domain/check';
import { asksMeaning } from '../../../src/modules/vocab/domain/flow';
import { emptyLex } from '../../../src/modules/vocab/domain/planner';
import { retr } from '../../../src/modules/vocab/domain/tracks';
import type { Lex, LexKind, Track } from '../../../src/modules/vocab/domain/types';
import type { AlltagSource } from '../../../src/modules/vocab/data/alltag';
import { LearnRun, type LearnView } from '../../../src/modules/vocab/ui/learnRun';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';

// Offensive O1: Simulation mit vorhandenem Rückstand. Die echte Runde (LearnRun, Speicher-Datenbank) läuft 28 Lerntage; der Lerner antwortet mit
// der Abrufwahrscheinlichkeit der FSRS-Formel und braucht je Karte Zeiten wie im echten Verlauf (Mittelwerte je Form und Ausgang, dazu Pausen).
// Kunstwörter; die Verteilung (Stufen, Stabilitäten, Fälligkeiten) ist erfunden, aber dem Befund B1–B6 nachgebildet: rund 295 gelernte Wörter,
// davon gut 160 fällig (im Mittel 18 Tage), 116 neue.

type Doc = Record<string, unknown>;
type SeedTrack = { due: number; s: number; d: number; st: number; reps: number; lapses: number; last: number | null; sd: number };
export type SeedCard = { lv: number; k: LexKind; pri: 'core' | 'edge'; mv: number; lc: number; ev: number; u: SeedTrack; b: SeedTrack | null } | null;

export const SIM_T0 = Date.parse('2026-12-23T17:00:00Z');
const D = 86_400_000;
const dict: CheckDict = { isWord: () => false, misspell: new Map(), confusable: new Map(), toUS: (w) => w };

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Erfundener Bestand mit Rückstand (fester Zufall). */
export function seedCards(): SeedCard[] {
  const r = rng(2312);
  const pick = <T>(xs: readonly (readonly [T, number])[]): T => {
    let x = r() * xs.reduce((a, e) => a + e[1], 0);
    for (const [v, w] of xs) if ((x -= w) <= 0) return v;
    return xs[xs.length - 1]![0];
  };
  const out: SeedCard[] = [];
  for (let i = 0; i < 295; i++) {
    const overdue = r() < 0.55;
    const s = Math.min(90, Math.exp((overdue ? 2.6 : 1.9) + 0.75 * (r() + r() + r() - 1.5) * 1.6));
    const late = overdue ? Math.round(r() * r() * 48 + r() * 12) : 0;
    const due = overdue ? -late : 1 + Math.floor(r() * r() * 10);
    const sd = Math.max(1, Math.round(Math.min(s, 21) * (0.6 + 0.4 * r())));
    // Fällige Karten liegen höchstens so lange, wie sie unterwegs waren (der Verlauf ist rund 45 Tage alt).
    const last = Math.max(-60, due - sd);
    const d = Math.round((4 + 5 * r()) * 10) / 10;
    const reps = pick([[2, 74], [3, 68], [4, 39], [5, 31], [6, 23], [7, 25]] as const);
    const lv = pick([[1, 6], [2, 66], [3, 96], [4, 72], [5, 42], [6, 5]] as const);
    const tr: SeedTrack = { due, s: Math.round(s * 10) / 10, d, st: 2, reps, lapses: 0, last: Math.min(-1, last), sd };
    out.push({ lv, k: r() < 0.7 ? 'w' : 'col', pri: r() < 0.32 ? 'core' : 'edge', mv: overdue ? pick([[3, 114], [2, 30], [1, 10], [0, 10]] as const) : 0, lc: r() < 0.3 ? 1 : 0, ev: Math.max(0, lv - 2), u: { ...tr, s: Math.round(tr.s * 13) / 10 }, b: tr });
  }
  for (let i = 0; i < 116; i++) out.push(null);
  return out.map((x) => ({ x, k: r() })).sort((a, b) => a.k - b.k).map((e) => e.x);
}

const SYL = ['ka', 'lo', 'mi', 'ru', 'te', 'na', 'vo', 'si', 'pe', 'du', 'ga', 'fi'];
function docsOf(cards: readonly SeedCard[]): [string, Doc][] {
  const at = (off: number) => dayStartOf(addDays(dayKey(SIM_T0), off));
  const tr = (t: SeedTrack): Track => ({ due: at(t.due), s: t.s, d: t.d, st: t.st, reps: t.reps, lapses: t.lapses, last: t.last === null ? null : SIM_T0 + t.last * D, sd: t.sd, ls: 0 });
  return cards.map((c, i) => {
    const w = `${SYL[i % 12]}${SYL[Math.floor(i / 12) % 12]}${SYL[Math.floor(i / 144) % 12]}x`;
    const de = `Wortsinn${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + (Math.floor(i / 26) % 26))}`;
    let lex: Lex = emptyLex(c?.k ?? 'w', c?.pri ?? 'edge', SIM_T0 - 60 * D);
    if (c) lex = { ...lex, lv: c.lv, mv: c.mv, lc: c.lc, intro: addDays(dayKey(SIM_T0), -45), ev: { f: Array.from({ length: c.ev }, (_, j) => addDays(dayKey(SIM_T0), -30 + j)), o: 0, s: 0 }, u: tr(c.u), b: c.b ? tr(c.b) : null };
    return [`vocab/${w}`, { word: w, de, pos: 'noun', ex: `We talked about the ${w} in the meeting.`, order: i, lex }];
  });
}

/** Zeiten je Karte in ms (Mittel aus dem echten Verlauf der letzten 45 Tage, gerundet): [Antwort, Rückmeldung lesen]. */
const MS = { intro: [22_000, 0], pick: [7_000, 2_000], know: [3_000, 0], gapOk: [15_000, 10_000], gapBad: [17_000, 15_000], hintOk: [12_000, 9_000], hintBad: [22_000, 20_000], freeOk: [11_000, 6_000], freeBad: [9_000, 12_000], meanOk: [9_000, 5_000], meanBad: [12_000, 10_000] } as const;

/** Kunstwörter der Alltagsliste enden auf `q`, der alte Bestand auf `x`. */
const everydayWord = (path: string): boolean => path.endsWith('q');

/** Erfundene Alltagsliste (`n` Kunstwörter, drei Sätze) als EINE Portion. */
export function simAlltag(n: number): AlltagSource {
  const items = Array.from({ length: n }, (_, i) => {
    const w = `${SYL[(i + 5) % 12]}${SYL[Math.floor(i / 12) % 12]}${SYL[(i * 7) % 12]}${SYL[Math.floor(i / 144) % 12]}q`;
    const de = `Alltagssinn${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + (Math.floor(i / 26) % 26))}`;
    return { r: i + 1, w, k: 'w', p: 'noun', d: de, g: 'x', s: ['We saw the', 'They like the', 'You need the'].map((a) => ({ x: `${a} [${w}] today.`, xd: `Satz mit ${de}.` })), syn: [], trap: [], lvl: i % 3 ? 'B1' : 'A2' };
  });
  return { index: { v: 1, files: [{ f: 'alltag', from: 1, to: n, n: { A2: items.filter((x) => x.lvl === 'A2').length, B1: items.filter((x) => x.lvl === 'B1').length, B2: 0 } }] }, load: () => Promise.resolve({ items }) };
}

export type SimDay = { /** Bei „Kennst du es schon?“ sofort gewusst. */ known: number; /** Sekunden je neues Wort (erster Tag) und je Wiederholung. */ perNew: number; perReview: number; d: number; min: number; cards: number; booked: number; right: number; fresh: number; due: number; late: number; tempo: number | null; plan: number; capped: number; /** Zeit für Alltagswörter (Minuten) und davon noch Fällige am Tagesende. */ evMin: number; evDue: number };
export type SimOut = { days: SimDay[]; keep: number; known: number };

export async function simulateBacklog(o: { goalMin: number; seed: number; cards: readonly SeedCard[]; days?: number; pauses?: boolean; /** Faktor der Lesezeit nach richtigen Antworten (1 = wie heute). */ readOk?: number; /** Zweites Lernermodell: feste Trefferquote unabhängig vom Abstand (so sah der echte Verlauf Nov/Dez aus: rund 0,72). */ flat?: number; seedDocs?: Record<string, Doc>; skip?: (d: number) => boolean; /** Zeitfaktor der Abfragen (1 = Mittel aus dem Verlauf, mit Wiederkehr nach Fehlern rund 34 s je Wiederholung; 0.74 = 25 s). */ pace?: number; /** Zeitfaktor neuer Wörter (0.83 = 75 s am ersten Tag samt „Kennst du es schon?“). */ paceNew?: number; /** So viele der gelernten Wörter ruhen von Anfang an. */ hide?: number; alltag?: AlltagSource; /** Anteil der Alltagswörter, die er schon kann. */ knows?: number }): Promise<SimOut> {
  const rand = rng(o.seed);
  let hide = o.hide ?? 0;
  const seed = docsOf(o.cards).map(([p, d]): [string, Doc] => [p, (d.lex as Lex).intro !== null && hide-- > 0 ? { ...d, hidden: true } : d]);
  const h = createMemoryDb({ seed: { ...Object.fromEntries(seed), ...(o.seedDocs ?? {}) } });
  const read = (path: string): Promise<Doc | null> => Promise.resolve(h.dump()[path] ?? null);
  const schema: Doc = { vocabModule: { v: 1, t: 1, state: 'done' } };
  const profile: Doc = { vcfg: { min: 15, ret: 0.9, mod: 1 }, goalMin: o.goalMin, newPerDay: 10 };
  const out: SimDay[] = [];
  let value: string | null = null;
  const drafts = { get: () => value, set: (v: string) => void (value = v), remove: () => void (value = null) };
  const N = o.days ?? 28;
  for (let d = 0; d < N; d++) {
    if (o.skip?.(d)) continue;
    let now = SIM_T0 + d * D;
    const pausesAt: [number, number][] = [];
    const idle = (from: number, to: number) => pausesAt.reduce((a, [p, q]) => a + Math.max(0, Math.min(to, q) - Math.max(from, p)), 0);
    let active = 0;
    const run = new LearnRun({ deps: { writer: createWriter(h.db), device: 'phone' }, dict, lang: () => 'de', drafts, readDay: () => read('vmod/day'), read, now: () => now, ...({ idle } as object), ...(o.alltag ? { alltag: o.alltag, loadSources: () => Promise.resolve({ job: [], col: [], band: [] }) } : {}) });
    const docs = Object.entries(h.dump()).filter(([p]) => p.startsWith('vocab/'));
    await run.start({ kind: 'pflicht', docs, profile, schema });
    const planned = ((await read('vmod/day'))?.plan as unknown[] | undefined)?.length ?? 0;
    const lexAt = new Map(docs.map(([p, x]) => [p, x.lex as Lex]));
    let cards = 0;
    let right = 0;
    let known = 0;
    let isNew = false;
    let newMs = 0;
    let evMs = 0;
    let isEv = false;
    const fresh = new Set<string>();
    const booked = new Set<string>();
    const spend = (ms: number) => {
      const x = Math.round(ms * (isNew ? (o.paceNew ?? 1) : 1) * (0.6 + 0.8 * rand()));
      now += x;
      active += x;
      if (isNew) newMs += x;
      if (isEv) evMs += x;
    };
    for (let i = 0; i < 500; i++) {
      const v: LearnView = run.get();
      if (v.k === 'done') break;
      if (v.k === 'start') {
        run.begin();
        continue;
      }
      // Pausen (gut 4 von 100 Karten): zwischen einer und zehn Minuten, die App liegt daneben.
      if (o.pauses !== false && rand() < 0.045) {
        const p = Math.round(60_000 + rand() * 500_000);
        pausesAt.push([now, now + p]);
        now += p;
      }
      if (v.k === 'pick') {
        cards++;
        spend(MS.pick[0]);
        run.pickChoose(rand() < 0.9 ? v.right : (v.right + 1) % v.options.length);
        spend(MS.pick[1]);
        run.pickNext();
        continue;
      }
      if (v.k === 'band') {
        run.next();
        continue;
      }
      if (v.k !== 'card') {
        await run.settled();
        if (run.get().k === v.k) break;
        continue;
      }
      const path = v.task.path;
      isNew = v.kind !== 'answer' || fresh.has(path);
      isEv = everydayWord(path);
      if (v.again) {
        spend(6_000);
        run.againSeen();
        continue;
      }
      cards++;
      // „Kennst du es schon?“ auf Englisch: er weiß es (und tippt zügig) oder sagt „Weiß ich nicht“.
      if (v.kind === 'probe') {
        // Ohne Vorwissen kein Würfel: die Zufallsfolge der übrigen Antworten bleibt vergleichbar.
        const yes = !!o.knows && rand() < o.knows;
        spend(9_000);
        run.check(yes ? v.card.answer : '', { ms: 9_000, fk: 3_000 }, !yes);
        if (yes) known++;
        if (run.get().k === 'band') run.next();
        continue;
      }
      if (v.kind === 'intro') {
        fresh.add(path);
        spend(MS.intro[0]);
        run.introSeen({ ms: MS.intro[0], fk: 0 });
        continue;
      }
      const lex = lexAt.get(path);
      const meaning = asksMeaning(v.card.mode);
      const tr = meaning ? lex?.u : (lex?.b ?? lex?.u);
      const p = v.task.step === 1 ? 0.75 : v.task.step > 1 ? 0.82 : !tr || tr.last === null || tr.s <= 0 ? 0.7 : (o.flat ?? retr(tr, now));
      const ok = rand() < p;
      const m = v.card.form === 'gap_hint' ? (ok ? MS.hintOk : MS.hintBad) : meaning ? (ok ? MS.meanOk : MS.meanBad) : v.card.mode === 'nosent' ? (ok ? MS.freeOk : MS.freeBad) : ok ? MS.gapOk : MS.gapBad;
      const t0 = now;
      const f = isNew ? 1 : (o.pace ?? 1);
      spend(m[0] * f);
      if (v.task.planned && v.task.step === 0 && !booked.has(path)) {
        booked.add(path);
        if (ok) right++;
      }
      run.check(ok ? (meaning ? v.card.de.split(',')[0]! : v.card.answer) : 'qqqq', { ms: now - t0, fk: Math.round((now - t0) / 3) });
      spend(m[1] * f * (ok ? (o.readOk ?? 1) : 1));
      if (run.get().k === 'band') run.next();
    }
    for (let i = 0; i < 50 && run.get().k !== 'done'; i++) await new Promise((r) => setTimeout(r, 1));
    await run.settled();
    const end = run.get();
    const endOfDay = dayStartOf(addDays(dayKey(SIM_T0 + d * D), 1));
    let due = 0;
    let evDue = 0;
    // Ehrlicher Rückstand, unabhängig vom Termin: Wörter unter dem Ziel von 90 % (`gefährdet`).
    let late = 0;
    for (const [q, x] of Object.entries(h.dump())) {
      if (!q.startsWith('vocab/')) continue;
      const l = x.lex as Lex;
      if (x.hidden === true) continue;
      const lead = l.b ?? l.u;
      if (l.intro !== null && lead.last !== null && retr(lead, now) < 0.9) late++;
      if (l.intro !== null && ((l.b && l.b.due < endOfDay) || l.u.due < endOfDay)) {
        due++;
        if (everydayWord(q)) evDue++;
      }
    }
    const tempo = h.dump()['vmod/tempo'] as { n?: number } | undefined;
    out.push({ evMin: Math.round(evMs / 6000) / 10, evDue, d: d + 1, min: Math.round(active / 6000) / 10, cards, known, perNew: fresh.size ? Math.round(newMs / 1000 / fresh.size) : 0, perReview: booked.size ? Math.round((active - newMs) / 1000 / booked.size) : 0, booked: booked.size + fresh.size, right, fresh: fresh.size, due, late, tempo: tempo?.n ?? null, plan: planned, capped: end.k === 'done' ? (end.capped ?? 0) : 0 });
  }
  // Behalten am Ende: mittlere Abrufwahrscheinlichkeit aller gelernten Wörter und ihre Summe („so viele Wörter könnte er jetzt“).
  const last = SIM_T0 + N * D;
  let sum = 0;
  let n = 0;
  for (const [q, x] of Object.entries(h.dump())) {
    if (!q.startsWith('vocab/')) continue;
    const l = x.lex as Lex;
    if (l.intro === null) continue;
    const t = l.b ?? l.u;
    n++;
    sum += t.last === null ? 0.5 : retr(t, last);
  }
  return { days: out, keep: Math.round((sum / n) * 1000) / 10, known: Math.round(sum) };
}

export function summary(x: SimOut) {
  const avg = (f: (d: SimDay) => number, ds = x.days) => Math.round((ds.reduce((a, d) => a + f(d), 0) / ds.length) * 10) / 10;
  const w = (i: number) => x.days.slice(i * 7, i * 7 + 7);
  return { min: avg((d) => d.min), karten: avg((d) => d.cards), abfragen: avg((d) => d.booked), neu: avg((d) => d.fresh), neuJeTag: x.days.map((d) => d.fresh).join(','), abfragenW: [0, 1, 2, 3].map((i) => avg((d) => d.booked, w(i))), rueckstand: x.days.filter((d) => d.d % 7 === 0).map((d) => d.due), gefaehrdet: x.days.filter((d) => d.d % 7 === 0).map((d) => d.late), richtig: Math.round((100 * x.days.reduce((a, d) => a + d.right, 0)) / Math.max(1, x.days.reduce((a, d) => a + d.booked - d.fresh, 0))), behalten: x.keep, gekonnt: x.known };
}
