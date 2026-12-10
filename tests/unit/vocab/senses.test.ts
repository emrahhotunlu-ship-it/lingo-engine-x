import { describe, expect, it } from 'vitest';
import { createWriter } from '../../../src/data/writer';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import { lexOf } from '../../../src/modules/vocab/data/lex';
import { applyAnswer, emptyLex, FLAG } from '../../../src/modules/vocab/domain/planner';
import { acceptSenses, deAll, freshMeanings, lastMeaning, matchCard, meaningFor, meaningsOf, mnOf, mnsPatch, pickMeaning, rankFrom, rankOf, senseChoice, senseSlot, SENSE_EVERY, viewOf } from '../../../src/modules/vocab/domain/senses';
import { exampleKey, exDeKey, sentenceKey } from '../../../src/modules/vocab/domain/card';
import type { Lex } from '../../../src/modules/vocab/domain/types';
import { cardOf, evaluate, senseDoc } from '../../../src/modules/vocab/domain/flow';
import { whyOf } from '../../../src/modules/vocab/domain/band';
import { SENSES_EXAMPLE, wordSenses } from '../../../src/modules/vocab/prompts/senses';
import { fillSenses } from '../../../src/modules/vocab/ui/senses';
import { LearnRun } from '../../../src/modules/vocab/ui/learnRun';
import type { VocabAi } from '../../../src/modules/vocab/aiPort';
import type { CheckDict } from '../../../src/modules/vocab/domain/check';
import type { Task } from '../../../src/modules/vocab/domain/session';
import { wordSensesReply } from '../../../src/platform/dev/canned/vocab';
import { TEMPLATES } from '../../../src/prompts/registry';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md): EINE Karte je Wort mit bis zu 3 Bedeutungen (`mns`) und einem
// Lernstand; Anlegen beim Hinzufügen (word-senses@1), Wahl der Bedeutung je Abfrage (nach Rang gewichtet), Wertung mit/ohne Satz, Übung
// „Welche Bedeutung ist hier gemeint?“, Anzeige. Nur erfundene Daten.

type Doc = Record<string, unknown>;
const T0 = Date.parse('2026-11-30T18:00:00Z');
const D = 86_400_000;
const dict: CheckDict = { isWord: () => false, misspell: new Map(), confusable: new Map(), toUS: (w) => w };
const PROFILE: Doc = { vcfg: { min: 15, ret: 0.9, mod: 1 } };
const SCHEMA: Doc = { vocabModule: { v: 1, t: 1, state: 'done' } };

/** Eingeführtes Lexem mit Stufe `lv`, Stabilität `s`, Verstehen fällig (`uDue`), Benutzen später. */
function learnt(lv: number, s: number, o: { uDue?: number; bDue?: number; uN?: number; sn?: string } = {}): Lex {
  const tr = (due: number) => ({ due, s, d: 4, st: 2, reps: 4, lapses: 0, last: T0 - 10 * D, sd: 5, ls: 0 });
  return {
    ...emptyLex('w', 'core', T0 - 30 * D),
    lv,
    intro: '2026-11-01',
    u: tr(o.uDue ?? T0 + 20 * D),
    b: tr(o.bDue ?? T0 + 20 * D),
    sn: [[o.sn ?? 'a', '2026-11-20']],
    fq: { l: 'gap', c: 0, h: { meaning: [o.uN ?? 0, o.uN ?? 0] }, nb: 0, ak: null, ew: [] },
  };
}
const card = { head: 'appeal', pv: false, de: 'Berufung', pos: 'noun', ex: 'The court rejected the appeal last week.' };
const cannedRaw = (word = 'appeal', de = 'Berufung'): unknown => JSON.parse(wordSensesReply(`Word: ${word}\nCard part of speech: noun\nCard meaning (German): ${de}\nCard sentence: x`));

const REIZ = {
  pos: 'noun',
  de: 'Reiz, Anziehungskraft',
  def: 'the quality that makes something attractive',
  ex: 'The [appeal] of the new office is the rooftop terrace.',
  exDe: 'Der Reiz des neuen Büros ist die Dachterrasse.',
  cue: 'terrace',
  wx: [{ en: 'Remote work lost some of its appeal for the young team.', de: 'Homeoffice verlor für das junge Team etwas von seinem Reiz.', pv: 'word-senses@1', t: T0 }],
  col: [{ p: 'broad appeal', de: 'breite Anziehungskraft' }],
  t: T0 - D,
  by: 'care:sense-appeal',
};
const APPEAL: Doc = { word: 'appeal', de: 'Berufung', def: 'a formal request to a court to change a decision', pos: 'noun', ex: 'The company filed an [appeal] against the court decision.', mns: [REIZ] };

describe('Datenmodell: eine Karte, mehrere Bedeutungen (mns, mrk)', () => {
  it('meaningsOf: die Karte ist Bedeutung 0, gültige mns danach; ungültige fallen still weg', () => {
    const ms = meaningsOf({ ...APPEAL, mns: [REIZ, { de: 'Appell' }, 'x'] });
    expect(ms.map((m) => [m.i, m.de])).toEqual([
      [0, 'Berufung'],
      [1, 'Reiz, Anziehungskraft'],
    ]);
    expect(meaningsOf({ word: 'x', de: 'y' })).toHaveLength(1);
  });

  it('Rang (mrk): gilt nur, wenn er genau die Bedeutungen ordnet; Liste in Rangfolge', () => {
    const doc = { ...APPEAL, mrk: [1, 0] };
    expect(rankOf(doc, meaningsOf(doc)).map((m) => m.i)).toEqual([1, 0]);
    expect(deAll(doc)).toBe('Reiz, Anziehungskraft · Berufung');
    expect(deAll({ ...APPEAL, mrk: [0, 2] })).toBe('Berufung · Reiz, Anziehungskraft');
    expect(deAll({ word: 'x', de: 'y' })).toBe('y');
  });

  it('rankFrom: Claudes Reihenfolge, Karte an ihrem Platz (Karte = 2. Bedeutung → [1, 0, 2])', () => {
    expect(rankFrom(3, 1, [1, null, 2])).toEqual([1, 0, 2]);
    expect(rankFrom(2, 0, [null, 1])).toEqual([0, 1]);
    // Eine Bedeutung fiel weg (kein mns-Index): die übrigen rücken auf, fehlende kommen ans Ende.
    expect(rankFrom(2, 2, [1, null, null])).toEqual([1, 0]);
  });

  it('mnsPatch: nur fehlende (gleiche de = schon da), höchstens 3 Bedeutungen insgesamt; idempotent', () => {
    const a = acceptSenses(cannedRaw(), card, T0);
    const m = mnOf(a.senses[1]!, 'appeal', false, 'word-senses@1', T0)!;
    expect(m).toMatchObject({ de: 'Anziehungskraft, Reiz', pos: 'noun', cue: 'freedom', by: 'word-senses@1' });
    expect(m.ex).toContain('[appeal]');
    const p1 = mnsPatch({ de: 'Berufung' }, [m])!;
    expect(p1.added).toEqual([0]);
    expect(mnsPatch({ de: 'Berufung', mns: p1.mns }, [m])).toBeNull();
    expect(mnsPatch({ de: 'Anziehungskraft, Reiz' }, [m])).toBeNull();
    const full = mnsPatch({ de: 'A', mns: [{ de: 'B' }, { de: 'C' }] }, [m]);
    expect(full).toBeNull();
  });

  it('freshMeanings: nur aus der Pflege und in den letzten 7 Tagen', () => {
    expect(freshMeanings(APPEAL, T0).map((m) => m.de)).toEqual(['Reiz, Anziehungskraft']);
    expect(freshMeanings(APPEAL, T0 + 9 * D)).toEqual([]);
    expect(freshMeanings({ ...APPEAL, mns: [{ ...REIZ, by: 'word-senses@1' }] }, T0)).toEqual([]);
  });
});

describe('Wahl der Bedeutung je Abfrage (nach Rang gewichtet)', () => {
  const draws = (ranked: number[], last: number | null, n = 10_000): Record<number, number> => {
    const out: Record<number, number> = {};
    for (let i = 0; i < n; i++) {
      const k = pickMeaning(ranked, last, ((i * 7919) % n) / n, ((i * 104_729) % n) / n);
      out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  };
  it('2 Bedeutungen ≈ 70/30, 3 Bedeutungen ≈ 60/30/10 (fester Zufall)', () => {
    const two = draws([0, 1], null);
    expect(two[0]! / 10_000).toBeCloseTo(0.7, 1);
    const three = draws([2, 0, 1], null);
    expect(three[2]! / 10_000).toBeCloseTo(0.6, 1);
    expect(three[0]! / 10_000).toBeCloseTo(0.3, 1);
    expect(three[1]! / 10_000).toBeCloseTo(0.1, 1);
  });
  it('nie dieselbe Nebenbedeutung zweimal hintereinander; die Hauptbedeutung darf sich wiederholen', () => {
    expect(draws([0, 1], 1)[1] ?? 0).toBe(0);
    expect(draws([0, 1, 2], 2)[2] ?? 0).toBe(0);
    expect(draws([0, 1], 0)[0]!).toBeGreaterThan(6000);
  });
  it('zuletzt gezeigte Bedeutung aus dem zuletzt gezeigten Satz; meaningFor ist je Stand fest', () => {
    const ms = meaningsOf(APPEAL);
    expect(lastMeaning(learnt(5, 9, { sn: sentenceKey('The appeal of the new office is the rooftop terrace.') }), ms)).toBe(1);
    expect(lastMeaning(learnt(5, 9), ms)).toBe(0);
    const lex = learnt(5, 9, { sn: sentenceKey('The appeal of the new office is the rooftop terrace.') });
    expect(meaningFor('vocab/appeal', lex, APPEAL)?.i).toBe(0);
    expect(meaningFor('vocab/appeal', lex, APPEAL)).toEqual(meaningFor('vocab/appeal', lex, APPEAL));
    expect(meaningFor('vocab/x', lex, { word: 'x', de: 'y' })).toBeNull();
  });
  it('Sicht auf eine Bedeutung: ihre de, ihr Satz (als Claude-Satz, nicht als Ankersatz), ihr Hinweiswort', () => {
    const v = viewOf(APPEAL, meaningsOf(APPEAL)[1]!);
    expect(v).toMatchObject({ de: 'Reiz, Anziehungskraft', ex: '' });
    expect((v.wx as Doc[]).map((x) => x.en)).toEqual(['The appeal of the new office is the rooftop terrace.', 'Remote work lost some of its appeal for the young team.']);
  });
});

const task = (form: Task['form'], o: Partial<Task> = {}): Task => ({ path: 'vocab/appeal', form, step: 0, intro: false, planned: true, why: 'due', sent: 's', cue: true, ...o });

describe('Karte: Satz, „Gesucht“ und Wertung aus der gewählten Bedeutung', () => {
  it('Lücke im Satz der Bedeutung 1: „Gesucht“ mit ihrer de; Bedeutung lesen dort: Berufung ist falsch, Reiz richtig', () => {
    const lex = learnt(3, 9, { sn: 'a' });
    // Festes Wort, dessen Ziehung die Nebenbedeutung trifft: über viele Stände suchen (rein, ohne Zufall von außen).
    let found: { lex: Lex } | null = null;
    for (let r = 0; r < 60 && !found; r++) {
      const l = { ...lex, u: { ...lex.u, reps: r } };
      if (meaningFor('vocab/appeal', l, APPEAL)?.i === 1) found = { lex: l };
    }
    expect(found).not.toBeNull();
    const gap = cardOf({ task: task('gap'), doc: APPEAL, lex: found!.lex, teach: {}, nowMs: T0, sbGate: null })!;
    expect(gap.meaning).toBe(1);
    expect(gap.de).toBe('Reiz, Anziehungskraft');
    expect(gap.sentence?.sent.en).toMatch(/appeal/);
    expect(gap.otherSenses).toEqual(['Berufung']);
    const mean = cardOf({ task: task('meaning'), doc: APPEAL, lex: found!.lex, teach: {}, nowMs: T0, sbGate: null })!;
    expect(mean.mode).toBe('meaning');
    expect(evaluate(mean, 'Berufung', dict)).toMatchObject({ outcome: 'wrong', note: 'sense' });
    expect(evaluate(mean, 'Reiz', dict).outcome).toBe('ok');
  });

  it('ohne Satz (Hören → Bedeutung): jede Bedeutung zählt, die Lösung nennt alle', () => {
    const c = cardOf({ task: task('tone_mean'), doc: APPEAL, lex: learnt(3, 9), teach: {}, nowMs: T0, sbGate: null })!;
    expect(c.mode).toBe('tone_mean');
    expect(c.de).toBe('Berufung; Reiz, Anziehungskraft');
    expect(evaluate(c, 'Berufung', dict).outcome).toBe('ok');
    expect(evaluate(c, 'Reiz', dict).outcome).toBe('ok');
  });

  it('Einführung (Emrah 10.12.2026, „alle gleich lernen“): ALLE Bedeutungen in Rangfolge, je Wortart, Bedeutung, Definition, Satz mit Fundstelle, Übersetzung', () => {
    const c = cardOf({ task: task('intro', { intro: true }), doc: { ...APPEAL, mrk: [1, 0] }, lex: { ...emptyLex('w', 'core', T0) }, teach: {}, nowMs: T0, sbGate: null })!;
    expect(c.de).toBe('Reiz, Anziehungskraft');
    expect(c.meanings!.map((m) => [m.i, m.de, m.pos])).toEqual([
      [1, 'Reiz, Anziehungskraft', 'noun'],
      [0, 'Berufung', 'noun'],
    ]);
    const d = cardOf({ task: task('intro', { intro: true }), doc: { ...APPEAL, exDe: { [exDeKey('The company filed an appeal against the court decision.')]: 'Die Firma legte Berufung gegen das Urteil ein.' } }, lex: { ...emptyLex('w', 'core', T0) }, teach: {}, nowMs: T0, sbGate: null })!;
    expect(d.de).toBe('Berufung');
    const [main, reiz] = d.meanings!;
    expect(main).toMatchObject({ i: 0, de: 'Berufung', def: 'a formal request to a court to change a decision', ex: 'The company filed an appeal against the court decision.', exDe: 'Die Firma legte Berufung gegen das Urteil ein.' });
    expect(main!.ex.slice(main!.mark![0], main!.mark![1])).toBe('appeal');
    expect(reiz).toMatchObject({ i: 1, de: 'Reiz, Anziehungskraft', def: 'the quality that makes something attractive', exDe: 'Der Reiz des neuen Büros ist die Dachterrasse.' });
    expect(reiz!.ex.slice(reiz!.mark![0], reiz!.mark![1])).toBe('appeal');
    // Ein Wort mit einer Bedeutung: keine Blöcke.
    expect(cardOf({ task: task('intro', { intro: true }), doc: { word: 'appeal', de: 'Berufung', ex: 'The company filed an [appeal] today.' }, lex: { ...emptyLex('w', 'core', T0) }, teach: {}, nowMs: T0, sbGate: null })!.meanings).toBeUndefined();
  });
});

describe('Prüfer-Befunde (Lernwissenschaft 1–8, Daten 9–11)', () => {
  /** Lexem mit offenem Wiederholungsschritt von heute: die Bedeutung des zuletzt gezeigten Satzes kommt noch einmal (Nr. 4). */
  const retry = (sn: string): Lex => ({ ...learnt(3, 9, { sn }), step: { n: 11, at: T0 - 60_000, gap: 3 } });
  const REIZ_EN = 'The appeal of the new office is the rooftop terrace.';

  it('Nr. 4: nach einem Fehler heute dieselbe Bedeutung, ohne Losen', () => {
    expect(meaningFor('vocab/appeal', retry(sentenceKey(REIZ_EN)), APPEAL, T0)?.i).toBe(1);
    expect(meaningFor('vocab/appeal', retry('a'), APPEAL, T0)?.i).toBe(0);
  });

  it('Nr. 1 (Blocker): Bedeutung 0 nimmt nur sichere Sätze (Ankersatz, geprüfte wx); sonst ohne Satz', () => {
    const risky: Doc = { ...APPEAL, ex: '', xEx: [{ en: 'The appeal of remote work is clear to everyone here.' }], sb: [{ en: 'Its appeal grew among the young staff last spring.', src: 'read' }] };
    const c = cardOf({ task: task('gap'), doc: risky, lex: retry('a'), teach: {}, nowMs: T0, sbGate: null })!;
    expect(c.meaning).toBe(0);
    expect(c.sentence).toBeNull();
    const ok = cardOf({ task: task('gap'), doc: { ...risky, wx: [{ en: 'Our lawyer filed an appeal with the federal court.', de: 'x', pv: 'word-know@1' }] }, lex: retry('a'), teach: {}, nowMs: T0, sbGate: null })!;
    expect(ok.sentence?.sent.en).toBe('Our lawyer filed an appeal with the federal court.');
  });

  it('Nr. 2: im Satz mit mehreren Bedeutungen kein Wörterbuch-Ausweg', () => {
    const dictS: CheckDict = { ...dict, senses: () => [{ pos: 'noun', de: 'Berufung, Anziehung, Appell', def: '' }] };
    const c = cardOf({ task: task('meaning'), doc: APPEAL, lex: retry(sentenceKey(REIZ_EN)), teach: {}, nowMs: T0, sbGate: null })!;
    expect(c.sentence).not.toBeNull();
    expect(evaluate(c, 'Appell', dictS).outcome).toBe('wrong');
  });

  it('Nr. 3: Nebenbedeutung nimmt nur britische Formen aus den Lehrer-Angaben, kein gr.var', () => {
    const lex = { ...retry(sentenceKey(REIZ_EN)), gr: { var: ['attraction'] } };
    const c = cardOf({ task: task('gap'), doc: APPEAL, lex, teach: { syn: ['charm'], why: 'Hauptbedeutung', uk: ['appeal'] }, nowMs: T0, sbGate: null })!;
    expect(c.meaning).toBe(1);
    expect(c.teach).toEqual({ uk: ['appeal'] });
    expect(c.target.syn).toBeUndefined();
    expect(c.side).toBe(true);
  });

  it('Nr. 5: Fehler in einer Nebenbedeutung bucht „Schwer“ ohne Abstieg und Fehlerzähler; Wiederholung heute', () => {
    const lex = { ...learnt(5, 9, { uDue: T0 - D }), lc: 0 };
    const ctx = { cfg: { min: 15, ret: 0.9, newPerDay: 5, mod: 1 as const, restDow: null }, path: 'vocab/appeal', planned: true, load: () => 0, siblings: new Set<number>() };
    const side = applyAnswer(lex, { t: T0, form: 'meaning', outcome: 'wrong', hint: 0, ms: 5000, fk: 2000, sentence: 'h1', mi: 1, side: true }, ctx);
    expect([side.grade, side.lex.lv, side.lex.lc, side.lex.step?.n]).toEqual([2, 5, 0, 11]);
    const main = applyAnswer(lex, { t: T0, form: 'meaning', outcome: 'wrong', hint: 0, ms: 5000, fk: 2000, sentence: 'a', mi: 0 }, ctx);
    expect([main.grade, main.lex.lv, main.lex.lc]).toEqual([1, 4, 1]);
  });

  it('Nr. 7/8: Warum in der Mehrzahl bei 3 Bedeutungen; ohne Hinweiswort das typische Muster', () => {
    const base = { check: { outcome: 'ok' as const }, given: 'Reiz', answer: 'Reiz', de: 'appeal', pos: null, teach: {}, lang: 'de' as const, meaning: true };
    const w1 = whyOf({ ...base, sense: { def: '', other: null, otherDef: null, others: 'Berufung / Appell', n: 2, cue: null, pat: 'the appeal of sth' } });
    expect(w1).toMatchObject({ key: 'vmWhySenseOkPatPl', vars: { pat: 'the appeal of sth', other: 'Berufung / Appell' } });
    const w2 = whyOf({ ...base, check: { outcome: 'wrong' }, sense: { def: '', other: 'Berufung', otherDef: null, others: 'Berufung', n: 1, cue: 'terrace', pat: 'x' } });
    expect(w2.kind === 'rule' && w2.key).toBe('vmWhySenseWrongCue');
  });

  it('Nr. 10: mnsPatch kürzt nie und verwirft nichts Vorhandenes', () => {
    const a = acceptSenses(cannedRaw(), card, T0);
    const m = mnOf(a.senses[1]!, 'appeal', false, 'word-senses@1', T0)!;
    expect(mnsPatch({ de: 'Berufung', mns: ['kaputt'] }, [m])!.mns).toEqual(['kaputt', m]);
    expect(mnsPatch({ de: 'Berufung', mns: [{ de: 'A' }, { de: 'B' }, { de: 'C' }] }, [m])).toBeNull();
  });
});

describe('„Welche Bedeutung ist hier gemeint?“', () => {
  it('Platz: ab der Einführung jede 3. Verstehen-Abfrage, nie zweimal in Folge', () => {
    expect(SENSE_EVERY).toBe(3);
    expect(senseSlot(learnt(5, 9, { uN: 2 }))).toBe(true);
    expect(senseSlot(learnt(1, 1, { uN: 2 }))).toBe(true);
    expect(senseSlot(learnt(5, 9, { uN: 3 }))).toBe(false);
    const after = learnt(5, 9, { uN: 2 });
    expect(senseSlot({ ...after, fq: { ...after.fq!, l: 'choice' } })).toBe(false);
    expect(senseSlot({ ...emptyLex('w', 'core', T0) })).toBe(false);
  });

  it('Auswahl unter den Bedeutungen derselben Karte, Reihenfolge je Startwert fest', () => {
    const ms = meaningsOf(APPEAL);
    const c = senseChoice(ms, 1, 42)!;
    expect([...c.options].sort()).toEqual(['Berufung', 'Reiz, Anziehungskraft']);
    expect(c.options[c.right]).toBe('Reiz, Anziehungskraft');
    expect(senseChoice(ms, 1, 42)).toEqual(c);
    expect(senseChoice(ms.slice(0, 1), 0, 1)).toBeNull();
  });

  const run0 = async (mainDoc: Doc) => {
    const h = createMemoryDb({ seed: { 'vocab/appeal': mainDoc } });
    let now = T0;
    const store = { v: null as string | null, get: () => store.v, set: (x: string) => void (store.v = x), remove: () => void (store.v = null) };
    const run = new LearnRun({ deps: { writer: createWriter(h.db), device: 'phone' }, dict, lang: () => 'de', drafts: store, readDay: () => Promise.resolve(null), now: () => (now += 1000) });
    await run.start({ kind: 'pflicht', docs: [['vocab/appeal', mainDoc]], profile: PROFILE, schema: SCHEMA });
    if (run.get().k === 'start') run.begin();
    const tuples = () =>
      Object.entries(h.dump())
        .filter(([p]) => p.startsWith('vlog/'))
        .flatMap(([, d]) => Object.values(d.e as Doc)) as unknown[][];
    return { h, run, tuples };
  };

  it('Lernrunde: Verstehen-Abfrage wird zur Auswahl; richtig → „Bedeutung“ mit Kennzeichen, „Gut“, nicht in h.meaning; Warum nennt die andere', async () => {
    const { h, run, tuples } = await run0({ ...APPEAL, lex: learnt(5, 9, { uDue: T0 - D, uN: 2 }) });
    const v = run.get();
    if (v.k !== 'card' || !v.card.sense) throw new Error('keine Auswahl');
    expect([...v.card.sense.options].sort()).toEqual(['Berufung', 'Reiz, Anziehungskraft']);
    run.senseChoose(v.card.sense.right, { ms: 3000, fk: 3000 });
    const b = run.get();
    if (b.k !== 'band') throw new Error('kein Band');
    expect(b.check.outcome).toBe('ok');
    expect(b.band.why.kind === 'rule' && b.band.why.key).toMatch(/^vmWhySenseOk/);
    expect(b.band.alsoRight).toBe(false);
    run.next();
    await run.settled();
    const t = tuples()[0]!;
    expect([t[3], t[4], (t[11] as number) & FLAG.sense]).toEqual(['meaning', 3, FLAG.sense]);
    const lex = lexOf(h.dump()['vocab/appeal'])!;
    expect(lex.fq?.h.meaning).toEqual([2, 2]);
    expect(lex.fq?.l).toBe('choice');
  });

  it('falsch gewählt: mild (Stufe, Fehlerzähler, Beleg-Tage bleiben); langsam richtig: nur „Schwer“', async () => {
    const lex0 = { ...learnt(5, 9, { uDue: T0 - D, uN: 2 }), ev: { f: ['2026-11-10', '2026-11-12', '2026-11-14'], o: 0, s: 0 } };
    const a = await run0({ ...APPEAL, lex: lex0 });
    const v = a.run.get();
    if (v.k !== 'card' || !v.card.sense) throw new Error('keine Auswahl');
    a.run.senseChoose(1 - v.card.sense.right, { ms: 3000, fk: 3000 });
    const b = a.run.get();
    if (b.k !== 'band') throw new Error('kein Band');
    expect(b.band.why.kind === 'rule' && b.band.why.key).toMatch(/^vmWhySenseWrong/);
    a.run.next();
    await a.run.settled();
    const lex = lexOf(a.h.dump()['vocab/appeal'])!;
    expect([lex.lv, lex.lc, lex.ev.f.length]).toEqual([5, 0, 3]);
    const s = await run0({ ...APPEAL, lex: lex0 });
    const v2 = s.run.get();
    if (v2.k !== 'card' || !v2.card.sense) throw new Error('keine Auswahl');
    s.run.senseChoose(v2.card.sense.right, { ms: 20_000, fk: 20_000 });
    s.run.next();
    await s.run.settled();
    expect(s.tuples()[0]![4]).toBe(2);
  });
});

describe('S3 Prüfung word-senses@1', () => {
  it('Vorlage registriert: Stufe default, nie Cache, Hintergrund-Budget; Prompt enthält Wort, Karte und Satz', () => {
    expect(TEMPLATES).toContain(wordSenses);
    expect(wordSenses.tier).toBe('default');
    expect(wordSenses.cache).toBe(false);
    expect(wordSenses.budget?.bgPerDay).toBeGreaterThan(0);
    const p = wordSenses.build({ word: 'appeal', pos: 'noun', de: 'Berufung', ex: 'The court rejected the appeal.', ctx: 'IT sales' });
    expect(p).toContain('Word: appeal');
    expect(p).toContain('Card meaning (German): Berufung');
    expect(p).toContain('Learner work context: IT sales');
  });

  it('Beispielantwort (charge, nicht das Testwort appeal): Kopf und Wortpartner bestehen, ihre Sätze gelten als abgeschrieben', () => {
    const charge = { head: 'charge', pv: false, de: 'Gebühr', pos: 'noun', ex: 'The hotel added a cleaning charge to our bill.' };
    const raw = JSON.parse(SENSES_EXAMPLE) as { senses: { col: unknown[] }[] };
    const a = acceptSenses(raw, charge, T0);
    expect(a.senses).toEqual([]);
    expect(a.rejected.filter((r) => r === 'copy')).toHaveLength(4);
    expect(a.rejected).not.toContain('def');
    // Ohne die Abschrift-Sperre bestünde das Beispiel ganz: zwei Bedeutungen, je 2 Wortpartner, Hinweiswort und Muster.
    const fresh2 = [
      [
        { en: 'Our bank takes a monthly charge for each business card we order.', de: 'Unsere Bank verlangt eine monatliche Gebühr für jede Firmenkarte, die wir bestellen.', sit: 'finance', cue: 'bank' },
        { en: 'Shipping costs nothing, yet the hotel lists a charge for parking.', de: 'Der Versand kostet nichts, doch das Hotel verlangt eine Gebühr fürs Parken.', sit: 'travel', cue: 'hotel' },
      ],
      [
        { en: 'Local police filed a charge of theft against two young men.', de: 'Die örtliche Polizei erhob gegen zwei junge Männer Anklage wegen Diebstahls.', sit: 'news', cue: 'police' },
        { en: 'His lawyer says the charge will not hold up in court.', de: 'Sein Anwalt sagt, die Anklage wird vor Gericht nicht standhalten.', sit: 'news', cue: 'court' },
      ],
    ];
    const ex2 = JSON.parse(SENSES_EXAMPLE) as { senses: Record<string, unknown>[] };
    ex2.senses.forEach((x, i) => (x.sents = fresh2[i]));
    const own = acceptSenses(ex2, charge, T0);
    expect(own.senses.map((x) => [x.de, x.col.length, x.pat])).toEqual([
      ['Gebühr, Kosten', 2, 'a charge for sth'],
      ['Anklage, Vorwurf', 2, 'a charge of sth'],
    ]);
    expect(own.senses[1]!.sents.map((x) => x.cue)).toEqual(['police', 'court']);
    expect(own.card).toBe(0);
  });

  it('cardConflict: der Kartensatz passt zu keiner Bedeutung → keine Zuordnung (keine weiteren Bedeutungen)', () => {
    const raw = { ...(cannedRaw() as object), card: null, cardConflict: 'The card uses a rare meaning.' };
    const a = acceptSenses(raw, card, T0);
    expect(a.conflict).toBe('The card uses a rare meaning.');
    expect(matchCard(a, card)).toBeNull();
  });

  it('Testantwort: zwei Bedeutungen mit Sätzen (Wort enthalten, Übersetzung trägt die Bedeutung) und Wortpartnern; Karte = erste', () => {
    const a = acceptSenses(cannedRaw(), card, T0);
    expect(a.senses.map((s) => s.de)).toEqual(['Berufung', 'Anziehungskraft, Reiz']);
    expect(a.senses.every((s) => s.sents.length === 2 && s.col.length >= 1)).toBe(true);
    expect(a.senses.map((s) => s.sents[0]!.cue)).toEqual(['legal', 'freedom']);
    expect(a.card).toBe(0);
    expect(matchCard(a, card)).toBe(0);
  });

  it('nur eine Bedeutung (zzone) bzw. Mischung (zzmix) → keine weiteren Bedeutungen', () => {
    expect(acceptSenses(cannedRaw('zzone'), { ...card, head: 'zzone' }, T0).senses).toHaveLength(1);
    const mix = acceptSenses(cannedRaw('zzmix'), { ...card, head: 'zzmix' }, T0);
    expect(mix.senses).toHaveLength(1);
    expect(mix.rejected).toContain('mix');
  });

  it('streng je Eintrag: Satz ohne Wort, deutsche Definition, gleiche Bedeutung doppelt, mehr als drei', () => {
    const s = (de: string, en1: string, en2: string, def = 'a formal request to change a decision') => ({ pos: 'noun', de, def, sents: [{ en: en1, de: `Es geht um ${de} im Projekt heute.` }, { en: en2, de: `Wieder geht es um ${de} im Team.` }] });
    const a = acceptSenses(
      {
        card: 1,
        senses: [
          s('Berufung', 'Our lawyer prepared the appeal for the regional court this week.', 'The vendor lost the appeal because the contract was unclear.'),
          s('Berufung', 'Another appeal reached the court before the long holiday weekend.', 'The appeal took the legal team almost four months.'),
          s('Bitte', 'This sentence does not contain the word we need at all.', 'Nor does this one, which is also fairly long and plain.'),
          s('Anziehung', 'The appeal of remote work is less obvious for new hires.', 'Its appeal grew once the office moved downtown last spring.', 'eine Definition auf Deutsch, die nicht passt'),
        ],
      },
      card,
      T0,
    );
    expect(a.senses.map((x) => x.de)).toEqual(['Berufung']);
    expect(a.rejected).toEqual(expect.arrayContaining(['dup', 'sents', 'def']));
  });

  it('Zuordnung der Karte: Angabe von Claude gilt, außer die Kartenbedeutung widerspricht ihr', () => {
    const a = acceptSenses(cannedRaw(), card, T0);
    expect(matchCard({ ...a, card: 1 }, { de: 'Reiz', pos: 'noun' })).toBe(1);
    expect(matchCard({ ...a, card: 1 }, { de: 'Berufung', pos: 'noun' })).toBeNull();
    expect(matchCard({ ...a, card: null }, { de: 'Berufung', pos: 'noun' })).toBe(0);
    expect(matchCard({ ...a, card: null }, { de: 'Gesuch', pos: 'noun' })).toBeNull();
  });
});

function fakeAi(reply: (input: string) => string, o: { ready?: boolean; fail?: boolean } = {}): VocabAi & { calls: number } {
  const ai = {
    calls: 0,
    ready: () => o.ready ?? true,
    ask: () => Promise.reject(new Error('nicht benutzt')),
    bg: <V, O>(tpl: { build: (v: V) => string; schema: (v: V) => { parse: (x: unknown) => O } }, vars: V) => {
      ai.calls++;
      if (o.fail) return Promise.reject(new Error('budget'));
      return Promise.resolve(tpl.schema(vars).parse(JSON.parse(reply(tpl.build(vars)))));
    },
    fail: () => ({ kind: 'noai' as const, key: null }),
  };
  return ai as VocabAi & { calls: number };
}

describe('Anlegen beim Hinzufügen (fillSenses → mns an derselben Karte)', () => {
  const main: Doc = { id: 'appeal', word: 'appeal', de: 'Berufung', pos: '', def: '', ex: 'The court rejected the [appeal] last week.', src: 'translate', order: 900, state: 'new', reps: 0, added: '2026-11-30' };

  it('schreibt die zweite Bedeutung als mns an die Karte (kein neues Dokument), Rang, Wortart/Erklärung, sns; zweiter Lauf fragt nicht', async () => {
    const h = createMemoryDb({ seed: { 'vocab/appeal': main } });
    const writer = createWriter(h.db);
    const ai = fakeAi(wordSensesReply);
    const r = await fillSenses({ ai, writer, path: 'vocab/appeal', ctx: '', nowMs: T0 });
    expect(r).toEqual({ added: 1, why: 'added' });
    const d = h.dump();
    expect(Object.keys(d).filter((p) => p.startsWith('vocab/'))).toEqual(['vocab/appeal']);
    const doc = d['vocab/appeal']!;
    expect(doc).toMatchObject({ pos: 'noun', sns: { pv: 'word-senses@2', n: 2 }, mrk: [0, 1] });
    expect((doc.mns as Doc[]).map((m) => [m.de, m.by])).toEqual([['Anziehungskraft, Reiz', 'word-senses@2']]);
    expect(deAll(doc)).toBe('Berufung · Anziehungskraft, Reiz');
    const again = await fillSenses({ ai, writer, path: 'vocab/appeal', ctx: '', nowMs: T0 });
    expect(again.why).toBe('skip');
    expect(ai.calls).toBe(1);
  });

  it('ohne Claude, mit Fehler oder mit einer Bedeutung: keine mns', async () => {
    for (const [ai, why, word] of [
      [fakeAi(wordSensesReply, { ready: false }), 'noai', 'appeal'],
      [fakeAi(wordSensesReply, { fail: true }), 'noai', 'appeal'],
      [fakeAi(wordSensesReply), 'single', 'zzone'],
    ] as const) {
      const h = createMemoryDb({ seed: { [`vocab/${word}`]: { ...main, id: word, word, ex: `The court rejected the [${word}] last week.` } } });
      const r = await fillSenses({ ai, writer: createWriter(h.db), path: `vocab/${word}`, ctx: '', nowMs: T0 });
      expect(r.why).toBe(why);
      expect(h.dump()[`vocab/${word}`]!.mns).toBeUndefined();
    }
  });
});

describe('Blocker 1: im Satz zählt nur die gemeinte Bedeutung', () => {
  const dictS: CheckDict = { ...dict, senses: () => [{ pos: 'noun', de: 'Berufung, Reiz, Appell', def: '' }] };
  const base = { path: 'vocab/appeal', head: 'appeal', de: 'Reiz, Anziehungskraft', pos: 'noun' as const, teach: {}, answer: 'appeal', target: { answer: 'appeal', k: 'w' as const }, cue: null, firstLetters: false, moreSentences: false, col: [], otherSenses: ['Berufung'] };
  const sentence = { sent: { key: 'a', en: 'The main appeal of the dashboard is the clear layout.', de: null, src: 'ex' as const }, gap: { segs: [], answer: 'appeal', split: false } };

  it('„Berufung“ für appeal im Reiz-Satz: falsch, mit Hinweis auf die andere Bedeutung (auch wenn das Wörterbuch sie kennt)', () => {
    const m = { ...base, mode: 'meaning' as const, form: 'meaning' as const, sentence };
    const c = evaluate(m, 'Berufung', dictS);
    expect(c).toEqual({ outcome: 'wrong', note: 'sense', hit: 'Berufung' });
    const w = whyOf({ check: c, given: 'Berufung', answer: m.de, de: 'appeal', pos: 'noun', teach: {}, lang: 'de', meaning: true });
    expect(w.kind === 'rule' && w.key).toBe('vmWhyMeanSense');
    expect(w.kind === 'rule' && [w.vars.given, w.vars.word, w.vars.de]).toEqual(['Berufung', 'appeal', 'Reiz, Anziehungskraft']);
    expect(evaluate(m, 'Reiz', dictS).outcome).toBe('ok');
  });

  it('ohne Satz (Wort → Bedeutung): die andere Bedeutung ist fair „stimmt auch“', () => {
    const m = { ...base, mode: 'meaning' as const, form: 'meaning' as const, sentence: null };
    expect(evaluate(m, 'Berufung', dictS)).toMatchObject({ outcome: 'ok', note: 'dict' });
    expect(evaluate({ ...m, mode: 'tone_mean' as const }, 'Berufung', dictS)).toMatchObject({ outcome: 'ok', note: 'dict' });
  });
});


describe('Nach dem Prüfen: alles zur GEFRAGTEN Bedeutung (Emrah 10.12.2026, „stroke“)', () => {
  const REIZ_EN = 'The appeal of the new office is the rooftop terrace.';
  /** Hauptbedeutung mit eigenem, geprüftem Zusatzsatz; die Nebenbedeutung „Reiz“ mit zwei Sätzen. */
  const DOC: Doc = { ...APPEAL, wx: [{ en: 'Our lawyer filed an appeal with the federal court.', de: 'Unser Anwalt legte beim Bundesgericht Berufung ein.', pv: 'word-know@1' }], col: [{ p: 'file an appeal', de: 'Berufung einlegen' }] };
  const retrySide = (): Lex => ({ ...learnt(3, 9, { sn: sentenceKey(REIZ_EN), bDue: T0 - D }), step: { n: 11, at: T0 - 60_000, gap: 3 } });

  it('Lücke der Nebenbedeutung: „Gesucht“ nennt sie, Lehrer-Warum der Hauptbedeutung fehlt, Wortpartner und Definition sind ihre, die anderen stehen in otherSenses', () => {
    const c = cardOf({ task: task('gap', { cue: true }), doc: DOC, lex: retrySide(), teach: { why: 'Gericht: Berufung einlegen' }, nowMs: T0, sbGate: null })!;
    expect(c.meaning).toBe(1);
    expect(c.cue?.de).toBe('Reiz, Anziehungskraft');
    expect(c.de).toBe('Reiz, Anziehungskraft');
    expect(c.def).toBe('the quality that makes something attractive');
    expect(c.teach.why).toBeUndefined();
    expect(c.col).toEqual([{ p: 'broad appeal', de: 'breite Anziehungskraft' }]);
    expect(c.otherSenses).toEqual(['Berufung']);
    // Satz und „Satz auf Deutsch“ aus der Nebenbedeutung (nie der zuletzt gezeigte).
    expect([REIZ.exDe, REIZ.wx[0]!.de]).toContain(c.sentence?.sent.de);
  });

  it('senseDoc: Nebenbedeutung = ihre Sicht und nur ihre Sätze; Hauptbedeutung = nur sichere Sätze; ein Wort mit einer Bedeutung: alles', () => {
    const side = senseDoc(DOC, { meaning: 1 });
    expect(side.doc.de).toBe('Reiz, Anziehungskraft');
    expect(JSON.stringify(side.doc.wx)).not.toMatch(/lawyer|court/);
    expect(side.only?.has(exampleKey(REIZ_EN))).toBe(true);
    const main = senseDoc(DOC, { meaning: 0 });
    expect(main.doc).toBe(DOC);
    expect([...(main.only ?? [])]).toEqual([exampleKey('Our lawyer filed an appeal with the federal court.')]);
    expect(senseDoc(DOC, {}).only).toBeNull();
  });

  it('Lernrunde: Abfrage in der Nebenbedeutung → weitere Beispiele nur aus ihr (nie Berufungs-Sätze)', async () => {
    const h = createMemoryDb({ seed: { 'vocab/appeal': { ...DOC, lex: retrySide() } } });
    const store = { v: null as string | null, get: () => store.v, set: (x: string) => void (store.v = x), remove: () => void (store.v = null) };
    let now = T0;
    const run = new LearnRun({ deps: { writer: createWriter(h.db), device: 'phone' }, dict, lang: () => 'de', drafts: store, readDay: () => Promise.resolve(null), now: () => (now += 1000) });
    await run.start({ kind: 'pflicht', docs: [['vocab/appeal', { ...DOC, lex: retrySide() }]], profile: PROFILE, schema: SCHEMA });
    if (run.get().k === 'start') run.begin();
    const v = run.get();
    if (v.k !== 'card') throw new Error(`keine Abfrage: ${v.k}`);
    expect(v.card.meaning).toBe(1);
    const more = run.moreExamples(v.card, 5);
    expect(more.length).toBeGreaterThan(0);
    expect(more.every((x) => /appeal/.test(x.en) && !/lawyer|court|company/.test(x.en))).toBe(true);
  });
});
