import { describe, expect, it } from 'vitest';
import { wordTypo } from '../../src/domain/grammar/check';
import { judge } from '../../src/domain/tutor/judge';
import { normalizeTask } from '../../src/domain/grammar/tasks';

// Offensive O4, Punkt 8: Tippfehler sind kein Grammatikfehler – auch nicht in den kurzen Hilfswörtern der Zeitformen.
const verdict = (answer: string, given: string): string => {
  const task = normalizeTask({ topic: 'past-perfect', type: 'gap', prompt: 'We ___ the report before noon.', answer, accepted: [] }, 'seed')!;
  return judge(task, given, { fitAlt: {}, aiState: { available: false, confirmed: false, budgetLeft: 0 }, model: null }).v;
};

describe('Tippfehler in Hilfswörtern', () => {
  it.each([
    ['had finished', 'hda finished'],
    ['had been working', 'had ben working'],
    ['would have called', 'woud have called'],
    ['would have called', 'would hve called'],
    ['had received', 'had recieved'],
  ])('%s ← %s: fast richtig, zählt nicht als Fehler', (a, g) => expect(verdict(a, g)).toBe('near'));

  it.each([
    ['had written', 'has written'],
    ['had written', 'had wrote'],
    ['had been working', 'have been working'],
    ['had finished', 'had finish'],
  ])('%s ← %s: echte falsche Form bleibt falsch', (a, g) => expect(verdict(a, g)).toBe('wrong'));

  it('ein anderes echtes Wort ist kein Vertipper (was statt has, Prüfbefund learning-scientist)', () => {
    expect(wordTypo('was', 'has')).toBe(false);
    expect(verdict('has been signed', 'was been signed')).not.toBe('near');
  });

  it('deutsches „hat“ gilt nicht als Vertipper', () => {
    expect(wordTypo('hat', 'had')).toBe(false);
    expect(verdict('had written', 'hat written')).not.toBe('near');
  });
});
