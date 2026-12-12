import { describe, expect, it } from 'vitest';
import { emptyLex } from '../../../src/modules/vocab/domain/planner';
import { cardOf } from '../../../src/modules/vocab/domain/flow';
import { meaningsOf, viewOf } from '../../../src/modules/vocab/domain/senses';
import type { Task } from '../../../src/modules/vocab/domain/session';
import type { Lex } from '../../../src/modules/vocab/domain/types';

// Stimmigkeits-Test, Teil Wörter (Polierrunde 2 Q2 Punkt 3; Bestandsliste in tests/unit/stimmigkeit.test.ts). Nur erfundene Daten.

type Doc = Record<string, unknown>;

describe('Wort-Karte mit mehreren Bedeutungen (Dauer-Test stroke, 10.12.2026): gefragt = markiert = erklärt', () => {
  const T0 = Date.parse('2026-12-10T18:00:00Z');
  const D = 86_400_000;
  const STROKE: Doc = {
    id: 'stroke',
    word: 'stroke',
    de: 'Schlaganfall',
    pos: 'noun',
    def: 'a sudden loss of blood flow to the brain',
    ex: 'My grandfather recovered well after his [stroke] last year.',
    state: 'learning',
    mns: [
      { pos: 'noun', de: 'Glücksfall', def: 'a sudden piece of good luck', ex: 'Winning that contract was a real [stroke] of luck for us.', exDe: 'Der Auftrag war ein echter Glücksfall für uns.', t: T0 - 20 * D, by: 'care:useful-2026-12-10' },
      { pos: 'noun', de: 'in groben Zügen', def: 'described only in general terms', pat: 'in broad strokes', ex: 'She explained the plan in broad [strokes] first.', exDe: 'Sie erklärte den Plan zuerst in groben Zügen.', t: T0 - 20 * D, by: 'care:useful-2026-12-10' },
    ],
    mrk: [0, 1, 2],
    msh: [0, 1, 2],
  };
  const tr = (due: number) => ({ due, s: 9, d: 4, st: 2, reps: 4, lapses: 0, last: T0 - 10 * D, sd: 5, ls: 0 });
  // Offener Wiederholungsschritt von heute: die zuletzt gefragte Bedeutung (`mlq`) wird noch einmal gefragt.
  const lex: Lex = { ...emptyLex('w', 'core', T0 - 30 * D), lv: 3, intro: '2026-11-20', u: tr(T0 + 20 * D), b: tr(T0 + 20 * D), sn: [], step: { n: 11, at: T0 - 60_000, gap: 3 }, fq: { l: 'gap', c: 0, h: {}, nb: 0, ak: null, ew: [] } };
  const task: Task = { path: 'vocab/stroke', form: 'gap', step: 0, intro: false, planned: true, why: 'due', sent: 's', cue: true };

  it('je gefragter Bedeutung: deutsche Bedeutung, Satz mit Lücke und Wortkarte der Rückmeldung gehören zu ihr', () => {
    const ms = meaningsOf(STROKE);
    expect(ms.map((m) => m.i)).toEqual([0, 1, 2]);
    for (const m of ms) {
      const doc = { ...STROKE, mlq: m.i };
      const c = cardOf({ task, doc, lex, teach: {}, nowMs: T0, sbGate: null });
      expect(c, `Bedeutung ${m.i}`).not.toBeNull();
      expect(c!.meaning ?? 0, `Bedeutung ${m.i}`).toBe(m.i);
      expect(c!.de, `Bedeutung ${m.i}`).toBe(m.de);
      // Die Lücke steht in einem Satz dieser Bedeutung, und die gesuchte Antwort steht in diesem Satz.
      const s = c!.sentence;
      expect(s, `Bedeutung ${m.i}`).not.toBeNull();
      expect(s!.sent.en.toLowerCase(), `Bedeutung ${m.i}`).toContain(s!.gap.answer.toLowerCase());
      expect(s!.sent.en.replace(/\s+/g, ' '), `Bedeutung ${m.i}`).toBe(m.ex.replace(/\[([^\]]*)\]/g, '$1').replace(/\s+/g, ' ').trim());
      // Wortkarte der Rückmeldung („Mehr zum Wort“): dieselbe Bedeutung.
      expect(viewOf(doc, m).de, `Bedeutung ${m.i}`).toBe(m.de);
    }
  });
});
