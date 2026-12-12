import { describe, expect, it } from 'vitest';
import { emptyLex } from '../../../src/modules/vocab/domain/planner';
import { cardOf } from '../../../src/modules/vocab/domain/flow';
import { meaningsOf, viewOf } from '../../../src/modules/vocab/domain/senses';
import { exDeKey } from '../../../src/modules/vocab/domain/sentKey';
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

// Polierrunde 2 Punkt 7 (learning-scientist): alle Wort-Kartenarten, nicht nur die Lücke. Je gefragter Bedeutung gilt für jede Abfrageform, die eine Karte
// baut: die deutsche Bedeutung ist ihre (ohne Satz dürfen alle genannt sein), ein Satz stammt aus IHREN Sätzen, und seine Übersetzung gehört zu genau
// diesem Satz. Dauer-Test „treat“: Satz und Übersetzung derselben Bedeutung – auch wenn das Dokument Sätze einer anderen Bedeutung trägt.
describe('Alle Wort-Kartenarten: Bedeutung, Satz und Übersetzung aus derselben Bedeutung (Dauer-Test treat)', () => {
  const T0 = Date.parse('2026-12-12T18:00:00Z');
  const D = 86_400_000;
  const MAIN_EN = 'We [treat] every customer complaint as a priority.';
  const MAIN_DE = 'Wir behandeln jede Kundenbeschwerde vorrangig.';
  const plain = (s: string): string => s.replace(/\[([^\]]*)\]/g, '$1').replace(/\s+/g, ' ').trim();
  const TREAT: Doc = {
    id: 'treat',
    word: 'treat',
    de: 'behandeln',
    pos: 'verb',
    def: 'to deal with someone or something in a particular way',
    ex: MAIN_EN,
    exDe: { [exDeKey(plain(MAIN_EN))]: MAIN_DE },
    // Ungeprüfter Claude-Satz in der ANDEREN Bedeutung (einladen): darf bei „behandeln“ nie kommen.
    xEx: [{ en: 'Let me treat you to lunch after the review.', de: 'Lass mich dich nach dem Review zum Mittagessen einladen.' }],
    state: 'learning',
    mns: [
      { pos: 'verb', de: 'einladen, spendieren', def: 'to pay for something nice for someone', pat: 'treat sb to sth', ex: 'Our manager [treated] the whole team to dinner.', exDe: 'Unsere Chefin hat das ganze Team zum Abendessen eingeladen.', t: T0 - 20 * D, by: 'care:useful-2026-12-10' },
    ],
    mrk: [0, 1],
    msh: [0, 1],
  };
  const FORMS: Task['form'][] = ['gap', 'gap_hint', 'nosent', 'de_sent', 'cloze_part', 'complete', 'prep', 'particle', 'partner', 'situation', 'listen', 'dictation', 'meaning', 'tone_mean', 'flip', 'choice', 'transfer'];
  const tr = (due: number) => ({ due, s: 9, d: 4, st: 2, reps: 4, lapses: 0, last: T0 - 10 * D, sd: 5, ls: 0 });
  const lex: Lex = { ...emptyLex('w', 'core', T0 - 30 * D), lv: 4, intro: '2026-11-20', u: tr(T0 + 20 * D), b: tr(T0 + 20 * D), sn: [], step: { n: 11, at: T0 - 60_000, gap: 3 }, fq: { l: 'gap', c: 0, h: {}, nb: 0, ak: null, ew: [] } };
  const transOf = (m: { i: number; exDe: string }): string => (m.i === 0 ? MAIN_DE : m.exDe);

  it('je Bedeutung und Form: Bedeutung, Satz und Übersetzung passen zusammen', () => {
    const ms = meaningsOf(TREAT);
    expect(ms.map((m) => m.de)).toEqual(['behandeln', 'einladen, spendieren']);
    let built = 0;
    const withDe = new Set<number>();
    const forms = new Set<string>();
    for (const m of ms)
      for (const form of FORMS) {
        const doc = { ...TREAT, mlq: m.i };
        const task: Task = { path: 'vocab/treat', form, step: 0, intro: false, planned: true, why: 'due', sent: 's', cue: true };
        const c = cardOf({ task, doc, lex, teach: {}, nowMs: T0, sbGate: null });
        if (!c) continue;
        built++;
        forms.add(form);
        const at = `${form} · Bedeutung ${m.i}`;
        expect(c.meaning ?? 0, at).toBe(m.i);
        // Ohne Satz zählt jede Bedeutung (alle genannt); mit Satz genau die gefragte.
        if (c.sentence) expect(c.de, at).toBe(m.de);
        else expect(c.de.split('; '), at).toContain(m.de);
        if (!c.sentence) continue;
        expect(plain(c.sentence.sent.en), at).toBe(plain(m.ex));
        if (c.sentence.sent.de !== null) {
          expect(c.sentence.sent.de, at).toBe(transOf(m));
          withDe.add(m.i);
        }
        // Wortkarte der Rückmeldung: dieselbe Bedeutung.
        expect(viewOf(doc, m).de, at).toBe(m.de);
      }
    expect(built).toBeGreaterThanOrEqual(10);
    // Jede Form, die heute eine Karte baut, ist geprüft; fällt eine still weg (oder kommt eine dazu), meldet sich der Test.
    expect([...forms].sort()).toEqual(['choice', 'cloze_part', 'complete', 'de_sent', 'dictation', 'flip', 'gap', 'gap_hint', 'listen', 'meaning', 'nosent', 'particle', 'partner', 'prep', 'tone_mean']);
    // Beide Bedeutungen kommen mit Übersetzung vor (sonst prüfte der Dauer-Test nichts).
    expect([...withDe].sort()).toEqual([0, 1]);
  });

  it('Einführung: jede Bedeutung mit ihrem eigenen Satz und ihrer eigenen Übersetzung', () => {
    const task: Task = { path: 'vocab/treat', form: 'intro', step: 0, intro: true, planned: true, why: 'new', sent: 's', cue: true };
    const c = cardOf({ task, doc: TREAT, lex: { ...lex, lv: 0, intro: null }, teach: {}, nowMs: T0, sbGate: null });
    expect(c?.meanings?.map((b) => [b.de, plain(b.ex), b.exDe])).toEqual([
      ['behandeln', plain(MAIN_EN), MAIN_DE],
      ['einladen, spendieren', plain(String((TREAT.mns as Doc[])[0]!.ex)), String((TREAT.mns as Doc[])[0]!.exDe)],
    ]);
  });
});
