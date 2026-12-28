import { vmodDayWriteSchema } from '../../../src/modules/vocab/data/schemas';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addDays, dayKey, dayStartOf } from '../../../src/domain/date';
import { dayWeight, pickDay } from '../../../src/modules/vocab/domain/balance';
import { capDays } from '../../../src/modules/vocab/domain/cap';
import { Catalog, type Item } from '../../../src/modules/vocab/domain/catalog';
import { SessionRun } from '../../../src/modules/vocab/domain/session';
import { applyMove, buildDayPlan, firstRecallOpen, freshFor, MIN_NEW, minNewFor, NEW_FULL, NEW_LOW, newCostMs, REVIEW_SHARE, REVIEW_SHARE_FULL, reviewCapMs, WAIT_MAX_DAYS } from '../../../src/modules/vocab/domain/day';
import { formMs } from '../../../src/modules/vocab/domain/catalog';
import { planMed } from '../../../src/modules/vocab/domain/pace';
import { corridor, fuzzRange } from '../../../src/modules/vocab/domain/fuzz';
import { FORM_SPEC, gradeOf } from '../../../src/modules/vocab/domain/grade';
import { type Answer, applyAnswer, emptyLex, evidencePlans, introduce, type PlanCtx } from '../../../src/modules/vocab/domain/planner';
import { book, newTrack, retr } from '../../../src/modules/vocab/domain/tracks';
import { DEFAULT_CFG, type Lex } from '../../../src/modules/vocab/domain/types';

// Wörter-Modul V1, Planer (plan.md §4; Abnahme V1 in §10: Planer, Geschwister, Fuzz-Korridor nach Ankis Testwerten, nie über dem Deckel,
// Lastausgleich, eine Buchung je Tag; Methoden M1, M7, M8, M10, M11, M15, M77).

const T0 = Date.parse('2026-11-02T18:00:00Z'); // Mo 19:00 Berlin
const D = 86_400_000;
const ctx = (over: Partial<PlanCtx> = {}): PlanCtx => ({ cfg: DEFAULT_CFG, path: 'vocab/x', planned: true, load: () => 0, siblings: new Set(), ...over });
const ans = (t: number, over: Partial<Answer> = {}): Answer => ({ t, form: 'gap', outcome: 'ok', hint: 0, ms: 9000, fk: 2000, sentence: 'x#0', ...over });

/** Ein Lexem, eingeführt und mit erster Buchung (Schritt B) am Tag `t`. */
function learned(t = T0): Lex {
  let l = introduce(emptyLex('w', 'edge', t), t);
  l = applyAnswer(l, ans(t + 60_000, { form: 'gap_hint' }), ctx()).lex; // Schritt A bucht nicht
  l = applyAnswer(l, ans(t + 300_000), ctx()).lex; // Schritt B bucht
  return l;
}

describe('ts-fsrs ist exakt 5.4.2 (M1)', () => {
  it('package.json ohne ^ oder ~', () => {
    const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '../../../package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies['ts-fsrs']).toBe('5.4.2');
  });
});

describe('Fuzz-Korridor (M10)', () => {
  it('Ankis Testwerte: 7 → 5–9, 17 → 14–20, 37 → 33–41', () => {
    expect(fuzzRange(7)).toEqual([5, 9]);
    expect(fuzzRange(17)).toEqual([14, 20]);
    expect(fuzzRange(37)).toEqual([33, 41]);
    expect(fuzzRange(2)).toEqual([2, 2]);
  });
  it('mit Deckel einseitig, nie über dem Deckel; Deckel 1 ohne Streuung', () => {
    expect(corridor(10, 1)).toEqual([1, 1]);
    for (const cap of [3, 7, 21])
      for (let ivl = 1; ivl <= 80; ivl++) {
        const [lo, hi] = corridor(ivl, cap);
        expect(hi).toBeLessThanOrEqual(cap);
        expect(lo).toBeGreaterThanOrEqual(1);
        if (ivl >= cap) expect(hi).toBe(cap);
      }
  });
  it('gleiche Eingabe → gleicher Tag (100 Wiederholungen)', () => {
    const x = { lo: 5, hi: 9, load: (i: number) => i, siblings: new Set<number>(), seed: 'vocab/a|b|3' };
    const first = pickDay(x);
    for (let i = 0; i < 100; i++) expect(pickDay(x)).toBe(first);
  });
});

describe('Lastausgleich in Minuten, Geschwister, Ruhetag (M8, M11)', () => {
  it('meidet den vollen Tag', () => {
    const load = (i: number) => (i === 6 ? 30 : 2);
    const picks = Array.from({ length: 200 }, (_, k) => pickDay({ lo: 5, hi: 7, load, siblings: new Set(), seed: `s${k}` }));
    expect(picks.filter((d) => d === 6).length).toBeLessThan(10);
  });
  it('Geschwister: nie am selben Tag, wenn ein anderer Tag frei ist; Nachbartage gedämpft', () => {
    const picks = Array.from({ length: 300 }, (_, k) => pickDay({ lo: 4, hi: 9, load: () => 1, siblings: new Set([6]), seed: `g${k}` }));
    expect(picks.includes(6)).toBe(false);
    expect(dayWeight(5, { lo: 4, hi: 9, load: () => 1, siblings: new Set([6]), seed: '' })).toBeLessThan(dayWeight(9, { lo: 4, hi: 9, load: () => 1, siblings: new Set([6]), seed: '' }) * 0.3 * (9 / 5));
  });
  it('Ruhetag bekommt fast nichts (≤ 25 % des Mittels)', () => {
    const picks = Array.from({ length: 400 }, (_, k) => pickDay({ lo: 4, hi: 9, load: () => 1, siblings: new Set(), rest: (i) => i === 7, seed: `r${k}` }));
    expect(picks.filter((d) => d === 7).length).toBeLessThanOrEqual(0.25 * (400 / 6));
  });
});

describe('Abstands-Deckel 1 / 3 / 7 / 21 (M77)', () => {
  it('nach Tagen mit freiem Abruf', () => {
    const l = emptyLex('w', 'edge', T0);
    expect(capDays({ ...l, ev: { f: [], o: 0, s: 0 } })).toBe(1);
    expect(capDays({ ...l, ev: { f: ['2026-11-03'], o: 0, s: 0 } })).toBe(3);
    expect(capDays({ ...l, ev: { f: ['a', 'b'], o: 0, s: 0 } })).toBe(7);
    expect(capDays({ ...l, ev: { f: ['a', 'b', 'c', 'd'], o: 0, s: 0 } })).toBe(21);
    expect(capDays({ ...l, lv: 6, ev: { f: [], o: 0, s: 0 } })).toBeNull();
  });
  it('kein Termin über dem Deckel (Folgetag nach der Einführung, M77)', () => {
    const l = learned();
    expect(l.b).not.toBeNull();
    expect(dayKey(l.b!.due)).toBe(addDays(dayKey(T0), 1));
    expect(dayKey(l.u.due) <= addDays(dayKey(T0), 1)).toBe(true);
  });
});

describe('Eine Buchung je Spur und Lerntag (plan.md §4.2 Nr. 2)', () => {
  it('drei Antworten am selben Tag → genau ein reps++', () => {
    let l = learned(T0 - 5 * D);
    const t = T0;
    const reps0 = l.b!.reps;
    for (let k = 0; k < 3; k++) l = applyAnswer(l, ans(t + k * 60_000), ctx()).lex;
    expect(l.b!.reps).toBe(reps0 + 1);
  });
  it('4 × Again an einem Tag → dasselbe d wie 1 × Again', () => {
    const base = learned(T0 - 5 * D);
    let one = applyAnswer(base, ans(T0, { outcome: 'wrong' }), ctx()).lex;
    let four = base;
    for (let k = 0; k < 4; k++) four = applyAnswer(four, ans(T0 + k * 60_000, { outcome: 'wrong' }), ctx()).lex;
    expect(four.b!.d).toBe(one.b!.d);
    expect(four.u.d).toBe(one.u.d);
    one = four;
    expect(one.b!.due).toBeLessThanOrEqual(dayStartOf(addDays(dayKey(T0), 1)));
  });
  it('Schritt A bucht nie; die erste Buchung ist Schritt B', () => {
    let l = introduce(emptyLex('w', 'edge', T0), T0);
    l = applyAnswer(l, ans(T0 + 60_000, { form: 'gap_hint' }), ctx()).lex;
    expect(l.u.reps).toBe(0);
    expect(l.b).toBeNull();
    const r = applyAnswer(l, ans(T0 + 300_000), ctx());
    expect(r.booked).toEqual(['b', 'u']);
    expect(r.lex.lv).toBe(3);
  });
  it('ohne Planwirkung (N2): keine Buchung, nur Verlauf', () => {
    const base = learned(T0 - 5 * D);
    const r = applyAnswer(base, ans(T0), ctx({ planned: false }));
    expect(r.booked).toEqual([]);
    expect(r.note).toBe(0);
    expect(r.lex.b).toEqual(base.b);
  });
});

describe('Zwei Spuren, Kopplung nur nach oben (M7)', () => {
  it('Good auf Benutzen bucht Good auf Verstehen; Again auf Benutzen bucht auf Verstehen nichts', () => {
    const base = learned(T0 - 5 * D);
    const good = applyAnswer(base, ans(T0), ctx());
    expect(good.booked).toEqual(['b', 'u']);
    const bad = applyAnswer(base, ans(T0, { outcome: 'wrong' }), ctx());
    expect(bad.booked).toEqual(['b']);
    expect(bad.lex.u).toEqual(base.u);
  });
  it('Ausnahme „anderes Wort“: Again auch auf Verstehen', () => {
    const r = applyAnswer(learned(T0 - 5 * D), ans(T0, { outcome: 'other' }), ctx());
    expect(r.booked).toEqual(['b', 'u']);
  });
  it('Verstehen zählt nie für Benutzen; Auswahl ändert FSRS nie', () => {
    const base = learned(T0 - 5 * D);
    const m = applyAnswer(base, ans(T0, { form: 'meaning' }), ctx());
    expect(m.booked).toEqual(['u']);
    expect(m.lex.b).toEqual(base.b);
    const c = applyAnswer(base, ans(T0, { form: 'choice' }), ctx());
    expect(c.booked).toEqual([]);
    expect(c.lex.u).toEqual(base.u);
    expect(c.lex.b).toEqual(base.b);
  });
  it('Anki-Runde (F3) wirkt nur auf Verstehen, setzt nur dayU; Benutzen am selben Tag bleibt möglich', () => {
    const base = learned(T0 - 5 * D);
    const a = applyAnswer(base, ans(T0, { form: 'flip', self: 3 }), ctx());
    expect(a.booked).toEqual(['u']);
    expect(a.lex.dayU).toBe(dayKey(T0));
    expect(a.lex.day).toBe(base.day);
    const b = applyAnswer(a.lex, ans(T0 + 60_000), ctx());
    expect(b.booked).toEqual(['b']); // Verstehen heute schon gebucht (dayU)
  });
  it('Anki „Nochmal“: die Wiederholung kurz danach bucht Benutzen nicht und senkt die Stufe nicht ein zweites Mal', () => {
    const base = learned(T0 - 5 * D);
    const a = applyAnswer(base, ans(T0, { form: 'flip', self: 1 }), ctx());
    expect(a.booked).toEqual(['u']);
    expect(a.lex.step?.n).toBeGreaterThanOrEqual(10);
    const ok = applyAnswer(a.lex, ans(T0 + 120_000), ctx());
    expect(ok.booked).toEqual([]);
    expect(ok.lex.b).toEqual(a.lex.b);
    const bad = applyAnswer(a.lex, ans(T0 + 120_000, { outcome: 'wrong' }), ctx());
    expect(bad.booked).toEqual([]);
    expect(bad.lex.lv).toBe(a.lex.lv);
    expect(bad.lex.lc).toBe(a.lex.lc);
  });
  it('Aufdecken schreibt die letzte Form fort (meaning), zählt aber keine Treffer', () => {
    const base = { ...learned(T0 - 5 * D), fq: { l: 'listen' as const, c: 0, h: { meaning: [2, 3] as [number, number] }, nb: 0, ak: null, ew: [] } };
    const a = applyAnswer(base, ans(T0, { form: 'flip', self: 3 }), ctx());
    expect(a.lex.fq?.l).toBe('meaning');
    expect(a.lex.fq?.h).toEqual(base.fq.h);
  });
  it('3 Sätze eines Lexems ergeben genau 1 Plan-Eintrag je Spur (M6)', () => {
    const l = learned(T0 - 3 * D);
    const cat = new Catalog([{ path: 'vocab/x', lex: { ...l, sn: [['x#0', '2026-10-30'], ['x#1', '2026-10-31'], ['x#2', '2026-11-01']] }, order: 1 }]);
    const { plan } = buildDayPlan(cat, T0, DEFAULT_CFG, {});
    expect(plan.plan.filter((e) => e[0] === 'vocab/x')).toHaveLength(1);
  });
});

describe('Vorgezogen gleitend (M15)', () => {
  it('früher Abruf → kleinerer Stabilitätszuwachs als fälliger', () => {
    const t = book(newTrack(T0), 3, T0, 0.9).track;
    const tt = book(t, 3, T0 + 6 * D, 0.9).track;
    const early = book(tt, 3, (tt.last as number) + 1 * D, 0.9).track;
    const onTime = book(tt, 3, tt.due, 0.9).track;
    expect(early.s).toBeLessThan(onTime.s);
    expect(retr(tt, tt.due)).toBeGreaterThan(0.85);
  });
});

describe('Note und Spur je Form (plan.md §5)', () => {
  it('Auswahl und Einführung haben keine Spur; Lücke mit Anfangsbuchstabe höchstens Hard', () => {
    expect(FORM_SPEC.choice.track).toBeNull();
    expect(gradeOf({ form: 'gap_hint', outcome: 'ok', hint: 0 })).toBe(2);
    expect(gradeOf({ form: 'gap', outcome: 'ok', hint: 1 })).toBe(2);
    expect(gradeOf({ form: 'gap', outcome: 'typo', hint: 0 })).toBe(2);
    expect(gradeOf({ form: 'gap', outcome: 'syn', hint: 0 })).toBeNull();
    expect(gradeOf({ form: 'listen', outcome: 'ok', hint: 0, speed: 'fast', easyOk: true })).toBe(3);
    expect(gradeOf({ form: 'gap', outcome: 'colloc', hint: 0, isColloc: true })).toBe(1);
    expect(gradeOf({ form: 'gap', outcome: 'colloc', hint: 0, isColloc: false })).toBe(2);
  });
});

describe('Lernschritte (M9, Regel)', () => {
  it('nach Fehler Wiederkehr, höchstens 4 Versuche je Tag, danach morgen ohne Stufenverlust', () => {
    let l = learned(T0 - 5 * D);
    l = { ...l, lv: 4 };
    let r = applyAnswer(l, ans(T0, { outcome: 'wrong' }), ctx());
    expect(r.lex.lv).toBe(3);
    expect(r.lex.step?.n).toBe(11);
    for (let k = 1; k < 4; k++) r = applyAnswer(r.lex, ans(T0 + k * 60_000, { outcome: 'wrong' }), ctx());
    expect(r.lex.step).toBeNull();
    expect(r.lex.lv).toBe(3); // weitere Fehler am selben Tag kosten keine Stufe
  });
});

describe('Fehler → morgen wieder (Politur P2, Prüfbericht S3)', () => {
  const tomorrow = dayStartOf(addDays(dayKey(T0), 1));
  /** Altes Wort: Stufe 5, drei Beleg-Tage (Deckel 21 Tage), lange Abstände, heute fällig. */
  const old = (): Lex => {
    const l = learned(T0 - 60 * D);
    return { ...l, lv: 5, ev: { f: ['2026-09-20', '2026-10-01', '2026-10-15'], o: 0, s: 0 }, u: { ...l.u, s: 40, sd: 30, due: T0 + 9 * D, last: T0 - 21 * D }, b: { ...l.b!, s: 30, sd: 18, due: T0 - D, last: T0 - 19 * D } };
  };
  it('„Nochmal“ auf Benutzen: Termin morgen, auch bei hoher Stufe, vollem Deckel und voller Last an den nächsten Tagen', () => {
    // Last so, dass der Lastausgleich den Termin gern nach hinten legen würde.
    const r = applyAnswer(old(), ans(T0, { outcome: 'wrong' }), ctx({ load: (i) => (i <= 2 ? 60 : 0) }));
    expect(r.grade).toBe(1);
    expect(r.booked).toEqual(['b']);
    expect(r.lex.b!.due).toBe(tomorrow);
    expect(r.lex.b!.sd).toBe(1);
    // Die andere Spur (nicht gebucht) behält ihren Termin; Stufe sinkt um eins.
    expect(r.lex.u.due).toBe(old().u.due);
    expect(r.lex.lv).toBe(4);
    // FSRS-Zustand bleibt der nach dem Fehler (nur der Termin ist begrenzt).
    expect(r.lex.b!.lapses).toBe(old().b!.lapses + 1);
    expect(r.lex.b!.s).toBeLessThan(old().b!.s);
  });
  it('anderes echtes Wort getippt: beide Spuren morgen; „Weiß ich nicht“ ebenso die gebuchte', () => {
    const other = applyAnswer(old(), ans(T0, { outcome: 'other' }), ctx());
    expect(other.booked).toEqual(['b', 'u']);
    expect([other.lex.b!.due, other.lex.u.due]).toEqual([tomorrow, tomorrow]);
    const dunno = applyAnswer(old(), ans(T0, { outcome: 'dunno' }), ctx());
    expect(dunno.lex.b!.due).toBe(tomorrow);
  });
  it('Verstehen-Abfrage falsch: Verstehen morgen, Benutzen bleibt', () => {
    const l = { ...old(), u: { ...old().u, due: T0 - D }, b: { ...old().b!, due: T0 + 5 * D } };
    const r = applyAnswer(l, ans(T0, { form: 'meaning', outcome: 'wrong' }), ctx());
    expect(r.booked).toEqual(['u']);
    expect(r.lex.u.due).toBe(tomorrow);
    expect(r.lex.b!.due).toBe(T0 + 5 * D);
  });
  it('richtig bleibt unberührt: der Termin wächst wie bisher (kein Deckel auf morgen)', () => {
    const r = applyAnswer(old(), ans(T0), ctx());
    expect(r.grade).toBe(3);
    expect(r.lex.b!.due).toBeGreaterThan(tomorrow + 5 * D);
  });
  it('zweiter Versuch nach Hinweis (keine Stufe verloren) kommt trotzdem morgen', () => {
    const r = applyAnswer(old(), ans(T0, { outcome: 'ok', first: 'wrong' }), ctx());
    expect(r.grade).toBe(1);
    expect(r.lex.lv).toBe(5);
    expect(r.lex.b!.due).toBe(tomorrow);
  });
});

describe('Abstieg kürzt die Belege (learning-scientist V1, Befund 7)', () => {
  it('Stufe 3 mit 3 Beleg-Tagen, Fehler → Stufe 2, ev.f leer, Deckel 1', () => {
    const l = { ...learned(T0 - 20 * D), lv: 3, ev: { f: ['2026-10-20', '2026-10-24', '2026-10-28'], o: 0, s: 0 } };
    const r = applyAnswer(l, ans(T0, { outcome: 'wrong' }), ctx());
    expect(r.lex.lv).toBe(2);
    expect(r.lex.ev.f).toEqual([]);
    expect(capDays(r.lex)).toBe(1);
  });
});

describe('Tagesplan (M12, M13, M21)', () => {
  const mk = (n: number, dueOffset: number, pri: Lex['pri'] = 'edge') =>
    Array.from({ length: n }, (_, i) => {
      const l = learned(T0 - 10 * D);
      return { path: `vocab/w${pri}${dueOffset}-${i}`, lex: { ...l, pri, u: { ...l.u, due: T0 + dueOffset * D }, b: { ...l.b!, due: T0 + dueOffset * D } }, order: i };
    });
  const fresh = (n: number) => Array.from({ length: n }, (_, i) => ({ path: `vocab/new-${i}`, lex: emptyLex('w', 'edge', T0), order: 1000 + i }));

  // Politur P2 (Emrah 13.11.2026, E3 „A: Wiederholungen zuerst“; ersetzt „das Kontingent kommt immer“ vom 08.11. und die Bremse unter 20 Minuten).
  it('Wiederholungen zuerst: bei großem Rückstand nur die Mindestzahl neuer Wörter, der Rest der Zeit gehört den Wiederholungen', () => {
    const cat = new Catalog([...mk(200, -3), ...fresh(12)]);
    for (const newPerDay of [10, 5]) {
      const { plan } = buildDayPlan(cat, T0, { ...DEFAULT_CFG, min: 21, newPerDay }, {});
      // 200 fällige (je 14 s) sind gut zwei Tage Arbeit: eins weniger als die fünf ab 17 Wörter-Minuten (28.12.2026).
      expect(plan.fresh).toBe(NEW_FULL - 1);
      expect(plan.due).toBeGreaterThan(60);
      expect(plan.min).toBeLessThanOrEqual(21);
    }
  });
  it('neue = was übrig bleibt: wenig fällig → bis zum Tempo, nie mehr; die Regel in Zahlen', () => {
    const cat = new Catalog([...mk(3, -1), ...fresh(12)]);
    // 15 Minuten, 3 Wiederholungen (je 14 s): es bleibt Zeit für mehr als 10 neue (je 52 s) → das Tempo deckelt.
    expect(buildDayPlan(cat, T0, { ...DEFAULT_CFG, min: 15, newPerDay: 10 }, {}).plan.fresh).toBe(10);
    expect(buildDayPlan(cat, T0, { ...DEFAULT_CFG, min: 21, newPerDay: 2 }, {}).plan.fresh).toBe(2);
    const nc = 104_000;
    const min = 60_000;
    // Mindestzahl: 5 ab 17 Wörter-Minuten (Emrah 28.12.2026), darunter 3, bei sehr kurzer Wörter-Zeit 1, nie über dem Tempo, bei Tempo 0 keine.
    expect(minNewFor(10, 18 * min, nc)).toBe(5);
    expect(minNewFor(10, 16 * min, nc)).toBe(3);
    // Rückstand ab zwei Tagen Arbeit: je Stufe eins weniger, nie unter zwei.
    expect([1.9, 2.1, 3.1, 4.1, 40].map((d) => minNewFor(10, 18 * min, nc, d))).toEqual([5, 4, 3, 2, 2]);
    expect(minNewFor(3, 18 * min, nc)).toBe(3);
    expect(minNewFor(10, 10 * min, nc)).toBe(2);
    expect(minNewFor(10, 5 * min, nc)).toBe(1);
    expect(minNewFor(1, 25 * min, nc)).toBe(1);
    expect(minNewFor(0, 25 * min, nc)).toBe(0);
    // Deckel der Wiederholungen: alles bis auf die Mindestzahl neuer, nie unter ihrem Anteil (60 %, mit fünf neuen die Hälfte).
    expect(reviewCapMs(10, 18 * min, nc)).toBe(18 * min - 5 * nc);
    expect(reviewCapMs(10, 18 * min, 75_000)).toBe(18 * min - 5 * 75_000);
    expect(reviewCapMs(10, 18 * min, 75_000, 10)).toBe(18 * min - 2 * 75_000);
    expect(reviewCapMs(10, 5 * min, nc)).toBe(5 * min - nc);
    expect(reviewCapMs(10, 3 * min, nc)).toBeCloseTo(REVIEW_SHARE * 3 * min);
    expect(reviewCapMs(0, 18 * min, nc)).toBe(18 * min);
    // Neue: Rest der Zeit, mindestens die Mindestzahl, höchstens das Tempo.
    expect(freshFor({ quota: 10, budgetMs: 18 * min, reviewMs: 0, nc })).toBe(10);
    expect(freshFor({ quota: 4, budgetMs: 18 * min, reviewMs: 0, nc })).toBe(4);
    expect(freshFor({ quota: 10, budgetMs: 18 * min, reviewMs: 18 * min, nc })).toBe(5);
    expect(freshFor({ quota: 0, budgetMs: 18 * min, reviewMs: 0, nc })).toBe(0);
  });
  // Emrah 28.12.2026, abends: „Fokus 80 % auf die Basis-Alltagswörter wie besprochen“.
  describe('„Alltag zuerst“: 80 % der Wörter-Zeit für die Alltagswörter', () => {
    const med = { intro: 25_000, gap_hint: 25_000, gap: 25_000 }; // neues Wort 75 s, Wiederholung 25 s
    const tag = <T extends { path: string }>(xs: T[], src: 'alltag' | 'own') => xs.map((x) => ({ ...x, path: x.path.replace('vocab/', `vocab/${src}-`), src }));
    const cfg = { ...DEFAULT_CFG, min: 18, newPerDay: 10 };
    const share = (items: ConstructorParameters<typeof Catalog>[0], c: typeof cfg & { focus?: 'mix' } = cfg) => {
      const { plan } = buildDayPlan(new Catalog(items), T0, c, med);
      const ms = (own: boolean) => plan.plan.filter((e) => e[0].includes('/alltag-') === own).reduce((a, e) => a + (e[1] === 'n' ? 75_000 : formMs(e[2], med)), 0) / 60_000;
      return { plan, everyday: ms(true), other: ms(false) };
    };
    it('viel Altes fällig, noch kein Alltagswort gelernt: zehn neue Wörter, Älteres füllt höchstens 20 %', () => {
      const x = share([...tag(mk(150, -9), 'own'), ...tag(fresh(20), 'own'), ...tag(fresh(40), 'alltag')]);
      expect(x.plan.fresh).toBe(10);
      expect(x.other).toBeLessThanOrEqual(0.2 * 18);
      expect(x.everyday).toBeGreaterThanOrEqual(3 * x.other);
      expect(x.plan.plan.filter((e) => e[1] === 'n' && e[0].includes('/own-'))).toHaveLength(1);
      // Was wartet, heißt nicht „auf die nächsten Tage verteilt“.
      expect(x.plan.sp).toBeUndefined();
    });
    it('Wiederholungen der Alltagswörter gehen vor neuen; ist beides viel, bleiben es 80 %', () => {
      const x = share([...tag(mk(150, -9), 'own'), ...tag(mk(20, -1), 'alltag'), ...tag(fresh(40), 'alltag')]);
      expect(x.plan.plan.filter((e) => e[1] !== 'n' && e[0].includes('/alltag-'))).toHaveLength(20);
      expect(x.other).toBeLessThanOrEqual(0.2 * 18);
      expect(x.everyday / (x.everyday + x.other)).toBeGreaterThanOrEqual(0.79);
      expect(x.plan.fresh).toBeGreaterThanOrEqual(NEW_FULL - 1);
      expect(x.plan.min).toBeLessThanOrEqual(18);
      // Älteres steht zwischen den Alltagswörtern, nie am Anfang.
      expect(x.plan.plan[0]![0]).toContain('/alltag-');
    });
    it('alter Rückstand bremst die Alltagswörter nicht, ihr eigener schon', () => {
      const old = share([...tag(mk(300, -9), 'own'), ...tag(mk(12, -1), 'alltag'), ...tag(fresh(40), 'alltag')]);
      const own = share([...tag(mk(300, -9), 'alltag'), ...tag(fresh(40), 'alltag')]);
      expect(old.plan.fresh).toBeGreaterThanOrEqual(NEW_FULL);
      expect(own.plan.fresh).toBe(NEW_LOW);
    });
    it('„Alles gemischt“ und eine leere Alltagsliste: die alte Regel', () => {
      const items = [...tag(mk(150, -9), 'own'), ...tag(fresh(40), 'alltag')];
      expect(share(items, { ...cfg, focus: 'mix' }).other).toBeGreaterThan(9);
      expect(share(tag(mk(150, -9), 'own')).other).toBeGreaterThan(11);
    });
    it('freie Runde: zehn Karten, davon höchstens zwei andere, solange Alltagswörter fällig sind', () => {
      const cat = new Catalog([...tag(mk(50, -20), 'own'), ...tag(mk(20, -1), 'alltag'), ...tag(fresh(5), 'alltag')]);
      const run = new SessionRun('free10', cat, null, T0, { cfg });
      expect(run.ahead().map((x) => x.path.includes('/alltag-')).filter(Boolean)).toHaveLength(8);
    });
  });
  it('realistische Zeiten (planMed), 18/21/25 Wörter-Minuten, 60 fällig, 10 neue verfügbar: Wiederholungen werden nie verdrängt', () => {
    const med = planMed(null);
    const cat = new Catalog([...mk(60, -1), ...fresh(10)]);
    const nc = newCostMs(med);
    const one = formMs('gap', med);
    expect(nc).toBe(104_000);
    const seen: Record<number, [number, number]> = {};
    for (const min of [18, 21, 25]) {
      const budget = min * 60_000;
      const { plan } = buildDayPlan(cat, T0, { ...DEFAULT_CFG, min, newPerDay: 10 }, med);
      const reviews = plan.plan.filter((e) => e[1] !== 'n');
      const reviewMs = reviews.reduce((a, e) => a + formMs(e[2], med), 0);
      seen[min] = [reviews.length, plan.fresh];
      // Die Wiederholungen bekommen alles bis auf den Platz der zwei neuen – mindestens die Hälfte der Wörter-Zeit, sofern so viel fällig ist.
      expect(reviewMs).toBeGreaterThan(Math.min(60 * one, reviewCapMs(10, budget, nc)) - one);
      expect(reviewMs).toBeGreaterThanOrEqual(Math.min(60 * one, REVIEW_SHARE_FULL * budget) - one);
      // Neue: mindestens 2, höchstens das Tempo, und nie mehr, als nach den Wiederholungen übrig ist.
      expect(plan.fresh).toBeGreaterThanOrEqual(MIN_NEW);
      expect(plan.fresh).toBeLessThanOrEqual(Math.max(NEW_FULL, Math.floor((budget - reviewMs) / nc)));
      expect(plan.min).toBeLessThanOrEqual(min + 0.05);
    }
    // Vorher (Regel 08.11.): 21 und 25 Minuten → 10 neue und höchstens eine Handvoll Wiederholungen (Prüfbericht S1).
    expect(seen).toEqual({ 18: [23, 4], 21: [30, 4], 25: [35, 5] });
    // Wenig fällig (5): die neuen füllen den Rest, höchstens das Tempo.
    const few = new Catalog([...mk(5, -1), ...fresh(10)]);
    expect(buildDayPlan(few, T0, { ...DEFAULT_CFG, min: 18, newPerDay: 10 }, med).plan.fresh).toBe(9);
    expect(buildDayPlan(few, T0, { ...DEFAULT_CFG, min: 18, newPerDay: 4 }, med).plan.fresh).toBe(4);
    expect(buildDayPlan(few, T0, { ...DEFAULT_CFG, min: 25, newPerDay: 10 }, med).plan.fresh).toBe(10);
  });
  it('der erste Abruf nach dem Einführungstag steht immer im Plan und kommt zuerst (E3: „gestern gelernt“)', () => {
    const yesterday = dayKey(T0 - D);
    const young = Array.from({ length: 12 }, (_, i) => {
      const l = learned(T0 - D);
      return { path: `vocab/young-${i}`, lex: { ...l, intro: yesterday, day: yesterday, u: { ...l.u, due: T0 }, b: { ...l.b!, due: T0 } }, order: 500 + i };
    });
    expect(firstRecallOpen(young[0]!.lex, dayKey(T0))).toBe(true);
    // Nicht mehr „erster Abruf“: seither gebucht, heute eingeführt, oder vor mehr als 3 Lerntagen eingeführt (z. B. übernommene Wörter).
    expect(firstRecallOpen({ intro: yesterday, day: dayKey(T0) }, dayKey(T0))).toBe(false);
    expect(firstRecallOpen({ intro: dayKey(T0), day: null }, dayKey(T0))).toBe(false);
    expect(firstRecallOpen({ intro: dayKey(T0 - 9 * D), day: null }, dayKey(T0))).toBe(false);
    const med = planMed(null);
    // 5 Wörter-Minuten Deckel wären 6 Wiederholungen; die 12 von gestern kommen trotzdem alle, vor den 200 alten Kernwörtern.
    const cat = new Catalog([...mk(200, -3, 'core'), ...young, ...fresh(4)]);
    const { plan } = buildDayPlan(cat, T0, { ...DEFAULT_CFG, min: 5, newPerDay: 10 }, med);
    expect(plan.plan.slice(0, 12).map((e) => e[0]).sort()).toEqual(young.map((y) => y.path).sort());
    // Am kurzen Tag gilt die Zeit auch für sie.
    const short = buildDayPlan(cat, T0, { ...DEFAULT_CFG, min: 5, newPerDay: 2, short: true }, med).plan;
    expect(short.plan.filter((e) => e[0].includes('young')).length).toBeLessThan(12);
    expect(short.fresh).toBe(1);
  });
  it('Kontingent 0 → keine neuen', () => {
    const cat = new Catalog([...mk(5, -1), ...fresh(10)]);
    expect(buildDayPlan(cat, T0, { ...DEFAULT_CFG, newPerDay: 0 }, {}).plan.fresh).toBe(0);
  });
  // Offensive O1 (23.12.2026, Befund B3): der Rückstand wird abgebaut, nicht verschoben. Vorher bekamen hier alle Randwörter neue Termine.
  it('Rückstand: höchstens 1 Tagesbudget, Kernwörter zuerst, nichts Gefährdetes wird verschoben', () => {
    const cat = new Catalog([...mk(60, -3, 'core'), ...mk(140, -3, 'edge'), ...fresh(3)]);
    const { plan, moves } = buildDayPlan(cat, T0, DEFAULT_CFG, {});
    expect(plan.min).toBeLessThanOrEqual(DEFAULT_CFG.min + 3.1);
    expect(moves).toEqual([]);
    expect(plan.moved).toBe(0);
    const due = plan.plan.filter((e) => e[1] !== 'n');
    // Kernwörter zuerst; jeder 5. Platz gehört dem am längsten wartenden Wort (hier alle gleich lang).
    expect(due.filter((e) => e[0].includes('core')).length).toBeGreaterThanOrEqual(Math.floor(due.length * 0.75));
    // Start-Bildschirm: `sp` zählt den ganzen Rückstand auf höchstens 7 Lerntage.
    const sp = plan.sp ?? [];
    expect(sp.reduce((a, x) => a + x[1], 0)).toBe(200 - plan.due);
    for (const [d] of sp) expect(d > dayKey(T0) && d <= addDays(dayKey(T0), 7)).toBe(true);
    expect(vmodDayWriteSchema.safeParse({ v: 1, ...plan }).success).toBe(true);
  });
  it('Rückstand: am nächsten Tag kommen dieselben offenen Wörter dran, keins bleibt liegen (Befund B3: im Mittel 18 Tage überfällig)', () => {
    const cat = new Catalog(mk(120, -3, 'edge'));
    const seen = new Set<string>();
    for (let d = 0; d < 8 && seen.size < 120; d++) {
      const { plan } = buildDayPlan(cat, T0 + d * D, DEFAULT_CFG, {});
      for (const [p] of plan.plan) {
        seen.add(p);
        cat.byPath.delete(p);
      }
    }
    expect(seen.size).toBe(120);
  });
  it('Rückstand: gefestigte Wörter, die noch sicher sitzen, bekommen einmal ihren echten Termin; junge und zuletzt falsche nie', () => {
    const safe = (i: number, over: Partial<Lex>, sd = 7): Item => {
      const l = learned(T0 - 20 * D);
      const tr = { ...l.b!, s: 60, last: T0 - 7 * D, sd, due: T0 - 1000, st: 2 as const, reps: 5 };
      return { path: `vocab/safe-${i}`, lex: { ...l, day: null, ev: { ...l.ev, f: ['2026-10-01', '2026-10-10'] }, u: { ...tr }, b: { ...tr }, lv: 4, ...over }, order: 900 + i };
    };
    const cat = new Catalog([...mk(200, -3), safe(1, {}), safe(2, { lv: 2 }), safe(3, {}, 1), safe(4, { ct: { at: T0 - D, w: null } })]);
    const { moves } = buildDayPlan(cat, T0, DEFAULT_CFG, {});
    expect(moves.map((m) => m.path)).toEqual(['vocab/safe-1']);
    expect(moves[0]!.to > dayKey(T0) && moves[0]!.to <= addDays(dayKey(T0 - 7 * D), WAIT_MAX_DAYS)).toBe(true);
    const before = cat.get('vocab/safe-1')!.lex;
    const after = applyMove(before, moves[0]!, dayStartOf);
    // Nur die Termine ändern sich; Stufe, Stabilität, Belege und `mv` bleiben.
    expect({ ...after, u: { ...after.u, due: 0 }, b: { ...after.b!, due: 0 } }).toEqual({ ...before, u: { ...before.u, due: 0 }, b: { ...before.b!, due: 0 } });
    expect(after.b!.due).toBe(dayStartOf(moves[0]!.to));
    // data-guard O1: Verstehen gerade verfehlt (Abstand 1 Tag), Benutzen stark und noch nicht fällig → bleibt fällig.
    const missedU = safe(5, {});
    missedU.lex.b!.due = T0 + 3 * D;
    missedU.lex.u.sd = 1;
    expect(buildDayPlan(new Catalog([...mk(200, -3), missedU]), T0, DEFAULT_CFG, {}).moves).toEqual([]);
    // Ein späterer Termin der anderen Spur bleibt, wie er ist.
    const later = { ...before, b: { ...before.b!, due: T0 + 3 * D } };
    expect(applyMove(later, moves[0]!, dayStartOf).b!.due).toBe(T0 + 3 * D);
    // learning-scientist O1: neues Wort auf Stufe 3 mit erst einem Beleg-Tag darf nicht warten.
    expect(buildDayPlan(new Catalog([...mk(200, -3), safe(6, { ev: { f: ['2026-10-10'], o: 0, s: 0 } })]), T0, DEFAULT_CFG, {}).moves).toEqual([]);
    // Gestern falsch: kommt vor allen älteren Wörtern, auch vor Kernwörtern („kommt morgen wieder“).
    const missed = safe(7, { pri: 'edge' }, 1);
    missed.lex.b!.last = T0 - D;
    expect(buildDayPlan(new Catalog([...mk(200, -3, 'core'), missed]), T0, DEFAULT_CFG, {}).plan.plan[0]![0]).toBe('vocab/safe-7');
    // Ohne Rückstand wird nichts verschoben.
    expect(buildDayPlan(new Catalog([safe(1, {})]), T0, DEFAULT_CFG, {}).moves).toEqual([]);
  });
  it('ohne Rückstand kein `sp`', () => {
    expect(buildDayPlan(new Catalog([...mk(5, -1), ...fresh(3)]), T0, DEFAULT_CFG, {}).plan.sp).toBeUndefined();
  });
  it('Neuzeichnen würfelt nicht: gleicher Stand → gleicher Plan (Kap. 15)', () => {
    const cat = new Catalog([...mk(30, -1), ...fresh(8)]);
    expect(buildDayPlan(cat, T0, DEFAULT_CFG, {}).plan).toEqual(buildDayPlan(cat, T0 + 3_600_000, DEFAULT_CFG, {}).plan);
  });
  it('nie Kollokation am Einführungstag ihres Kernworts, nie zwei verwechselbare neue', () => {
    const a = { path: 'vocab/decision', lex: emptyLex('w', 'edge', T0), order: 1 };
    const b = { path: 'vocab/make-a-decision', lex: { ...emptyLex('col', 'edge', T0), core: 'vocab/decision' }, order: 2 };
    const c = { path: 'vocab/affect', lex: { ...emptyLex('w', 'edge', T0), pair: 'vocab/effect' }, order: 3 };
    const d = { path: 'vocab/effect', lex: emptyLex('w', 'edge', T0), order: 4 };
    const { plan } = buildDayPlan(new Catalog([a, b, c, d]), T0, DEFAULT_CFG, {});
    const ids = plan.plan.filter((e) => e[1] === 'n').map((e) => e[0]);
    expect(ids).toContain('vocab/decision');
    expect(ids).not.toContain('vocab/make-a-decision');
    expect(ids.includes('vocab/affect') && ids.includes('vocab/effect')).toBe(false);
  });
});

describe('reportEvidence: Planwirkung nur unter vier Bedingungen (plan.md §2.2)', () => {
  const l = learned(T0 - 10 * D);
  it('vorgegebenes Wort (cued), nicht getippt, gesehen → keine Planwirkung', () => {
    expect(evidencePlans(l, { kind: 'used', typed: true, cued: true, t: T0 })).toBe(false);
    expect(evidencePlans(l, { kind: 'used', typed: false, cued: false, t: T0 })).toBe(false);
    expect(evidencePlans(l, { kind: 'seen', typed: true, cued: false, t: T0 })).toBe(false);
  });
  it('getippt, frei, heute ohne Buchung, R < 0,95 → Planwirkung; heute schon gebucht → keine', () => {
    expect(evidencePlans(l, { kind: 'recalled', typed: true, cued: false, t: T0 })).toBe(true);
    expect(evidencePlans({ ...l, day: dayKey(T0) }, { kind: 'recalled', typed: true, cued: false, t: T0 })).toBe(false);
  });
});

describe('Kontrastkarte lex.ct (M14, V3 Schritt 3)', () => {
  it('Verwechslung mit einem anderen Wort öffnet eine Kontrastkarte; „Das wusste ich eigentlich“ nicht', () => {
    const r = applyAnswer(learned(T0 - 5 * D), ans(T0, { outcome: 'other', hit: 'become' }), ctx());
    expect(r.lex.ct).toEqual({ at: T0, w: 'become' });
    const o = applyAnswer(learned(T0 - 5 * D), ans(T0, { outcome: 'other', hit: 'become', flags: 2 }), ctx());
    expect(o.lex.ct).toBeUndefined();
  });
  it('die Kontrastkarte selbst: keine Note, keine Buchung, Plan unverändert, Karte danach geschlossen', () => {
    const l = { ...learned(T0 - 5 * D), ct: { at: T0 - D, w: 'become' } };
    const r = applyAnswer(l, ans(T0, { form: 'contrast', outcome: 'wrong' }), ctx());
    expect(r.grade).toBeNull();
    expect(r.booked).toEqual([]);
    expect(r.lex.ct).toBeUndefined();
    expect([r.lex.u, r.lex.b, r.lex.lv, r.lex.lc, r.lex.day]).toEqual([l.u, l.b, l.lv, l.lc, l.day]);
  });
  it('Kontrastkarte falsch: Termin höchstens morgen (Verwechslung besteht weiter); richtig: Termin unverändert', () => {
    const l = { ...learned(T0 - 5 * D), ct: { at: T0 - D, w: 'become' } };
    const far = { ...l, u: { ...l.u, due: T0 + 9 * D }, b: { ...l.b!, due: T0 + 9 * D } };
    const bad = applyAnswer(far, ans(T0, { form: 'contrast', outcome: 'wrong' }), ctx()).lex;
    expect(bad.b!.due).toBeLessThanOrEqual(dayStartOf(addDays(dayKey(T0), 1)));
    expect(bad.u.due).toBeLessThanOrEqual(dayStartOf(addDays(dayKey(T0), 1)));
    const good = applyAnswer(far, ans(T0, { form: 'contrast', outcome: 'ok' }), ctx()).lex;
    expect([good.u.due, good.b!.due]).toEqual([far.u.due, far.b.due]);
  });
  it('fällige Abfrage richtig schließt einen Kontrast von einem früheren Tag; am Tag der Verwechslung nicht; gemeldete Kontrastkarte schließt ihn', () => {
    const l = learned(T0 - 5 * D);
    const t = l.b!.due + 3600_000;
    expect(applyAnswer({ ...l, ct: { at: t - 2 * D, w: 'become' } }, ans(t), ctx()).lex.ct).toBeUndefined();
    expect(applyAnswer({ ...l, ct: { at: t - 60_000, w: 'become' } }, ans(t), ctx()).lex.ct).toEqual({ at: t - 60_000, w: 'become' });
    expect(applyAnswer({ ...l, ct: { at: t - 2 * D, w: 'become' } }, ans(t, { form: 'contrast', outcome: 'unfair' }), ctx()).lex.ct).toBeUndefined();
  });
  it('Leech bei einer Lehrer-Falle (ff/Paar) öffnet eine Kontrastkarte ohne Verwechslungswort; ohne Falle nicht', () => {
    let a = learned(T0 - 40 * D);
    let b = a;
    for (let i = 0; i < 6; i++) {
      const t = T0 - (30 - i * 4) * D;
      a = applyAnswer({ ...a, day: null }, ans(t, { outcome: 'wrong' }), ctx({ ff: true })).lex;
      b = applyAnswer({ ...b, day: null }, ans(t, { outcome: 'wrong' }), ctx()).lex;
    }
    expect(a.lc).toBe(b.lc);
    expect(a.lc).toBe(6);
    expect(a.ct).toMatchObject({ w: null });
    expect(b.ct).toBeUndefined();
  });
});
