import { getWriter } from '../../../data';
import { invalidIdsOf, useLive } from '../../../data/live';
import { keysOf, knownRows, newestWords, wordKey } from '../../../domain/srs/known';
import { hiddenOp, knownOp, resetOp, type CardOp } from '../../../domain/srs/vocabList';
import { mayCreateDoc, mayCreateDocs } from '../../../domain/capacity/docGuard';
import { newVocabDoc, saveCardOp } from '../../../domain/srs/newCard';
import { editOp, tomorrowOp } from '../../../domain/srs/cardOps';
import { GEN_KNOWN_MAX, type GenWord } from '../../../prompts/wordGen';
import type { TrainCard } from '../../../domain/srs/types';
import { logError } from '../../../platform/diagnostics';
import { addWordSenses } from '../../../modules/vocab/api';
import { vocabAi } from '../vocabAi';

// Schreibwege des Wortschatz-Bereichs (M1/M2): jeweils ein `transform` auf dem frischen Stand.
// Nie gelöscht; ungültige oder ausgeblendete Dokumente bleiben unberührt (vocabList.ts).

type Doc = Record<string, unknown>;

async function run(path: string, op: (cur: Readonly<Doc> | undefined) => CardOp, scope: string): Promise<boolean> {
  const writer = getWriter();
  if (!writer) return false;
  try {
    const out = await writer.transform(path, op);
    return out !== 'unchanged';
  } catch (err) {
    logError(scope, err, path);
    return false;
  }
}

export const setHidden = (card: TrainCard, hidden: boolean): Promise<boolean> => run(card.path, (cur) => hiddenOp(cur, card.path, card.inDb ? null : { ...card.doc }, hidden), 'vocab:hide');

export const resetCard = (card: TrainCard): Promise<boolean> => run(card.path, (cur) => resetOp(cur, card.path, Date.now()), 'vocab:reset');

/**
 * „Ich kenne es schon“ in der Wortliste (nach der Prüffrage): wie „Kenne ich“ im Trainer (Wort-Lernen 2) – vorläufige Prüfung, fällig am nächsten
 * Lerntag (`pending`, 04:00 Uhr), Stufe bleibt; gelingt dort der freie Abruf, steigt die Karte auf Stufe 3. Eine Karte ab Stufe 3 mit späterer
 * Fälligkeit behält ihren Abstand (`keepFar`, nur Verlaufseintrag).
 */
export const markKnown = (card: TrainCard, day: string): Promise<boolean> =>
  run(card.path, (cur) => knownOp(cur, card.path, card.inDb ? null : { ...card.doc }, Date.now(), day, { pending: true, keepFar: true }), 'vocab:known');

/** „Morgen wieder“ (N25): am nächsten Lerntag fällig, nur `due`/`fsrs` (A6.14). */
export const againTomorrow = (card: TrainCard): Promise<boolean> => run(card.path, (cur) => tomorrowOp(cur, card.path, Date.now()), 'vocab:tomorrow');

/** Karte bearbeiten (N31): Bedeutung und Ursprungssatz, per `transform`. */
export async function editCard(card: TrainCard, lang: 'de' | 'en', e: { meaning: string; sentence: string }): Promise<'ok' | 'sentence' | 'meaning' | 'failed'> {
  const writer = getWriter();
  if (!writer) return 'failed';
  let err: 'sentence' | 'meaning' | undefined;
  try {
    await writer.transform(card.path, (cur) => {
      const r = editOp(cur, card.path, lang, e);
      err = r.error;
      return r.op;
    });
    return err ?? 'ok';
  } catch (x) {
    logError('vocab:edit', x, card.path);
    return 'failed';
  }
}

export type AddOutcome = 'created' | 'extended' | 'exists' | 'invalid' | 'failed';

/**
 * Neue Karte (eigenes Wort, von Claude oder aus dem Lehrer-Feedback). Ohne Satz mit dem Wort gibt
 * es keine Karte (Kap. 15). `teacher` (28.09.2026, ersetzt die Preply-Brücke): Stapel „Lehrer“.
 */
export async function addWord(w: { word: string; de: string; pos?: string | null; def?: string | null; ex: string; level?: string | null }, src: 'user' | 'ai' | 'job' | 'teacher', today: string): Promise<AddOutcome> {
  const made = newVocabDoc({
    word: w.word,
    de: w.de,
    pos: w.pos ?? null,
    def: w.def ?? null,
    level: w.level ?? null,
    ex: w.ex,
    surface: null,
    src,
    origin: { v: 1, kind: src === 'user' ? 'user' : src === 'teacher' ? 'teacher' : 'ai', t: Date.now() },
    today,
  });
  if (!made) return 'invalid';
  const writer = getWriter();
  if (!writer) return 'failed';
  const path = `vocab/${made.id}`;
  let outcome: AddOutcome = 'exists';
  try {
    await writer.transform(path, (cur) => {
      // Datenbank fast voll (Gesamtzahl): keine neue Karte, laut gemeldet (Prüfbefund S8); Ergänzen bestehender Karten bleibt erlaubt.
      if (!cur && !mayCreateDoc(path)) {
        outcome = 'failed';
        return null;
      }
      const op = saveCardOp(cur, made);
      outcome = !op ? 'exists' : 'set' in op ? 'created' : 'extended';
      return op;
    });
    // Mehrere Bedeutungen (Emrah 30.11.2026, S3): eigenes oder Lehrer-Wort neu angelegt → im Hintergrund die wichtigen Bedeutungen holen
    // (wirft nie, ohne Claude nur Protokoll). Von Claude erzeugte Listen (`ai`/`job`) nicht: die tragen ihre Bedeutung schon.
    if ((outcome as AddOutcome) === 'created' && (src === 'user' || src === 'teacher')) void addWordSenses(path, vocabAi, (n) => mayCreateDocs(n, 'vocab:senses'));
    return outcome;
  } catch (err) {
    logError('vocab:add', err, path);
    return 'failed';
  }
}

export const addGenerated = (w: GenWord, src: 'ai' | 'job', today: string): Promise<AddOutcome> => addWord(w, src, today);

function rows() {
  const live = useLive.getState();
  return knownRows(live.collections.vocab ?? new Map<string, Doc>(), live.collections.chunk ?? new Map<string, Doc>(), invalidIdsOf(live.invalid, 'vocab'));
}

/** Bekannte Wörter für „nicht vorschlagen“: die zuletzt hinzugefügten zuerst, höchstens `GEN_KNOWN_MAX` (`domain/srs/known.ts`). */
export const knownWords = (max: number = GEN_KNOWN_MAX): string[] => newestWords(rows(), max);

/** Schlüssel aller bekannten Wörter (ohne Obergrenze): damit lässt sich Vorgeschlagenes, das schon da ist, ausblenden. */
export const knownKeys = (): Set<string> => keysOf(rows());

export { wordKey };
