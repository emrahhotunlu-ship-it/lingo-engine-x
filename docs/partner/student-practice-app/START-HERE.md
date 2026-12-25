# Student practice app: evaluation package

**Purpose:** decide whether an existing English-learning app could become the student side of a platform for tutors.
**Date of all figures:** 25 December 2026. **Status of the app:** in daily use by one learner.

## The idea in five sentences
Your platform helps tutors: they record feedback and lesson transcripts, then send homework and progress to their students. The app described here helps one student practise between lessons: vocabulary, grammar and own sentences, about 25 minutes a day. A new part of it turns pasted tutor notes or a lesson transcript into an interactive practice round. The two could complement each other: the tutor works in your platform, the student practises in the app, and the results go back to the tutor. For that, the app would have to become neutral (any student), multilingual and connected to your platform.

## What is in this package
| File | Content |
|---|---|
| `docs/1-product.md` | What the student sees and does, with screenshots |
| `docs/2-architecture.md` | How it is built today and what it depends on |
| `docs/3-gaps.md` | What is missing for neutral, multilingual, connected; licences; risks |
| `docs/4-integration.md` | Proposed connection between the two products |
| `schemas/*.json` | Draft data formats for both directions (JSON Schema) |
| `examples/*.json` | Example files that match the schemas |
| `screenshots/` | Real screens of the app, English interface, invented data |

## What is not in this package
- **No source code and no working demo.** Some word data in the app has licences that need checking before the app is passed on (see `docs/3-gaps.md`).
- **No personal data.** Names, lessons and results in the screenshots and examples are invented.
- **No quality claim.** One learner uses the app, and most content was written and reviewed with AI (see `docs/3-gaps.md`).
- **The integration does not exist yet.** `docs/4-integration.md` and the schemas are a proposal, open to change.

## Task for the reviewing AI
You probably have access to the tutor platform's code. Please compare it with this package and answer the questions below. This is an evaluation only: do not change any code.

1. **Fit:** Which student needs does the platform already cover, which would the app add, and where do the two overlap?
2. **Best form:** Which option in `docs/4-integration.md` suits the platform's current stack best: separate app with an API, embedded module, or reuse of the exercise engine only? Why?
3. **Data:** Can the platform already produce a `lesson-package`? List field by field what exists, what is missing and what should be renamed in the schema.
4. **Return channel:** What would tutors really want to see from `progress-report`, and what is noise?
5. **Languages:** Which first languages and target languages do the platform's students need first? What does that mean for the effort in `docs/3-gaps.md`?
6. **Risks:** Name the three biggest risks (technical, legal, product) and how to test each one cheaply.
7. **Pilot:** Describe the smallest pilot with one tutor and two or three students that would prove or disprove the idea. Please respect the limits of step 0 in `docs/4-integration.md`.

**Please answer in this form:** a verdict in three sentences (worth it / worth it under conditions / not worth it), then one short section per question, then a list of questions back to the app owner. Mark assumptions as assumptions. If the package does not contain something you need, say so instead of guessing.

## Useful to know from the tutor's side
- Technology of the platform (frontend, backend, database, login)
- Where transcripts come from, in which format, and who has agreed to the recording
- Whether tutors check the AI's corrections before students see them
- Languages taught, and the students' first languages
