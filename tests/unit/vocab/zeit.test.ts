import { describe, expect, it } from 'vitest';
import { whyOf } from '../../../src/modules/vocab/domain/band';
import { cueOf, gapAt, posOf, targetOf, type Teach } from '../../../src/modules/vocab/domain/card';
import { checkAnswer, type CheckDict } from '../../../src/modules/vocab/domain/check';
import { tenseOf } from '../../../src/modules/vocab/domain/synForm';
import { translate as tr } from '../../../src/i18n';
import { learned, T0 } from './p2World';

// Emrah 29.12.2026 („komisch und nicht gut lösbar“): „___ forever to find a parking spot.“ mit „ich brauche (so lange für etwas)“ wollte *It took
// me*, *It takes me* passt dort genauso. Jetzt steht „Vergangenheit“ in der Frage, und dasselbe Wort in der anderen Zeit gilt als gewusst.

const dict: CheckDict = { isWord: () => true, misspell: new Map(), confusable: new Map(), toUS: (s) => s };

describe('Zeit der Lücke', () => {
  it.each([
    ['it takes me', 'It took me', '', 'past', ['It takes me']],
    ['it takes me', 'It takes me', '', 'now', ['It took me']],
    ['it goes without saying', 'It goes without saying', '', 'now', ['It went without saying']],
    ['leave', 'left', 'I think I ', 'past', ['leave']],
    ['provide', 'provided', 'The school ', 'past', ['provides']],
    ['be worried about', 'was worried about', 'I ', 'past', ['am worried about']],
    ['do someone a favor', 'did him a favor', 'I ', 'past', ['do him a favor']],
    ['sweep', 'sweeps', 'He ', 'now', ['swept']],
  ] as const)('%s → „%s“', (head, answer, before, want, other) => {
    expect(tenseOf(head, answer, before)).toEqual({ want, other });
  });
  it.each([
    ['leave', 'leave', 'Did you '],
    ['leave', 'left', 'She has already '],
    ['take for granted', 'taken for granted', 'I hate feeling '],
    ['leave', 'leave', 'We have to '],
    // Partizip statt Vergangenheit (Code-Prüfung 29.12.2026)
    ['allow', 'allowed', "Dogs aren't "],
    ['supervise', 'supervised', 'New apprentices are always '],
    ['incline', 'inclined', "I'm "],
    ['purchase', 'purchased', 'All items '],
    ['repair', 'repaired', 'We had to get the roof '],
    ['install', 'installed', 'We had a new dishwasher '],
    ['finish', 'finished', 'I need this '],
    ['leave', 'left', "She's already "],
  ] as const)('keine Wahl der Zeit: %s in „%s“', (head, answer, before) => {
    expect(tenseOf(head, answer, before)).toBeNull();
  });
});

describe('Antwort und Grund', () => {
  const pos = posOf('verb');
  const teach = {} as Teach;
  const at = (head: string, sent: string, p = pos) => {
    const [from, to] = [sent.indexOf('['), sent.indexOf(']') - 1];
    const gap = gapAt(sent.replace(/[[\]]/g, ''), [from, to])!;
    return targetOf(learned('leave', T0), gap.answer, p, teach, gap, head);
  };
  const why = (given: string, t: ReturnType<typeof at>): string => {
    const w = whyOf({ check: checkAnswer(given, t, dict), given, answer: t.answer, de: 'x', pos: 'verb', teach, lang: 'de', meaningOf: () => null } as unknown as Parameters<typeof whyOf>[0]);
    return w.kind === 'rule' ? tr('de', w.key as Parameters<typeof tr>[1], w.vars) : '';
  };
  it('andere Zeit: gewusst, mit Hinweis; die gesuchte Form bleibt richtig', () => {
    const t = at('it takes me', '[It took me] forever to find a parking spot.', null);
    expect(checkAnswer('it takes me', t, dict)).toMatchObject({ outcome: 'typo', note: 'tensePast' });
    expect(checkAnswer('it took me', t, dict).outcome).toBe('ok');
    expect(why('it takes me', t)).toBe('Das Wort stimmt. In diesem Satz steht die Vergangenheit: It took me.');
    expect(checkAnswer('it needs me', t, dict).outcome).not.toBe('typo');
  });
  it('„Vergangenheit“ steht in der Frage – nur wenn sie verlangt ist', () => {
    const lex = learned('leave', T0);
    expect(cueOf(lex, 'verlassen', teach, at('leave', 'I think I [left] my keys on your desk.'))).toMatchObject({ de: 'verlassen', past: true });
    expect(cueOf(lex, 'verlassen', teach, at('leave', 'Did you [leave] your jacket in the car?'))).not.toHaveProperty('past');
  });
  it('Nomen ohne Wortart: keine Zeit, kein Hilfsverb-Grund', () => {
    for (const [head, sent] of [['cost', 'The total [cost] is too high.'], ['forecast', 'Our latest [forecast] looks good.'], ['bid', 'We sent the client our [bid] yesterday.'], ['supplier', 'Please send it to the [supplier] today.'], ['meeting', 'Nobody came to the [meeting] today.']] as const) {
      const t = at(head, sent, null);
      expect(t.tense, sent).toBeUndefined();
      expect(t.helper, sent).toBeUndefined();
    }
  });
  it('„Did you left“ bleibt ein Formfehler, der Grund nennt das Hilfsverb', () => {
    const t = at('leave', 'Did you [leave] your jacket in the car?');
    expect(checkAnswer('left', t, dict)).toMatchObject({ outcome: 'infl' });
    expect(why('left', t)).toBe('Richtiges Wort, falsche Form: left → leave. Nach „did“ steht das Verb in der Grundform.');
  });
});
