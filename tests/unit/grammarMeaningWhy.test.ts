import { describe, expect, it } from 'vitest';
import { meaningRefs } from '../../src/domain/grammar/meaningWhy';

// Polierrunde 2 Q2 Punkt 4 (N3): Begründungen eines Bedeutungspaars nennen die Sätze wie auf dem Bildschirm (A/B), nie „Satz a“/„In b“.
describe('Bedeutungspaar: Verweise wie auf dem Bildschirm', () => {
  it('„Richtig: Satz a.“, „In b …“, „Nicht gleich: a …, b …“', () => {
    expect(meaningRefs('Richtig: Satz a. a designer ist irgendein Designer.')).toBe('Richtig: Satz A. a designer ist irgendein Designer.');
    expect(meaningRefs('Right: sentence b. the client = one client.')).toBe('Right: sentence B. the client = one client.');
    expect(meaningRefs('In b meint the designer eine bestimmte Person.')).toBe('In B meint the designer eine bestimmte Person.');
    expect(meaningRefs('Nicht gleich: a nennt einen offenen Posten, b eine bekannte Person.')).toBe('Nicht gleich: A nennt einen offenen Posten, B eine bekannte Person.');
    expect(meaningRefs('Not the same: only a has the distance of would.')).toBe('Not the same: only A has the distance of would.');
    expect(meaningRefs('Fast: a stimmt, aber b sagt dasselbe.')).toBe('Fast: A stimmt, aber B sagt dasselbe.');
  });
  it('der englische Artikel „a“ bleibt', () => {
    expect(meaningRefs('Must be draws a conclusion, might be only a possibility.')).toBe('Must be draws a conclusion, might be only a possibility.');
    expect(meaningRefs('We met in a meeting, in a hurry.')).toBe('We met in a meeting, in a hurry.');
  });
});
