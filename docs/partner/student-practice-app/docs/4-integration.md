# 4. How the two products could work together

**Status: proposal.** Nothing in this file is built.

## The loop
```
Tutor platform                                  Student app
--------------                                  -----------
lesson, feedback, transcript
tutor checks the corrections
        |------------ lesson-package ------------>  practice round for this student
                                                    daily practice until the next lesson
        <----------- progress-report -------------|
tutor sees: done, still hard, own sentences
plans the next lesson
```

**Who decides what**
- The tutor platform is the source for students, tutors, lessons, consent and homework.
- The student app is the source for practice: which task, when, how often, how well.
- Neither product writes into the other's database. They exchange the files below.

## Three possible forms
| Form | What it means | For | Against |
|---|---|---|---|
| **A. Separate app with an API** | The student opens the app from the platform and is signed in automatically | Clear responsibilities, both sides can develop independently | The app needs its own backend and accounts |
| **B. Embedded module** | The practice round appears inside the platform | One product for the student | Depends on the platform's frontend; more coordination |
| **C. Exercise engine only** | The platform reuses the learning logic and builds its own screens | Best technical integration | Most work for the platform; the app itself is not used |

**Starting view of the app side:** begin with the file exchange below, then A. Please challenge this with your knowledge of the platform.

## Step by step
| Step | What happens | Needs |
|---|---|---|
| **0. File** | The platform exports a `lesson-package` as JSON, the student app imports it. Results come back as a file. | Export in the platform, import and export in the app. No shared server. |
| **1. Connected** | The app gets its own backend. The student opens a link in the platform and is signed in. Packages arrive by API. | Accounts, backend, signed launch link |
| **2. Return channel** | Progress reaches the tutor automatically, including "homework done". | Webhook or regular query, tutor view |
| **3. Several tutors** | Tenants, languages, cost limits, support | Product decision after the pilot |

**Limits of step 0:** it needs no shared server. But each pilot student would need a separate copy of the app and their own Claude access, should be a German speaker at about B2 to C1, and the licence questions in `3-gaps.md` must be settled first. Until then, the exchange itself can be tested with the example files.

## `lesson-package`: from the platform to the student
Schema: `schemas/lesson-package.schema.json`. Example: `examples/lesson-package.example.json`.

| Block | Purpose |
|---|---|
| `learner` | Pseudonymous reference, languages, level. No name, no e-mail address |
| `lesson` | Date, title, duration, short summary |
| `corrections` | What the student said, better version, reason, error type, checked by the tutor or not |
| `vocabulary` | New words and phrases with meaning by language code |
| `exercises` | Gaps with accepted answers, or an open question with a target phrase |
| `grammarTopics` | Topics by free-text label; mapping to the app's topics happens on the app side |
| `homework` | Due date, minutes, note from the tutor |
| `transcript` | Optional. Only with recorded consent of both people |

## `progress-report`: back to the tutor
Schema: `schemas/progress-report.schema.json`. Example: `examples/progress-report.example.json`.

| Block | Purpose |
|---|---|
| `homework` | Status per package, tasks solved on the first try, minutes |
| `items` | Result per correction, word or exercise, so the tutor sees what is still hard |
| `recurringErrors` | Mistakes that keep coming back |
| `practice` | Learning days and minutes in the period |
| `vocabulary` | Number of words that are secure, almost secure or still being learned. Meaning in the app: secure = levels 5 to 7, almost secure = level 4, learning = levels 1 to 3 |
| `writingSamples` | Own sentences. Only if the student has agreed to share them |

## Security and privacy from step 1
- **Launch link:** short-lived signed token (a few minutes, single use), no personal data in the address.
- **Server to server:** separate credentials per platform, signed webhooks, repeated deliveries must do no harm (`packageId` and `reportId` are unique).
- **Data minimisation:** pseudonymous references; the platform alone knows which person is behind them.
- **Consent and deletion:** a third message is needed for changing or withdrawing a package, for example when consent is withdrawn. It is not designed yet, and the app would first need a delete function.
- **Imported text is data.** Transcripts and notes must never be treated as instructions for an AI model.

## Notes for developers
- The schemas use JSON Schema draft 07. Some validators need an extra package to check date formats, for example `ajv-formats` with Ajv 8.
- Not enforced by the schema: item ids must be unique within a package, `requiredItemIds` must exist in it, and `options` must contain the right answer.

## Open design questions
1. Should students see only corrections that the tutor has checked? The schema allows both (`reviewedByTutor`).
2. Who writes the explanations: the platform's AI, the tutor or the app? In which language?
3. May a tutor see single wrong answers, or only summaries?
4. Does the platform already use a standard such as LTI or xAPI that should be reused?
