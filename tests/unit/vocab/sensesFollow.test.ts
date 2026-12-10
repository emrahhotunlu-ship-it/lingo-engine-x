import { describe, expect, it } from 'vitest';
import { createWriter } from '../../../src/data/writer';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import { emptyLex } from '../../../src/modules/vocab/domain/planner';
import { lastMeaning, meaningFor, meaningsOf, mshPatch, shownMeanings, viewOf } from '../../../src/modules/vocab/domain/senses';
import { cardOf, senseTeachOf } from '../../../src/modules/vocab/domain/flow';
import { exDeKey, sentenceKey } from '../../../src/modules/vocab/domain/card';
import { lastAsked } from '../../../src/modules/vocab/data/store';
import { promptTarget, targetFor } from '../../../src/modules/vocab/domain/use';
import { targetLine, verdictRules } from '../../../src/modules/vocab/prompts/common';
import { LearnRun } from '../../../src/modules/vocab/ui/learnRun';
import type { CheckDict } from '../../../src/modules/vocab/domain/check';
import type { Task } from '../../../src/modules/vocab/domain/session';
import type { Lex } from '../../../src/modules/vocab/domain/types';

// Prüfung learning-scientist zu „Mehrere Bedeutungen: alle gleich lernen“ (10.12.2026): B1 Probe → Lesekarte aller Bedeutungen, S1 nie gezeigte
// Bedeutung → Lesekarte „Weitere Bedeutung“ vor der ersten Abfrage (`msh`), S2 zuletzt gefragte Bedeutung (`mlq`), S3 jeder Block mit geprüftem
// Satz, S4 Anwenden: andere gelernte Bedeutung zählt, keine ungeprüften Beispiele; K1 Muster in der Sicht. Nur erfundene Daten.

type Doc = Record<string, unknown>;
const T0 = Date.parse('2026-12-10T18:00:00Z');
const D = 86_400_000;
const dict: CheckDict = { isWord: () => false, misspell: new Map(), confusable: new Map(), toUS: (w) => w };
const PROFILE: Doc = { vcfg: { min: 15, ret: 0.9, mod: 1 } };
const SCHEMA: Doc = { vocabModule: { v: 1, t: 1, state: 'done' } };

const STRICH_EN = 'With one bold stroke the artist finished the sign.';
const STROKE: Doc = {
  id: 'stroke',
  word: 'stroke',
  de: 'Schlaganfall',
  pos: 'noun',
  def: 'a sudden loss of blood flow to the brain',
  ex: 'My grandfather recovered well after his [stroke] last year.',
  exDe: { [exDeKey('My grandfather recovered well after his stroke last year.')]: 'Mein Großvater erholte sich gut nach seinem Schlaganfall letztes Jahr.' },
  xEx: [{ en: 'He gave the ball a hard stroke and ran to first base.' }],
  state: 'learning',
  mns: [
    { pos: 'verb', de: 'streicheln', def: 'to move your hand gently over something', ex: 'She gently [stroked] the old dog on the porch.', exDe: 'Sie streichelte sanft den alten Hund auf der Veranda.', t: T0 - 20 * D, by: 'word-senses@1' },
    {
      pos: 'noun',
      de: 'Strich, Pinselstrich',
      def: 'a single movement of a pen or brush',
      pat: 'a stroke of the brush',
      ex: 'With one bold [stroke] the artist finished the sign.',
      exDe: 'Mit einem kühnen Strich beendete der Künstler das Schild.',
      wx: [{ en: 'Each stroke of the brush added more color to the wall.', de: 'Jeder Pinselstrich brachte mehr Farbe an die Wand.', pv: 'word-senses@1', t: T0 - 20 * D }],
      t: T0 - 20 * D,
      by: 'care:sense-stroke',
    },
  ],
  mrk: [0, 2, 1],
};

function learnt(lv: number, o: Partial<Lex> = {}): Lex {
  const tr = (due: number) => ({ due, s: 9, d: 4, st: 2, reps: 4, lapses: 0, last: T0 - 10 * D, sd: 5, ls: 0 });
  return { ...emptyLex('w', 'core', T0 - 30 * D), lv, intro: '2026-11-20', u: tr(T0 + 20 * D), b: tr(T0 + 20 * D), sn: [['a', '2026-11-30']], fq: { l: 'gap', c: 0, h: {}, nb: 0, ak: null, ew: [] }, ...o };
}
const task = (form: Task['form'], o: Partial<Task> = {}): Task => ({ path: 'vocab/stroke', form, step: 0, intro: false, planned: true, why: 'due', sent: 's', cue: true, ...o });
/** Offener Wiederholungsschritt von heute in Bedeutung `mi` (ohne Satz: nur `mlq` sagt, welche). */
const retry = (): Lex => learnt(3, { step: { n: 11, at: T0 - 60_000, gap: 3 }, sn: [] });

async function start(doc: Doc, kind: 'pflicht' | 'new5' = 'pflicht') {
  const h = createMemoryDb({ seed: { 'vocab/stroke': doc } });
  const store = { v: null as string | null, get: () => store.v, set: (x: string) => void (store.v = x), remove: () => void (store.v = null) };
  let now = T0;
  const run = new LearnRun({ deps: { writer: createWriter(h.db), device: 'phone' }, dict, lang: () => 'de', drafts: store, readDay: () => Promise.resolve(null), now: () => (now += 1000) });
  await run.start({ kind, docs: [['vocab/stroke', doc]], profile: PROFILE, schema: SCHEMA });
  if (run.get().k === 'start') run.begin();
  return { h, run };
}

describe('S2: zuletzt gefragte Bedeutung (mlq) vor dem Satz', () => {
  it('mlq gilt vorrangig, auch ohne Satz; ungültig → Satz; lastAsked schreibt nur bei Änderung', () => {
    const ms = meaningsOf(STROKE);
    expect(lastMeaning(learnt(3, { sn: [] }), ms, { mlq: 2 })).toBe(2);
    expect(lastMeaning(learnt(3, { sn: [] }), ms, { mlq: 7 })).toBeNull();
    expect(lastMeaning(learnt(3, { sn: [[sentenceKey(STRICH_EN), '2026-12-09']] }), ms, {})).toBe(2);
    // Fehler heute in „Strich“ bei einer Abfrage ohne Satz: dieselbe Bedeutung noch einmal.
    expect(meaningFor('vocab/stroke', retry(), { ...STROKE, mlq: 2, msh: [0, 1, 2] }, T0)?.i).toBe(2);
    expect(lastAsked({ mlq: 2 }, { t: T0, form: 'gap', outcome: 'ok', hint: 0, ms: 1, fk: 1, sentence: null, mi: 2 })).toBeNull();
    expect(lastAsked({}, { t: T0, form: 'gap', outcome: 'ok', hint: 0, ms: 1, fk: 1, sentence: null, mi: 1 })).toEqual({ mlq: 1 });
    expect(lastAsked({}, { t: T0, form: 'gap', outcome: 'ok', hint: 0, ms: 1, fk: 1, sentence: null })).toBeNull();
  });
});

describe('S3 / K1: Einführungs-Blöcke mit geprüftem Satz; Muster in der Sicht', () => {
  it('Hauptbedeutung mit dem Satz der Karte samt Übersetzung; ist der markierte Satz unbrauchbar, der nächste geprüfte aus wx', () => {
    const doc = { ...STROKE, mns: [(STROKE.mns as Doc[])[0], { ...(STROKE.mns as Doc[])[1], ex: 'The [line] looked bold on the old wooden sign.' }] };
    const c = cardOf({ task: task('intro', { intro: true }), doc, lex: { ...emptyLex('w', 'core', T0) }, teach: {}, nowMs: T0, sbGate: null })!;
    const [main, strich, streicheln] = c.meanings!;
    expect(main).toMatchObject({ i: 0, ex: 'My grandfather recovered well after his stroke last year.', exDe: 'Mein Großvater erholte sich gut nach seinem Schlaganfall letztes Jahr.' });
    expect(strich).toMatchObject({ i: 2, ex: 'Each stroke of the brush added more color to the wall.', exDe: 'Jeder Pinselstrich brachte mehr Farbe an die Wand.' });
    expect(streicheln!.ex.slice(streicheln!.mark![0], streicheln!.mark![1])).toBe('stroked');
  });

  it('K1: viewOf übernimmt das Muster der Bedeutung', () => {
    expect(viewOf(STROKE, meaningsOf(STROKE)[2]!).pat).toBe('a stroke of the brush');
  });
});

describe('S1: nie gezeigte Bedeutung → einmal Lesekarte „Weitere Bedeutung“ vor der ersten Abfrage', () => {
  it('shownMeanings/mshPatch: fehlt = nur 0; ungültige Einträge still weg; nur Neues wird geschrieben', () => {
    expect([...shownMeanings({})]).toEqual([0]);
    expect([...shownMeanings({ msh: [2, 'x', 9, 1.5] })].sort()).toEqual([0, 2]);
    expect(mshPatch(undefined, [0])).toBeNull();
    expect(mshPatch(undefined, [0, 2, 1])).toEqual([0, 1, 2]);
    expect(mshPatch([0, 1, 2], [2])).toBeNull();
  });

  it('senseTeachOf: Block der gefragten, noch nie gezeigten Bedeutung; schon gezeigt → keine Lesekarte', () => {
    const lex = learnt(3, { step: { n: 11, at: T0 - 60_000, gap: 3 } });
    const doc = { ...STROKE, mlq: 2 };
    const x = { task: task('gap'), doc, lex, teach: {}, nowMs: T0, sbGate: null };
    const q = cardOf(x)!;
    expect(q.meaning).toBe(2);
    const t = senseTeachOf(x, q)!;
    expect(t.newSense).toEqual([2]);
    expect(t.meanings!.map((m) => m.de)).toEqual(['Strich, Pinselstrich']);
    expect(senseTeachOf({ ...x, doc: { ...doc, msh: [2] } }, q)).toBeNull();
    // Hauptbedeutung: nie eine Lesekarte.
    const q0 = cardOf({ ...x, doc: { ...STROKE, mlq: 0 } })!;
    expect(q0.meaning).toBe(0);
    expect(senseTeachOf({ ...x, doc: { ...STROKE, mlq: 0 } }, q0)).toBeNull();
  });

  it('Lernrunde (Bestandswort ohne msh): erst die Lesekarte, Weiter merkt sie (msh) und zeigt die Abfrage; die Antwort zählt wie mit Hilfe', async () => {
    const { h, run } = await start({ ...STROKE, mlq: 2, lex: learnt(3, { step: { n: 11, at: T0 - 60_000, gap: 3 } }) });
    const v = run.get();
    if (v.k !== 'card' || !v.teach) throw new Error(`keine Lesekarte: ${JSON.stringify(v).slice(0, 300)}`);
    expect(v.teach.newSense).toEqual([2]);
    expect(v.card.meaning).toBe(2);
    run.teachSeen();
    await run.settled();
    expect(h.dump()['vocab/stroke']!.msh).toEqual([0, 2]);
    const q = run.get();
    if (q.k !== 'card' || q.teach) throw new Error('keine Abfrage');
    run.check(q.card.answer, { ms: 2000, fk: 1000 });
    const b = run.get();
    if (b.k !== 'band') throw new Error('kein Band');
    run.next();
    await run.settled();
    expect(h.dump()['vocab/stroke']!.mlq).toBe(2);
    // Gleich nach dem Lesen ist die Antwort kein freier Abruf: gebucht wie mit Hilfe (Verlauf: Hilfe = 1).
    const tuples = Object.entries(h.dump())
      .filter(([p]) => p.startsWith('vlog/'))
      .flatMap(([, d]) => Object.values(d.e as Doc)) as unknown[][];
    expect(tuples.find((x) => x[1] === 'vocab/stroke')?.[8]).toBe(1);
  });

  it('Einführung „Verstanden“ merkt alle Bedeutungen als gezeigt', async () => {
    const { h, run } = await start({ ...STROKE, lex: { ...emptyLex('w', 'core', T0) } }, 'new5');
    run.knowNo();
    const v = run.get();
    if (v.k !== 'card' || v.kind !== 'intro') throw new Error(`keine Einführung: ${v.k}`);
    expect(v.card.meanings).toHaveLength(3);
    run.introSeen({ ms: 4000, fk: 4000 });
    await run.settled();
    expect(h.dump()['vocab/stroke']!.msh).toEqual([0, 1, 2]);
  });
});

describe('B1: bestandene Probe → alle Bedeutungen einmal als Lesekarte', () => {
  it('„Ja, prüf mich“ richtig → Lesekarte (look) mit drei Blöcken, ohne Buchung; Weiter merkt sie als gezeigt', async () => {
    const { h, run } = await start({ ...STROKE, lex: { ...emptyLex('w', 'core', T0) } }, 'new5');
    run.probe();
    const p = run.get();
    if (p.k !== 'card' || p.kind !== 'probe') throw new Error(`keine Probe: ${p.k}`);
    run.check('Schlaganfall', { ms: 3000, fk: 1500 });
    const b = run.get();
    if (b.k !== 'band' || b.check.outcome !== 'ok') throw new Error('Probe nicht bestanden');
    run.next();
    const v = run.get();
    if (v.k !== 'card' || !v.look) throw new Error(`keine Lesekarte: ${JSON.stringify(v).slice(0, 300)}`);
    expect(v.again).toBe(true);
    expect(v.card.meanings!.map((m) => m.de)).toEqual(['Schlaganfall', 'Strich, Pinselstrich', 'streicheln']);
    run.againSeen();
    await run.settled();
    expect(h.dump()['vocab/stroke']!.msh).toEqual([0, 1, 2]);
    expect(run.get().k).not.toBe('card');
  });
});

describe('S4: Anwenden / eigener Satz bei mehreren Bedeutungen', () => {
  const lookup = (doc: Doc) => targetFor({ path: 'vocab/stroke', doc, lex: learnt(5), teach: {}, nowMs: T0, sbGate: null, i: 0 })!;

  it('andere schon gezeigte Bedeutungen gehen als „auch richtig“ mit; ungeprüfte Sätze (xEx) nie als Beispiel', () => {
    const t = lookup({ ...STROKE, msh: [0, 2] });
    expect(t.also).toEqual(['Strich, Pinselstrich']);
    expect(t.example).toBe('My grandfather recovered well after his stroke last year.');
    expect(t.shows.map((s) => s.text).join(' ')).not.toContain('first base');
    expect(lookup(STROKE).also).toBeUndefined();
    const line = targetLine(promptTarget(t));
    expect(line).toContain('meaning: Schlaganfall; other learned meanings: Strich, Pinselstrich');
    // Ein Wort mit einer Bedeutung: Beispiele wie bisher (auch aus xEx).
    const one = targetFor({ path: 'vocab/stroke', doc: { word: 'stroke', de: 'Schlaganfall', ex: '', xEx: [{ en: 'He gave the ball a hard stroke and ran to first base.' }] }, lex: learnt(5), teach: {}, nowMs: T0, sbGate: null, i: 0 })!;
    expect(one.also).toBeUndefined();
  });

  it('Urteilsregel: eine andere gelernte Bedeutung richtig benutzt ist „ok“ (nicht „thin“)', () => {
    const rules = verdictRules('sentence').join('\n');
    expect(rules).toContain('A correct use of one of the other learned meanings is "ok"; say in "why" which meaning was used.');
    expect(rules).toContain('and not one of the other learned meanings');
  });
});
