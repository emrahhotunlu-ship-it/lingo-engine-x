import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createWriter, type Writer } from '../../src/data/writer';
import { afterUnclear } from '../../src/domain/grammar/unclear';
import { allSeedTasks } from '../../src/domain/grammar/tasks';
import type { GrammarAnswer } from '../../src/domain/learn/types';
import { createMemoryDb, type MemoryDbHandle } from '../../src/platform/dev/memoryDb';

// Offensive O4, Nachprüfung learning-scientist B2: eigener Fehlersatz im Grammatik-Schritt. „Verstehe ich nicht“ und falsch zählt nicht;
// mit der ganzen Regel oder erst im zweiten Versuch richtig hebt die Box nicht (sonst wäre der Fehler mit Hilfe „erledigt“).
const holder = vi.hoisted(() => ({ writer: null as Writer | null }));
vi.mock('../../src/data', () => ({ getWriter: () => holder.writer }));
const persist = await import('../../src/features/progress/persist');

const T = 1_790_000_000_000;
const task = { ...allSeedTasks().find((t) => t.type === 'gap' && t.pat)!, rep: 'r1' };
const base: GrammarAnswer = { kind: 'g', t: T, day: '2026-09-21', lang: 'de', ctx: 'duty', task, given: 'x', dontKnow: false, verdict: 'correct', grade: 3, ms: 5000, help: { level: 0 }, judged: 'local' };
let h: MemoryDbHandle;
beforeEach(() => {
  persist.resetPersistForTests();
  h = createMemoryDb({ seed: { 'app/profile': { days: {}, answers: 0, gAnswers: 0, xp: 0 }, 'app/repair': { items: [{ id: 'r1', wrong: 'I has it.', right: 'I have it.', why: 'x', src: 'lesson', t: 1, box: 2, due: 2, done: false, last: 3 }] } } });
  holder.writer = createWriter(h.db);
});
afterEach(() => {
  holder.writer = null;
});
const item = () => (h.dump()['app/repair'] as { items: Array<{ box: number; done: boolean; due: number }> }).items[0]!;

it('nicht verstanden und falsch: Satz unverändert, kein Zähler', async () => {
  await persist.learnRecorder.grammar(afterUnclear({ ...base, verdict: 'wrong', grade: 1 }));
  await persist.flush();
  expect(item()).toMatchObject({ box: 2, done: false, due: 2 });
  expect((h.dump()['app/profile'] as { gAnswers: number }).gAnswers).toBe(0);
});
it('mit der ganzen Regel oder im zweiten Versuch richtig: Box bleibt, morgen wieder', async () => {
  await persist.learnRecorder.grammar(afterUnclear(base));
  expect(item()).toMatchObject({ box: 2, done: false });
  expect(item().due).toBeGreaterThan(T);
  await persist.learnRecorder.grammar({ ...base, t: T + 1, firstWrong: 'zz' });
  expect(item()).toMatchObject({ box: 2, done: false });
});
it('ohne Hilfe richtig: Box steigt, Satz erledigt', async () => {
  await persist.learnRecorder.grammar(base);
  expect(item()).toMatchObject({ box: 3, done: true });
});
