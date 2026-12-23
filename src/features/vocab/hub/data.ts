import { useMemo } from 'react';
import { useClock } from '../../../app/clock';
import { invalidIdsOf, useLive } from '../../../data/live';
import { buildTrainCards, newQuotaToday } from '../../../domain/metrics';
import { buildChunkCards } from '../../../domain/srs/chunkCards';
import type { DeckCtx } from '../../../domain/srs/decks';
import { weekStartMs } from '../../../domain/srs/flip';
import type { TrainCard } from '../../../domain/srs/types';

// Karten des Wortschatz-Bereichs (Vokabeln + Wendungen) – einmal je Datenstand gebaut. Die Hubs
// abonnieren nur die beiden Sammlungen und leiten Zahlen ab (architektur.md §3.4 „Selektoren“).

type Doc = Record<string, unknown>;
const EMPTY = new Map<string, Doc>();

// Ein Eintrag Zwischenspeicher: Wurzel, Liste, Stapel-Seite und Blätter teilen dieselben Karten
// (1.500 Karten nur einmal je Datenstand bauen, plan.md N24 „erste Zeilen < 300 ms“).
let memo: { vocab: unknown; chunks: unknown; now: number; invalid: unknown; cards: TrainCard[] } | null = null;

function cardsFor(vocab: ReadonlyMap<string, Doc>, chunks: ReadonlyMap<string, Doc>, now: number, invalid: Parameters<typeof invalidIdsOf>[0]): TrainCard[] {
  if (memo && memo.vocab === vocab && memo.chunks === chunks && memo.now === now && memo.invalid === invalid) return memo.cards;
  const cards = [...buildTrainCards(vocab, now, invalidIdsOf(invalid, 'vocab')), ...buildChunkCards(chunks, now, invalidIdsOf(invalid, 'chunk'))];
  memo = { vocab, chunks, now, invalid, cards };
  return cards;
}

/** Dieselben Karten wie `useVocabCards`, aber einmalig aus dem aktuellen Stand (ohne Abo; derselbe Zwischenspeicher). */
export function vocabCardsNow(): TrainCard[] {
  const s = useLive.getState();
  return cardsFor(s.collections.vocab ?? EMPTY, s.collections.chunk ?? EMPTY, useClock.getState().now, s.invalid);
}

const NONE: TrainCard[] = [];

/** `off`: nichts bauen (Heute mit der Wörter-App braucht die Karten nicht; O3b). */
export function useVocabCards(off = false): TrainCard[] {
  const now = useClock((s) => s.now);
  const vocab = useLive((s) => s.collections.vocab) ?? EMPTY;
  const chunks = useLive((s) => s.collections.chunk) ?? EMPTY;
  const invalid = useLive((s) => s.invalid);
  return useMemo(() => (off ? NONE : cardsFor(vocab, chunks, now, invalid)), [off, vocab, chunks, now, invalid]);
}

/** Rest-Kontingent neuer Karten heute (EIN Kontingent für alle Wege, anki-regeln §5) und Tageswert. */
export function useQuota(cards: readonly TrainCard[]): { left: number; perDay: unknown } {
  const today = useClock((s) => s.today);
  const perDay = useLive((s) => s.docs['app/profile']?.newPerDay);
  return useMemo(() => {
    return { left: newQuotaToday(cards, today, perDay), perDay };
  }, [cards, today, perDay]);
}

export function useDeckCtx(): DeckCtx {
  const now = useClock((s) => s.now);
  return useMemo(() => ({ nowMs: now, weekStartMs: weekStartMs(now) }), [now]);
}
