import { describe, expect, it } from 'vitest';
import { lastAssessDay, nextAssessDay } from '../../../src/domain/assessment/due';
import type { AssessRead, Level } from '../../../src/domain/assessment/types';
import { latestMoment, roundMoment } from '../../../src/domain/progress/stand/moment';
import { levelStatement, pathBlocks } from '../../../src/domain/progress/stand/path';
import { reviewLines, REVIEW_MAX, toughest } from '../../../src/domain/progress/stand/review';
import { bestSentence, looksOff, ownSentences, sentenceOfDay, writingStats } from '../../../src/domain/progress/stand/sentences';
import { isLearnDay, learnWeek, reviewDay, weekTarget, weekTargetPatch } from '../../../src/domain/progress/stand/learnWeek';
import type { WordEvent, WordUnit } from '../../../src/domain/progress/stand/words';

const at = (day: string, h = 12): number => Date.parse(`${day}T${String(h).padStart(2, '0')}:00:00+01:00`);
const unit = (head: string, lv: number, o: Partial<WordUnit> = {}): WordUnit => ({ path: `vocab/${head}`, head, de: head, phrase: false, lv, tier: lv >= 5 ? 'safe' : lv === 4 ? 'almost' : 'learning', intro: '2026-11-01', last: null, due: null, ...o });
const ev = (day: string, head: string, note: number, lv: number, o: Partial<WordEvent> = {}): WordEvent => ({ t: at(day), path: `vocab/${head}`, note, hint: 0, lv, form: 'gap', ...o });

describe('Wochenziel in Lerntagen', () => {
  const p = { pflicht: { '2026-12-14': 1 }, minutes: { '2026-12-14': 3, '2026-12-15': 10, '2026-12-16': 9 } };
  it('Lerntag = Tagesweg fertig oder mindestens 10 Minuten', () => {
    expect([14, 15, 16, 17].map((d) => isLearnDay(p, `2026-12-${d}`))).toEqual([true, true, false, false]);
  });
  it('Standard 5, einstellbar 3 bis 7, Ungültiges fällt zurück; geschrieben wird nur eine Änderung', () => {
    expect([weekTarget({}), weekTarget({ wz: 3 }), weekTarget({ wz: 9 }), weekTarget({ wz: '4' })]).toEqual([5, 3, 5, 5]);
    expect(weekTargetPatch({}, 5)).toBeNull();
    expect(weekTargetPatch({}, 4)).toEqual({ wz: 4 });
    expect(weekTargetPatch({}, 12)).toBeNull();
  });
  it('vergangene Tage sind „frei“, Pause verkleinert das Ziel', () => {
    const w = learnWeek(p, '2026-12-16', '2026-12-16');
    expect(w.days.map((d) => d.state)).toEqual(['learned', 'learned', 'today', 'ahead', 'ahead', 'ahead', 'ahead']);
    expect(w).toMatchObject({ done: 2, goal: 5, reached: false, possible: true });
    const v = learnWeek({ ...p, vac: [{ from: '2026-12-17', to: '2026-12-20', t: 1 }] }, '2026-12-16', '2026-12-16');
    expect(v).toMatchObject({ goal: 3, possible: true });
    expect(learnWeek(p, '2026-12-14', '2026-12-20')).toMatchObject({ possible: false });
  });
  it('Rückblick: sonntags die laufende Woche, sonst die letzte', () => {
    expect(reviewDay('2026-12-20')).toBe('2026-12-20');
    expect(reviewDay('2026-12-21')).toBe('2026-12-20');
    expect(reviewDay('2026-12-23')).toBe('2026-12-20');
  });
});

describe('eigene Sätze', () => {
  const b = (id: string, d: string, ok: boolean, text: string, fb: Record<string, unknown> = {}) => ({ id, k: 'bridge', d, ok, text, fb: { w: 'ok', p: 'ok', wd: 'x', pat: 'cn.first', ...fb } });
  const docs = [
    {
      items: [
        b('a', '2026-12-15', true, 'We will have replaced the old system by December.'),
        b('b', '2026-12-16', false, 'She signed it after a important meeting with us.', { fixed: 'She signed it after an important meeting with us.' }),
        b('c', '2026-12-16', true, 'We would not have rised the prices last year.'),
        b('d', '2026-12-17', false, 'He go home early every day this week.', { p: 'wrong', fixed: 'He goes home early every day this week.' }),
        { id: 'e', k: 'wf', d: '2026-12-17', ok: true, text: 'recently' },
      ],
    },
  ];
  const list = ownSentences(docs);
  it('fehlerfrei nur ohne Beanstandung, sonst die verbesserte Fassung und so gekennzeichnet', () => {
    expect(list.map((s) => [s.id, s.quality])).toEqual([['b', 'polished'], ['a', 'clean']]);
    expect(list[0]!.text).toContain('an important');
    expect(bestSentence(list)?.id).toBe('a');
  });
  it('ein Satz nach angesehenem Hilfe-Beispiel ist kein eigener Beleg', () => {
    const h = [{ items: [b('h', '2026-12-15', true, 'We will have replaced the old system by December.', { h: 1 })] }];
    expect(ownSentences(h)).toEqual([]);
    expect(writingStats(h, '2026-12-01', '2026-12-31')).toEqual({ n: 0, clean: 0, texts: 0 });
  });
  it('Gegenprobe erkennt falsche regelmäßige Formen, lässt richtige Sätze durch', () => {
    for (const s of ['He has rised it.', 'i am here', 'a important unit', 'the the plan']) expect(looksOff(s), s).toBe(true);
    for (const s of ['We needed a European partner.', 'She learned that the team agreed.', 'They had had enough by then?'.replace('had had', 'had')]) expect(looksOff(s), s).toBe(false);
  });
  it('Satz des Tages wechselt täglich und nimmt nie den Satz von heute', () => {
    const a = sentenceOfDay(list, '2026-12-20');
    const c = sentenceOfDay(list, '2026-12-21');
    expect(a && c && a.id !== c.id).toBe(true);
    expect(sentenceOfDay(list, '2026-12-15')).toBeNull();
  });
  it('Schreibzahl zählt Claudes Urteil im Zeitraum', () => {
    expect(writingStats(docs, '2026-12-16', '2026-12-31')).toEqual({ n: 3, clean: 1, texts: 0 });
  });
});

describe('Moment am Rundenende', () => {
  const units = [unit('objection', 5), unit('annoy', 3), unit('extent', 4), unit('peer', 4)];
  const day = '2026-12-23';
  it('neu sicher mit echter Zahl der Abfragen; ohne vollen Verlauf mit Datum', () => {
    const events = [ev('2026-11-02', 'objection', 1, 2), ev('2026-11-10', 'objection', 3, 3), ev('2026-11-20', 'objection', 3, 4), ev('2026-12-01', 'objection', 3, 4), ev(day, 'objection', 3, 5)];
    expect(roundMoment({ events, units, day, coversFrom: '2026-10-01' })).toMatchObject({ kind: 'safe', word: 'objection', tries: 5 });
    expect(roundMoment({ events, units, day, coversFrom: '2026-11-20' })).toMatchObject({ kind: 'safe', tries: null, since: '2026-11-01' });
  });
  it('falsch und in derselben Runde richtig trägt keine Aussage zum Wort', () => {
    const events = [ev('2026-12-01', 'annoy', 1, 2), ev('2026-12-05', 'annoy', 1, 2), ev(day, 'annoy', 1, 2), { ...ev(day, 'annoy', 3, 3), t: at(day, 13) }];
    expect(roundMoment({ events, units, day })).toMatchObject({ kind: 'plain', n: 1, right: 0 });
  });
  it('mit Hilfe gewusst zählt nicht als „ohne Hilfe“', () => {
    const base = ev('2026-11-02', 'extent', 3, 4);
    expect(roundMoment({ events: [base, ev(day, 'extent', 3, 4, { hint: 1 })], units, day })?.kind).toBe('plain');
    expect(roundMoment({ events: [base, ev(day, 'extent', 3, 4)], units, day })).toMatchObject({ kind: 'gap', days: 51 });
  });
  it('nie dieselbe Aussage zweimal hintereinander', () => {
    const events = [ev('2026-11-02', 'extent', 3, 4), ev(day, 'extent', 3, 4)];
    const a = roundMoment({ events, units, day })!;
    expect(roundMoment({ events, units, day, lastId: a.id })?.id).not.toBe(a.id);
  });
  it('„Zuletzt geschafft“ nennt immer ein Wort und ist höchstens 6 Tage alt', () => {
    const events = [ev('2026-12-01', 'peer', 3, 3), ev('2026-12-10', 'peer', 3, 4)];
    expect(latestMoment({ events, units, today: '2026-12-12' })).toMatchObject({ day: '2026-12-10', m: { kind: 'almost' } });
    expect(latestMoment({ events, units, today: day })).toBeNull();
  });
});

describe('Niveau-Aussage und fester Rhythmus', () => {
  const assess = (hist: Array<[string, Level]>): AssessRead => {
    const [d, cefr] = hist.at(-1)!;
    return { d, t: 1, lang: 'de', answers: 0, writings: 0, tier: null, runDay: null, hist: hist.map(([x, l]) => ({ d: x, cefr: l, trend: null, dims: {} })), data: { level: null, cefr, levelWhy: null, trend: null, trendWhy: null, today: null, c1gap: ['a', 'b', 'c'], strengths: [], blockers: [], focus: null, dims: [{ id: 'grammar', level: cefr, confidence: 'good', why: null }, { id: 'vocabulary', level: cefr, confidence: 'fair', why: null }] } };
  };
  it('Termine sind der 1. und der 15.', () => {
    expect([lastAssessDay('2026-12-14'), lastAssessDay('2026-12-15'), lastAssessDay('2026-12-31')]).toEqual(['2026-12-01', '2026-12-15', '2026-12-15']);
    expect(nextAssessDay('2026-12-10', { d: '2026-12-02' })).toBe('2026-12-15');
    expect(nextAssessDay('2026-12-23', { d: '2026-12-16' })).toBe('2027-01-01');
    expect(nextAssessDay('2026-02-20', { d: '2026-02-16' })).toBe('2026-03-01');
    expect(nextAssessDay('2026-12-23', { d: '2026-11-30' })).toBe('2026-12-23');
  });
  it('eine einzelne abweichende Einschätzung ändert die Stufe nicht, die zweite schon', () => {
    const one = levelStatement(assess([['2026-10-01', 'B2'], ['2026-10-15', 'B2'], ['2026-11-01', 'B2+']]), 'de', '2026-11-02');
    expect(one).toMatchObject({ level: 'B2', stable: true, since: '2026-10-01', pending: 'B2+', confidence: 'fair', gaps: ['a', 'b'] });
    const two = levelStatement(assess([['2026-10-01', 'B2'], ['2026-11-01', 'B2+'], ['2026-11-15', 'B2+']]), 'de', '2026-11-16');
    expect(two).toMatchObject({ level: 'B2+', since: '2026-11-01', pending: null });
  });
  it('stabil braucht Abstand; nach einem Ausreißer heißt es nicht wieder „erste Einschätzung“', () => {
    expect(levelStatement(assess([['2026-10-01', 'B2'], ['2026-10-02', 'B2']]), 'de', '2026-10-03')).toMatchObject({ stable: false, first: false });
    expect(levelStatement(assess([['2026-10-01', 'B2'], ['2026-10-02', 'B2'], ['2026-10-15', 'B2']]), 'de', '2026-10-16').stable).toBe(true);
    expect(levelStatement(assess([['2026-10-01', 'B2'], ['2026-10-15', 'B2+'], ['2026-10-16', 'B2+']]), 'de', '2026-10-17')).toMatchObject({ level: 'B2', pending: 'B2+' });
    expect(levelStatement(assess([['2026-10-01', 'B2'], ['2026-10-15', 'B2'], ['2026-11-01', 'B2+'], ['2026-11-15', 'B2']]), 'de', '2026-11-16')).toMatchObject({ level: 'B2', stable: false, first: false });
  });
  it('fremde Sprache: Stufe ja, Texte nein; ohne Einschätzung keine Stufe', () => {
    expect(levelStatement(assess([['2026-10-01', 'B2']]), 'en', '2026-10-02')).toMatchObject({ level: 'B2', stable: false, gaps: [] });
    expect(levelStatement(null, 'de', '2026-10-02').level).toBeNull();
  });
});

describe('Bausteine und Rückblick', () => {
  const base = { grammar: { safe: 21, total: 231, newSafe: 3, practiced: true, next: 'used to', topic: 'used-to', pat: 'ut.used-to' }, units: Array.from({ length: 6 }, (_, k) => unit(`p${k}`, k ? 4 : 5, { phrase: true, due: k })), phraseDelta: 1, sentences: [], writing: { n: 20, clean: 2, texts: 0 }, writingBefore: { n: 10, clean: 0, texts: 0 } };
  it('zwei fehlerfreie Texte sind noch kein Wachstum', () => {
    const [g, p, w] = pathBlocks(base);
    expect([g!.state, p!.state, w!.state]).toEqual(['growing', 'growing', 'open']);
    expect(p).toMatchObject({ safe: 1, total: 6, next: 'p1' });
    expect(pathBlocks({ ...base, writing: { n: 20, clean: 6, texts: 0 } })[2]!.state).toBe('growing');
    // Lauter kurze Sätze sind nie „geschafft“, erst mit drei ganzen Texten.
    expect(pathBlocks({ ...base, writing: { n: 20, clean: 18, texts: 2 } })[2]!.state).toBe('growing');
    expect(pathBlocks({ ...base, writing: { n: 20, clean: 18, texts: 3 } })[2]!.state).toBe('done');
    expect(pathBlocks({ ...base, writing: { n: 3, clean: 3, texts: 0 } })[2]!.state).toBe('few');
  });
  it('hartnäckig ist ein Wort erst an zwei Tagen der Woche', () => {
    const days = learnWeek({}, '2026-12-16', '2026-12-23').days.map((d) => d.day);
    const units = [unit('mutual', 2)];
    const once = [ev('2026-12-15', 'mutual', 1, 2), { ...ev('2026-12-15', 'mutual', 1, 2), t: at('2026-12-15', 14) }];
    expect(toughest({ events: once, units, grammar: new Map(), days })).toBeNull();
    expect(toughest({ events: [...once, ev('2026-12-17', 'mutual', 1, 2)], units, grammar: new Map(), days })).toEqual({ kind: 'word', word: 'mutual', path: 'vocab/mutual', n: 2 });
  });
  it('höchstens fünf Sätze, ohne Beleg entfällt der Satz', () => {
    const week = learnWeek({}, '2026-12-16', '2026-12-23');
    expect(reviewLines({ week, delta: null, sentences: [], tough: null, units: [], pattern: null }).map((l) => l.id)).toEqual(['days']);
    const s = { id: 's', d: '2026-12-16', text: 'x', quality: 'clean' as const, word: '', pat: '' };
    const all = reviewLines({ week, delta: { gained: [unit('a', 5)], lost: [unit('b', 4)], delta: 0 }, sentences: [s, { ...s, id: 't', d: '2026-12-01' }], tough: { kind: 'word', word: 'c', path: 'vocab/c', n: 2 }, units: [unit('d', 4)], pattern: 'ut.used-to' });
    expect(all.map((l) => l.id)).toEqual(['days', 'words', 'sentence', 'tough', 'plan']);
    expect(all.length).toBeLessThanOrEqual(REVIEW_MAX);
  });
});
