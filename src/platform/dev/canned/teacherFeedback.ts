import { registerCannedReply } from '../fakeSample';

// Feste, realistische Antworten des Entwicklungs-Adapters für teacher-feedback@2, lesson-speaking@1 und lesson-answer@1. Nur Entwicklung und
// Tests – nie im Build (check-platform.mjs sperrt die Marker). `zzempty` → alle Listen leer, `zzmulti` → zwei Wendungen, `zzsheet` → Arbeitsblatt.

const lineOf = (input: string, label: string): string => (new RegExp(`^${label}: (.*)$`, 'm').exec(input)?.[1] ?? '').trim();
const isEn = (input: string): boolean => /^English$/i.test(lineOf(input, 'Explanation language'));
const blockOf = (input: string): string => (/<<<\n([\s\S]*?)\n>>>/.exec(input)?.[1] ?? '').trim();
const RATHER = { en: 'would rather', de: 'lieber wollen', pos: 'phrase', ex: 'We would rather start with a pilot.', exDe: 'Wir würden lieber mit einem Pilotprojekt anfangen.', fromLesson: true };
const none = { summary: '', corrections: [], words: [], gaps: [], own: [], topics: [] };

export function teacherFeedbackReply(input: string): string {
  const en = isEn(input);
  const text = blockOf(input);
  if (/zzempty/i.test(text)) return JSON.stringify({ title: en ? 'Lesson notes' : 'Stundennotizen', ...none });
  if (/zzmulti/i.test(text))
    return JSON.stringify({
      title: en ? 'Two new phrases' : 'Zwei neue Wendungen',
      ...none,
      words: [RATHER, { en: 'phase out', de: 'auslaufen lassen', pos: 'verb', ex: 'We will phase out the old version.', exDe: 'Wir lassen die alte Version auslaufen.', fromLesson: true }],
    });
  if (/zzsheet/i.test(text))
    return JSON.stringify({
      title: en ? 'Phrasal verbs' : 'Verben mit kleinem Zusatzwort',
      ...none,
      gaps: [
        { s: 'The team managed to ___ a practical solution.', a: 'come up with', accept: [], de: 'sich ausdenken', why: en ? '"come up with" = find an idea.' : '„come up with“ = eine Idee finden.' },
        { s: 'We plan to ___ the new system in May.', a: 'roll out', accept: [], de: 'einführen', why: '' },
        { s: 'This sentence is not in the ___ of the teacher.', a: 'text', accept: [], de: 'Text', why: '' },
      ],
    });
  return JSON.stringify({
    title: en ? 'Prepositions and preferences' : 'Präpositionen und Vorlieben',
    summary: en ? 'You practiced verbs with fixed prepositions and expressing preferences.' : 'Ihr habt Verben mit festen Präpositionen und das Ausdrücken von Vorlieben geübt.',
    corrections: [{ wrong: 'It depends of the budget.', right: 'It depends on the budget.', why: en ? 'After "depend" the preposition is always "on".' : 'Nach „depend“ steht immer „on“.', key: 'depend on' }],
    words: [RATHER],
    gaps: [],
    own: [{ q: 'What would you rather do: work from home or in the office?', de: en ? 'Answer in one or two sentences.' : 'Antworte in ein bis zwei Sätzen.', target: 'would rather' }],
    topics: ['prepositions'],
  });
}

/** Die ersten eigenen Zeilen (`ME`) der Mitschrift dienen als echte Zitate; ein erfundenes Zitat muss die App wegwerfen. */
export function lessonSpeakingReply(input: string): string {
  const en = isEn(input);
  const mine = blockOf(input).split('\n').filter((l) => l.startsWith('ME: ')).map((l) => l.slice(4));
  const quote = mine.find((l) => /since three years/.test(l)) ?? mine[0] ?? 'We work here since three years.';
  return JSON.stringify({
    title: en ? 'Talking about a software project' : 'Gespräch über ein Softwareprojekt',
    summary: en ? 'You explain connections clearly. Tenses with "since" cause the most trouble.' : 'Du erklärst Zusammenhänge verständlich. Am meisten hakt es bei der Zeitform mit „since“.',
    errors: [
      { quote, better: 'We have worked with this customer for three years.', why: en ? 'It started earlier and is still true: have worked … for.' : 'Es hat früher begonnen und gilt noch: have worked … for.', key: 'since + present perfect', type: 'tense', sure: true },
      { quote: 'I never said this sentence at all', better: 'I have never said this sentence.', why: en ? 'Invented.' : 'Erfunden.', key: 'invented', type: 'other', sure: true },
    ],
    good: [],
    up: [{ quote: mine[1] ?? quote, say: 'There is little point in paying for software nobody uses.', why: en ? 'Sounds more considered.' : 'Klingt überlegter.' }],
    words: [{ en: 'pay off', de: 'sich auszahlen', pos: 'phrasal verb', ex: 'The solution pays off after about eight months.', exDe: 'Die Lösung zahlt sich nach etwa acht Monaten aus.', fromLesson: false }],
    own: [],
    topics: [],
  });
}

export function lessonAnswerReply(input: string): string {
  const en = isEn(input);
  const given = lineOf(input, 'Learner answer');
  const bad = /\bto work\b/.test(given);
  return JSON.stringify({
    verdict: bad ? 'minor' : 'correct',
    usesTarget: /rather/i.test(given),
    fixed: bad ? given.replace(/\bto work\b/, 'work') : '',
    why: en ? 'After "would rather" the verb comes without "to".' : 'Nach „would rather“ steht das Verb ohne „to“.',
    better: '',
    whyBetter: '',
  });
}

export function registerTeacherFeedbackReply(): void {
  registerCannedReply('teacher-feedback', teacherFeedbackReply);
  registerCannedReply('lesson-speaking', lessonSpeakingReply);
  registerCannedReply('lesson-answer', lessonAnswerReply);
}
