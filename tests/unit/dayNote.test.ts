import { describe, expect, it } from 'vitest';
import { lessonHint } from '../../src/features/today/DayNote';

// O3b: der Einstieg „Nach der Stunde“ auf Heute. Die App kennt keinen Stundenplan; sie fragt nur am Wochentag einer Stunde der letzten drei Wochen.

const TODAY = '2026-09-22'; // Dienstag
const lesson = (day: string, o: Record<string, unknown> = {}) => ({ id: `tf-${day}`, t: Date.parse(`${day}T18:00:00+02:00`), corrections: [{ wrong: 'depend of', right: 'depend on', why: 'x' }], words: [], ...o });

describe('lessonHint', () => {
  it('ohne Stunden steht nichts da', () => {
    expect(lessonHint([], TODAY)).toBeNull();
    expect(lessonHint([{ items: 'kaputt' }, {}], TODAY)).toBeNull();
  });
  it('gleicher Wochentag wie eine Stunde der letzten 21 Tage: nachfragen', () => {
    expect(lessonHint([{ items: [lesson('2026-09-15')] }], TODAY)).toEqual({ kind: 'ask' });
    expect(lessonHint([{ items: [lesson('2026-09-01')] }], TODAY)).toEqual({ kind: 'ask' });
  });
  it('anderer Wochentag oder länger her: nichts', () => {
    expect(lessonHint([{ items: [lesson('2026-09-16')] }], TODAY)).toBeNull();
    expect(lessonHint([{ items: [lesson('2026-08-25')] }], TODAY)).toBeNull();
  });
  it('heute eingefügt: offene Aufgaben üben, danach Ruhe', () => {
    expect(lessonHint([{ items: [lesson(TODAY), lesson('2026-09-15')] }], TODAY)).toEqual({ kind: 'open' });
    expect(lessonHint([{ items: [lesson(TODAY, { done: { c0: 1 } })] }], TODAY)).toBeNull();
  });
  it('gestern eingefügt und noch offen: heute weiter anbieten, auch neben einer erledigten von heute', () => {
    expect(lessonHint([{ items: [lesson('2026-09-21')] }], TODAY)).toEqual({ kind: 'open' });
    expect(lessonHint([{ items: [lesson('2026-09-21'), lesson(TODAY, { done: { c0: 1 } })] }], TODAY)).toEqual({ kind: 'open' });
    expect(lessonHint([{ items: [lesson('2026-09-21', { done: { c0: 1 } })] }], TODAY)).toBeNull();
  });
});
