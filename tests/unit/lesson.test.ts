import { describe, expect, it } from 'vitest';
import { recurring, keyFromDiff, keysOfCorrection } from '../../src/domain/lesson/recurring';
import { buildRound, lessonSteps, LIMITS, openSteps } from '../../src/domain/lesson/round';
import { compareTalk, countTypes, ownText, parseTranscript, selfSpeaker, talkCount, talkForPrompt, TALK_MAX_BYTES } from '../../src/domain/lesson/transcript';
import type { Lesson } from '../../src/domain/lesson/types';
import { checkCorrections, checkGaps, quoted, tidyPhrase, wordGate } from '../../src/domain/lesson/verify';
import { markTeacherDone, teacherPath, upsertTeacher } from '../../src/domain/teacher/store';
import { lessonAnswerReply, lessonSpeakingReply, teacherFeedbackReply } from '../../src/platform/dev/canned/teacherFeedback';
import { PROMPT_MAX_BYTES, promptBytes } from '../../src/prompts/common';
import { LESSON_ANSWER_EXAMPLE, lessonAnswer } from '../../src/prompts/lessonAnswer';
import { lessonSpeaking, SPEAKING_EXAMPLE, speakingSchema } from '../../src/prompts/lessonSpeaking';
import { teacherFeedback, teacherFeedbackSchema } from '../../src/prompts/teacherFeedback';

// Stunden-Runde (Offensive O5): aus Notizen oder Mitschrift werden Aufgaben; nichts Erfundenes, wiederkehrende Fehler, Fortschritt sinkt nie.

const SHEET = `5-Minute Recap
Exercise 1: Complete each sentence.
come up with – roll out – catch on
The team managed to ______ a practical solution to the problem.
The technology was unpopular, but eventually it ______.
We plan to ______ the new system in May.
Answer Key
come up with
caught on`;

const gap = (s: string, a: string) => ({ s, a, accept: [], de: 'x', why: '' });
const L = (over: Partial<Lesson> = {}): Lesson => ({ id: 'tf-a', t: 1_790_000_000_000, lang: 'de', raw: '', title: 'Stunde', summary: '', corrections: [], words: [], tasks: [], ...over });

describe('Gegenprüfung mit dem Text', () => {
  it('Lücken der Lehrkraft bleiben, erfundene und kaputte fallen weg; Lösung ohne Schlüssel ist gekennzeichnet', () => {
    const out = checkGaps(SHEET, [
      gap('The team managed to ___ a practical solution to the problem.', 'come up with'),
      gap('The team managed to ______ a practical solution to the problem.', 'come up with'),
      gap('The technology was unpopular, but eventually it ___.', 'caught on'),
      gap('We plan to ___ the new system in May.', 'introduce'),
      gap('Our boss wants to ___ a new idea.', 'pitch'),
      gap('No blank in this sentence.', 'x'),
    ]);
    expect(out.map((g) => [g.a, !!g.ai])).toEqual([
      ['come up with', false],
      ['caught on', false],
      ['introduce', true],
    ]);
    expect(out[0]!.s).toContain('___ a practical');
  });

  it('Auswahl in Klammern bleibt als Wortkasten der einen Lücke erhalten', () => {
    const raw = 'The new rules will come into ______ (effect / affect) in January.';
    const out = checkGaps(raw, [gap('The new rules will come into ___ in January.', 'effect'), gap('The new rules will come into ______ (effect / affect) in January.', 'effect')]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ s: 'The new rules will come into ___ in January.', opts: ['effect', 'affect'], ai: true });
    expect(lessonSteps(L({ gaps: out }))[0]).toMatchObject({ bank: ['effect', 'affect'] });
  });

  it('der falsche Satz ist nur dann „dein Satz“, wenn er im Text steht', () => {
    const raw = 'You said: “We discuss about it.”\ndepend of → depend on';
    const out = checkCorrections(raw, [
      { wrong: 'We discuss about it.', right: 'We discuss it.', why: '' },
      { wrong: 'It depends of the budget.', right: 'It depends on the budget.', why: '' },
    ]);
    expect(out.map((c) => c.said)).toEqual([true, false]);
  });

  it('Zitate zählen nur wörtlich', () => {
    expect(quoted('Well, we work here since three years.', [{ quote: 'we work here since three years' }, { quote: 'we worked here for years' }])).toHaveLength(1);
  });

  it('Wendungen in Kartenform; Tor für Beispielsatz und feste Einheit', () => {
    expect(['"Personally, I\'d say..."', 'Having said that…', 'I tend to think that', 'CRM system', 'Take … for instance', 'get back to someone'].map(tidyPhrase)).toEqual(["personally, I'd say", 'having said that', 'I tend to think that', 'CRM system', 'take … for instance', 'get back to']);
    expect(wordGate({ en: 'phase out', ex: 'We will phase out the old version.' })).toBe('ok');
    expect(wordGate({ en: 'phase out', ex: 'This sentence is about something else.' })).toBe('no_example');
    expect(wordGate({ en: 'cheap hardware', ex: 'They bought cheap hardware last year.' })).toBe('loose');
  });
});

describe('Wiederkehrende Fehler', () => {
  const c = (wrong: string, right: string, key?: string) => ({ wrong, right, why: '', ...(key ? { key } : {}) });
  it('Schlüssel aus dem Unterschied: kleines Wort mit dem Wort davor', () => {
    expect(keyFromDiff('It depends of the budget.', 'It depends on the budget.')).toBe('depend on');
    expect(keysOfCorrection(c('I need informations.', 'I need information.'))).toEqual(['information']);
  });
  it('zählt Stunden, nicht Fundstellen, und nur frühere', () => {
    const a = L({ id: 'tf-1', t: 1, corrections: [c('That depends of you.', 'That depends on you.'), c('It depends of it.', 'It depends on it.')] });
    const b = L({ id: 'tf-2', t: 2, corrections: [c('Success depends from luck.', 'Success depends on luck.', 'depend on')] });
    const cur = L({ id: 'tf-3', t: 3, corrections: [c('Many thanks for your informations.', 'Many thanks for your information.'), c('This depends of the price.', 'This depends on the price.', 'depend on')] });
    expect(recurring(cur, [a, b, cur])).toEqual([{ label: 'depend on', n: 3, idx: 1 }]);
    expect(recurring(a, [a, b, cur])).toEqual([]);
  });
});

const TALK = `Anna: Hi, how was your week?
Ich: Good. We work with this customer since three years.
Anna: You have worked with them for three years.
Ich: Yes. It makes no sense to pay for a software and nobody uses it.
Anna: Good point.
Ich: Thank you.`;

describe('Mitschrift', () => {
  it('erkennt Sprecher in mehreren Schreibweisen, eine Wortliste ist kein Gespräch', () => {
    expect(parseTranscript(TALK)?.speakers.sort()).toEqual(['Anna', 'Ich']);
    expect(selfSpeaker(parseTranscript(TALK)!)).toBe('Ich');
    const stamped = Array.from({ length: 6 }, (_, i) => `[00:0${i}] Speaker ${(i % 2) + 1}: line number ${i} here`).join('\n');
    expect(parseTranscript(stamped)?.turns).toHaveLength(6);
    expect(selfSpeaker(parseTranscript(stamped)!)).toBeNull();
    const heads = Array.from({ length: 6 }, (_, i) => `Speaker ${(i % 2) + 1}  00:0${i}\nline number ${i} here`).join('\n');
    expect(parseTranscript(heads)?.turns.map((x) => x.text)[1]).toBe('line number 1 here');
    expect(parseTranscript('depend on: abhängen von\nrely on: sich verlassen auf\nfocus on: x\nroll out: y\nphase out: z\ncatch on: q')).toBeNull();
    expect(parseTranscript(SHEET)).toBeNull();
  });

  it('zählt den Redeanteil selbst und kürzt zuerst die Lehrkraft', () => {
    const tr = parseTranscript(TALK)!;
    expect(talkCount(tr, 'Ich')).toEqual({ own: 25, other: 15 });
    const long = { speakers: ['A', 'B'], turns: Array.from({ length: 400 }, (_, i) => ({ who: i % 2 ? 'A' : 'B', text: 'word '.repeat(i % 2 ? 20 : 60).trim() })) };
    const p = talkForPrompt(long, 'A');
    expect(p.cut).toBe(false);
    expect(p.text.split('\n').filter((l) => l.startsWith('ME: ')).every((l) => l.split(' ').length === 21)).toBe(true);
    const huge = talkForPrompt({ ...long, turns: [...long.turns, ...long.turns, ...long.turns, ...long.turns] }, 'A');
    expect(huge.cut).toBe(true);
    expect(promptBytes(lessonSpeaking.build({ uiLang: 'de', today: '2026-12-23', talk: 'ü'.repeat(TALK_MAX_BYTES / 2), own: '' }))).toBeLessThan(PROMPT_MAX_BYTES);
  });

  it('Auswertung: erfundene Zitate, unsichere Stellen und Doppel fallen weg; nur erfundene → Neuversuch', () => {
    const tr = parseTranscript(TALK)!;
    const v = { uiLang: 'de' as const, today: '2026-12-23', talk: talkForPrompt(tr, 'Ich').text, own: ownText(tr, 'Ich') };
    const out = lessonSpeaking.schema(v).parse(JSON.parse(lessonSpeakingReply(lessonSpeaking.build(v))));
    expect(out.errors).toHaveLength(1);
    expect(out.errors[0]).toMatchObject({ key: 'since + present perfect', type: 'tense', said: true });
    const ex = JSON.parse(SPEAKING_EXAMPLE) as { errors: Array<Record<string, unknown>> };
    const e = { ...ex.errors[0], quote: 'We work with this customer since three years' };
    expect(speakingSchema(v).parse({ ...ex, errors: [e, { ...e, quote: 'this customer since three years' }] }).errors).toHaveLength(1);
    expect(speakingSchema(v).parse({ ...ex, errors: [{ ...e, sure: false }] }).errors).toHaveLength(0);
    // Kein Lob auf eine Stelle mit Fehler.
    expect(speakingSchema(v).parse({ ...ex, errors: [e], good: [{ quote: 'We work with this customer since three years.', why: 'Schön.' }, { quote: 'nobody uses it', why: 'Schön.' }] }).good).toHaveLength(1);
    expect(speakingSchema(v).safeParse({ ...ex, errors: ['one two', 'three four', 'five six'].map((quote) => ({ ...e, quote })) }).success).toBe(false);
  });

  it('Vergleich mit der letzten Stunde nur, wenn er fair ist', () => {
    const talk = (own: number, n: number, full = false) => ({ own, other: own, types: { tense: n }, good: [], up: [], ...(full ? { full } : {}) });
    const c = [{ wrong: 'We work here since May.', right: 'We have worked here since May.', why: '', key: 'since + present perfect' }];
    const a = L({ id: 'tf-1', t: 1, talk: talk(1000, 10), corrections: c });
    const b = L({ id: 'tf-2', t: 2, talk: { ...talk(1000, 5), other: 3000 } });
    expect(compareTalk(b, [a, b])).toEqual({ share: 25, before: 50, rate: { now: 0.5, before: 1 }, gone: ['since + present perfect'], t: 1 });
    expect(compareTalk({ ...b, talk: talk(1000, 15, true) }, [a, b])?.rate).toBeNull();
    expect(compareTalk({ ...b, talk: talk(100, 1) }, [a, b])?.rate).toBeNull();
    expect(compareTalk(a, [a, b])).toBeNull();
    expect(countTypes([{ wrong: 'a', right: 'b', why: '', type: 'tense' }, { wrong: 'a', right: 'b', why: '' }])).toEqual({ tense: 1, other: 1 });
  });
});

describe('Runde', () => {
  const words = Array.from({ length: 12 }, (_, i) => ({ en: ['phase out', 'roll out', 'catch on', 'build on'][i % 4]!, de: 'x', pos: '', ex: `We ${['phase out', 'roll out', 'catch on', 'build on'][i % 4]} number ${i} today.`, fromLesson: true }));
  const l = L({
    corrections: [{ wrong: 'It depends of it.', right: 'It depends on it.', why: '' }, { wrong: 'I need informations.', right: 'I need information.', why: '' }],
    gaps: [gap('We plan to ___ the new system in May.', 'roll out')],
    words: words.slice(0, 4),
    own: [{ q: 'Why?', de: 'Antworte.', target: '' }],
  });

  it('Reihenfolge, Vorrang für wiederkehrende Fehler, ohne Claude keine eigene Antwort', () => {
    const r = buildRound(l, { first: [1], ai: true });
    expect(r.map((s) => s.id)).toEqual(['c1', 'c0', 'g0', 'w0', 'w2', 'w3', 'o0']);
    expect(buildRound(l, { ai: false }).some((s) => s.kind === 'own')).toBe(false);
  });

  it('alte Einträge (nur Wörter, bis v133) ergeben sofort eine Runde', () => {
    const old = L({ words });
    expect(buildRound(old, { ai: true })).toHaveLength(10);
    expect(lessonSteps(old)[0]).toMatchObject({ kind: 'gap', s: 'We ___ number 0 today.', a: 'phase out', de: 'x' });
    expect(LIMITS.word).toBeLessThan(10);
  });

  it('Richtiges bleibt richtig; Geübtes kommt nicht wieder', () => {
    const day = '2026-09-28';
    const set = upsertTeacher(undefined, day, l);
    let doc = (set as { set: Record<string, unknown> }).set;
    const path = teacherPath(day);
    const step = (id: string, ok: boolean) => {
      const op = markTeacherDone(doc, path, 'tf-a', id, ok);
      if (op) doc = { ...doc, ...op.update };
      return op;
    };
    step('c0', true);
    step('g0', false);
    expect(step('c0', false)).toBeNull();
    expect(step('g0', true)).not.toBeNull();
    expect(markTeacherDone(doc, path, 'tf-unbekannt', 'c0', true)).toBeNull();
    const saved = (doc.items as Lesson[])[0]!;
    expect(saved.done).toEqual({ c0: 1, g0: 1 });
    expect(saved.gaps).toHaveLength(1);
    expect(openSteps(saved).map((s) => s.id)).toEqual(['c1', 'w0', 'w2', 'w3', 'o0']);
  });
});

describe('Vorlagen', () => {
  it('Beispiele und feste Antworten bestehen ihre Schemas', () => {
    const v = { question: 'Why?', target: 'would rather', answer: 'I would rather to work here.', uiLang: 'de' as const };
    expect(lessonAnswer.schema(v).safeParse({ ...(JSON.parse(LESSON_ANSWER_EXAMPLE) as object), fixed: 'I would rather work here.', why: 'Gut so.' }).success).toBe(true);
    expect(lessonAnswer.schema(v).parse(JSON.parse(lessonAnswerReply(lessonAnswer.build(v))))).toMatchObject({ verdict: 'minor', usesTarget: true, fixed: 'I would rather work here.' });
    const s = { uiLang: 'de' as const, raw: `${SHEET} zzsheet`, today: '2026-12-23' };
    // Das Arbeitsblatt wird zu Lücken; der erfundene dritte Satz der Antwort fällt weg.
    expect(teacherFeedbackSchema(s).parse(JSON.parse(teacherFeedbackReply(teacherFeedback.build(s)))).gaps.map((g) => g.a)).toEqual(['come up with', 'roll out']);
  });
});
