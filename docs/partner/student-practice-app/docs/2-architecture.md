# 2. How it is built today

## Overview
| Part | Today |
|---|---|
| Type | Web app without its own server; runs as a published page ("artifact") inside claude.ai |
| Frontend | React 19, TypeScript (strict), Vite, Tailwind CSS 4, Framer Motion, Zustand, XState |
| Learning schedule | `ts-fsrs` |
| Validation | `zod` for every stored document and every structured AI answer; chat replies are free text |
| Storage | JSON documents in a database provided by the host page |
| AI | Claude, called through a function provided by the host page; usage belongs to the viewer's Claude plan |
| Speech output | Open-source voice model running in the browser; the host's voice where available |
| Users | Exactly one. No accounts, roles or tenants |
| Size | about 186,500 lines of TypeScript including comments; about 9.5 MB of learning content as JSON |
| Tests | 8,364 unit tests; 1,101 browser tests passed in the last full run (phone, tablet and desktop sizes, both languages, accessibility checks); one failed because of a rounding error in the test itself and has been corrected. The AI is simulated in all tests |

Code comments and internal documentation are in German.

## Layers
```
features / modules   screens: today, words, grammar, apply, lesson, progress
domain               learning logic: planning, scheduling, answer checking, lesson analysis
prompts              versioned AI prompts, each with an output schema
ai                   one gate for all AI calls: queue, limits, validation, errors
data                 schemas, one controlled write path, live subscriptions
platform             the only layer that talks to the host: database, AI, speech, downloads
```

## What helps with reuse
- **One seam to the host.** Only `platform` calls the host. A second implementation already exists for tests: an in-memory database and fixed AI answers. A standalone version would need a third one.
- **Learning logic is separate from the screens.** Scheduling, answer checking and lesson analysis are mostly plain TypeScript.
- **Structured AI output is checked.** It must match a schema, quotes from transcripts are checked against the source text, and counts are calculated by the app.

## What gets in the way
- **No backend.** Login, permissions, tenants, server-side AI calls, cost limits and an API do not exist.
- **Data belongs to one person.** There is no user ID in the document paths.
- **The host's limits shaped the design**, for example documents of at most 256 KiB, which is why many entries are grouped by month.
- **The German–English pair is part of the code and content**, not a setting (see `3-gaps.md`).

## Main data (simplified)
| Document | Content |
|---|---|
| `app/profile` | Settings, daily goal, activity per day |
| `vocab/<id>`, `chunk/<id>` | Word or phrase: meanings, examples, word partners, learning state |
| `grammar/<topic>` | State per pattern, saved mistakes |
| `vlog/…`, `log/…` | Answers over time |
| `teacher/<month>` | Processed lessons: corrections, words, gaps, tasks, speaking analysis |
