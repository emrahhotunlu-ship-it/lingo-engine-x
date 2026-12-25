# 1. What the app does today

**Learner today:** one adult, native German speaker, working on business English from B2 to C1. The interface exists in German and English.

**About the screenshots:** real screens of the app with invented data. The AI texts in them are fixed sample answers from the test setup, so they show the layout and not the quality of the AI. German texts are the meanings and hints for a German-speaking learner.

## The daily path
The student opens the app and sees one large button. A day has three steps: **words, grammar, apply**. The learner sets a daily goal (currently 25 minutes). The plan splits it roughly 70 / 20 / 10 and is fixed for the day.

![Today: three required steps, two done, "Use it" is next. Optional practice is listed separately.](../screenshots/01-today.webp)
*Today: three required steps, two done, "Use it" is next. Optional practice is listed separately.*

## Words
- Spaced repetition based on the open FSRS algorithm, seven levels per word, with separate schedules for *understanding* and *using* a word.
- About 15 task forms: type into a gap, translate from the first language, listen and type, give the meaning, choose the right meaning, word families, own sentence and others.
- One card can hold up to three meanings, word partners, word family, examples and pronunciation.
- Answers are judged fairly: typos, singular/plural, US and UK spelling and equivalent translations are treated differently from real mistakes.

![Review of a word: the German meaning is the clue, the learner types the missing English word.](../screenshots/02-word-card.webp)
*Review of a word: the German meaning is the clue, the learner types the missing English word.*

![Not right yet: solution, short reason, typing it again, and two buttons to contest the result.](../screenshots/03-word-not-right.webp)
*Not right yet: solution, short reason, typing it again, and two buttons to contest the result.*

![Correct answer in dark mode, with the next review date.](../screenshots/04-word-right-dark.webp)
*Correct answer in dark mode, with the next review date.*

## Grammar
- 47 topics with 231 small patterns. Every pattern has an everyday name, a rule, examples and the mistake German speakers typically make.
- More than 1,200 pattern tasks, 564 workbook tasks and about 770 exam-style practice tasks (error correction, key word transformation, multiple choice and others). About 310 more are reserved for tests.
- The AI explains the learner's *own* wrong sentence instead of only showing the solution. A button "I don't get this" gives a simpler explanation and an easier task.

![Grammar overview. The app can also prepare a short message for the teacher about what the learner is working on.](../screenshots/05-grammar-overview.webp)
*Grammar overview. The app can also prepare a short message for the teacher about what the learner is working on.*

![A wrong grammar answer: correction, the rule, and ways to try again or ask the AI.](../screenshots/06-grammar-explanation.webp)
*A wrong grammar answer: correction, the rule, and ways to try again or ask the AI.*

## Apply
Learners meet a new pattern in four steps: look at examples, complete, transform, write their own sentence. The AI checks the sentence in the background, so the learner can go on.

![Own sentence: a work situation, one word and one grammar pattern.](../screenshots/07-own-sentence-task.webp)
*Own sentence: a work situation, one word and one grammar pattern.*

![End of the round with feedback on one of the sentences.](../screenshots/08-own-sentence-feedback.webp)
*End of the round with feedback on one of the sentences.*

## After the lesson: the link to tutoring
The learner pastes notes, corrections, a worksheet, a word list or a transcript. The app recognises the kind of text and builds a practice round. **This part is new (December 2026).** So far it has been used with real worksheets and word lists; corrections and transcripts have only been tested with invented material.

| From the tutor's text | Becomes |
|---|---|
| Correction ("depend of" → "depend on") | The learner corrects their own sentence, or an AI-written example if the note contains only a fragment; mistakes that recur across lessons are recognised |
| Worksheet with gaps | The same gaps, interactive. If there is no answer key, the AI supplies the solution and the app says so |
| New phrase | Vocabulary card with example, introduced first |
| Question, homework or conversation topic | Short writing task with AI feedback |
| Grammar topic | Up to three matching tasks from the app, for topics the learner has already started |
| Transcript with speaker names | Share of speaking time (words), typical mistakes with quotes, more advanced versions of the learner's own sentences, comparison with the previous lesson |

Two rules protect quality and privacy. In transcripts, every quoted mistake is checked against the text and dropped if it is not there; in notes, a sentence that is not in the text is labelled as an example. The full transcript is not stored when the app recognises it as a conversation.

**Not included:** audio. The app needs text; a separate speech-to-text prototype exists but is not part of the app.

![The learner pastes the notes from the lesson.](../screenshots/10-after-lesson-paste.webp)
*The learner pastes the notes from the lesson.*

![Result: summary, tasks, matching grammar topic, saved corrections and words.](../screenshots/11-after-lesson-tasks.webp)
*Result: summary, tasks, matching grammar topic, saved corrections and words.*

![The practice round. The sentence is wrong on purpose; the learner taps the mistake.](../screenshots/12-after-lesson-round.webp)
*The practice round. The sentence is wrong on purpose; the learner taps the mistake.*

## Progress
The learner sees how many words are secure (levels 5 to 7), almost secure (level 4) or still being learned (levels 1 to 3), what is missing for C1, a weekly goal in learning days, and a short weekly review calculated from real answers.

![Progress: secure words over time, learning days in the week, and what is missing for C1.](../screenshots/09-progress.webp)
*Progress: secure words over time, learning days in the week, and what is missing for C1.*
