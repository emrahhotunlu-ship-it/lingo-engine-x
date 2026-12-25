# 3. What is missing

Effort is relative (S, M, L, XL) and is the app side's own estimate. It is not a quote.

## Neutral: any student instead of one
| Topic | Today | Needed | Effort |
|---|---|---|---|
| Accounts | One learner, no login | Login, learner profiles, link between tutor and student | L |
| Backend | None | Database with access rules, API, server-side AI calls | L |
| Occupation and examples | Business content written around one learner's working life | Neutral base content, field of work selectable | M |
| Level | B2 to C1 | Start content and placement for A1 to B1, if needed | XL |
| Branding | Own look | Name, colours and logo configurable | S |

## Multilingual: three different things
| Layer | Today | Needed | Effort |
|---|---|---|---|
| Interface language | German and English, about 5,500 texts | More languages through the same mechanism | M per language, with a native-speaker check |
| Learner's first language | German: word meanings, explanations, typical mistakes, translation tasks, answer checking | Data model with a language code instead of fixed German fields; content per language. English-only explanations are a possible first step, because many explanations already exist in English | L for the model, L per language for content |
| Language being learned | English only: word forms, US/UK spelling, pronunciation, grammar patterns and all tasks | A second target language is close to a new product; only planning, schedule and screens carry over | XL per language |

**Suggestion:** keep English as the only target language at first and open up the first language.

The next screenshot shows how closely explanations are tied to German today:

![Simple grammar explanation with German translations and a typical mistake German speakers make](../screenshots/13-explained-simply.webp)

## Connected: see `4-integration.md`
Today the only way in is pasting text. Results leave the app only by hand: a backup file, a CSV of the word cards, or a short text to copy for the teacher. There is no API.

## Licences to settle before the app is passed on
The app was built for private use. These parts need a legal check or a replacement:

| Data | Source | Licence |
|---|---|---|
| German meanings in the large word atlas (6,346 entries) | FreeDict English–German | GPL-3.0 |
| Example sentences in the atlas | Tatoeba | CC BY 2.0 FR, attribution |
| Word frequency | wordfreq | data CC BY-SA 4.0 |
| Business word list (1,675 words) | Business Service List (Browne & Culligan) | CC BY-SA 4.0 |
| Word class and definitions | WordNet | WordNet licence, notice required |
| Pronunciation | based on CMUdict | open licence, check the notice |
| Speech output | Kokoro voice model and `kokoro-js`; the bundled `phonemizer` contains eSpeak NG | Apache-2.0; eSpeak NG is GPL-3.0, needs checking |
| Built-in dictionary (4,226 words) | carried over from an earlier version, source not documented | to be clarified |
| Fonts | Inter, Plus Jakarta Sans, Fraunces | SIL OFL 1.1 |

The meanings in the business list were also cross-checked against a GPL dictionary. The practical route is probably to replace the atlas data rather than to argue about it. This table is not legal advice.

## Other open points
- **Content quality:** exercises and explanations were largely written and reviewed with AI. No human teacher has reviewed them systematically.
- **Evidence:** one real user so far. There is no study showing that it works for other learners.
- **AI cost:** today the learner's Claude plan covers usage. In a shared product, somebody pays per student. Not measured yet.
- **AI provider:** prompts are written and tested for Claude. Another model would need new tests.
- **Privacy:** lesson transcripts contain the voices and words of two people. Consent, storage period, deletion and data processing agreements must be settled before real student data flows. Extra care is needed with minors. Today the pasted text is sent to Claude for analysis; notes (up to 4 KB) and quotes are stored, and there is no delete function.
- **Load:** never tested with many users at once.
