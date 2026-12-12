import { describe, expect, it } from 'vitest';
import { addError, dueErrors, type ErrorEntry, isHeldError, liveErrorsOf } from '../../src/domain/grammar/errors';
import { realSentenceError } from '../../src/domain/repair/realError';
import { grammarSources } from '../../src/domain/assessment/sources';

// Polierrunde 2 Q3 „Faire Grammatik“ (docs/umbau/politur-2/plan.md, Emrah F3 = A 12.12.2026): Ein alter Fehlersatz, den die Lehrkraft nicht als
// echten, eindeutigen Fehler bestätigt, ruht (`held`), wird nie gelöscht und zählt/kommt nicht mehr. Neue Fehlersätze nur bei echtem Fehler.
// Sätze erfunden.

const T0 = Date.parse('2026-11-01T10:00:00Z');
const NOW = Date.parse('2026-12-12T10:00:00Z');
const HELD = { r: 'teacher:anders', d: '„It will rain soon“ ist auch richtig.', t: NOW };

const entry = (q: string, t: number, o: Partial<ErrorEntry> = {}): ErrorEntry => ({ q, given: 'will rain', ans: 'is going to rain', t, src: 'lesson', box: 0, due: T0, ...o });

describe('ruhende Grammatik-Fehler (`held`)', () => {
  it('zählt nicht und kommt nicht, bleibt aber gespeichert', () => {
    const doc = { errors: [entry('Look at those clouds! It ___ soon.', T0, { held: HELD }), entry('By June, we ___ (finish) the rollout.', T0 + 1, { ans: 'will have finished', given: 'will finish' })] };
    expect(isHeldError(doc.errors[0]!)).toBe(true);
    expect(liveErrorsOf(doc, 'future-forms').map((e) => e.t)).toEqual([T0 + 1]);
    expect(dueErrors(new Map([['future-perf-cont', doc]]), NOW).map((d) => d.e.t)).toEqual([T0 + 1]);
    expect(doc.errors).toHaveLength(2);
  });

  it('ruhende Fehler sind auch für die Einschätzung kein Beleg (data-guard 12.12.2026)', () => {
    const doc = { errors: [entry('Look at those clouds! It ___ soon.', T0, { held: HELD }), entry('By June, we ___ (finish) the rollout.', T0 + 1)] };
    expect(grammarSources(new Map([['future-forms', doc]]))[0]!.errors.map((e) => e.q)).toEqual(['By June, we ___ (finish) the rollout.']);
  });

  it('ein neuer echter Fehler wird trotz ruhendem Eintrag desselben Musters bzw. derselben Frage angelegt', () => {
    const list = [entry('Look at those clouds! It ___ soon.', T0, { held: HELD, pat: 'ff.evidence' })];
    const same = addError(list, { q: 'Look at those clouds! It ___ soon.', given: 'rains', ans: 'is going to rain', t: NOW, src: 'lesson', pat: 'ff.evidence' });
    expect(same).toHaveLength(2);
    expect(same[0]).toEqual(list[0]);
    expect(same[1]).toMatchObject({ given: 'rains', pat: 'ff.evidence' });
  });

  it('ruhende Einträge belegen keinen der 10 Plätze', () => {
    const held = Array.from({ length: 4 }, (_, i) => entry(`Held ${i} ___ .`, T0 + i, { held: HELD }));
    const open = Array.from({ length: 9 }, (_, i) => entry(`Open ${i} ___ .`, T0 + 10 + i));
    const next = addError([...held, ...open], { q: 'New ___ .', given: 'x', ans: 'y', t: NOW, src: 'lesson' });
    expect(next).toHaveLength(14);
    expect(next.filter(isHeldError)).toHaveLength(4);
  });
});

describe('neue Fehlersätze nur mit Urteil „echter Fehler“', () => {
  it('falsch mit falsch benutztem Wort oder fast richtig mit klarer Fehlerart → Fehlersatz; sonst Hinweis', () => {
    expect(realSentenceError({ verdict: 'wrong', errType: null, usesTarget: true })).toBe(true);
    expect(realSentenceError({ verdict: 'wrong', errType: null, targets: [{ used: true, correct: false }] })).toBe(true);
    // Zielwort nicht benutzt: kein Grammatikfehler (learning-scientist 12.12.2026).
    expect(realSentenceError({ verdict: 'wrong', errType: null, usesTarget: false })).toBe(false);
    expect(realSentenceError({ verdict: 'wrong', errType: null, targets: [{ used: false, correct: false }, { used: true, correct: true }] })).toBe(false);
    expect(realSentenceError({ verdict: 'minor', errType: 'tense' })).toBe(true);
    expect(realSentenceError({ verdict: 'minor', errType: 'prep' })).toBe(true);
    for (const errType of ['register', 'word_choice', 'other', null]) expect(realSentenceError({ verdict: 'minor', errType })).toBe(false);
    expect(realSentenceError({ verdict: 'correct', errType: null })).toBe(false);
  });
});
