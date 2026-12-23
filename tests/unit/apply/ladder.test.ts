import { describe, expect, it } from 'vitest';
import { helpedAnswer } from '../../../src/domain/learn/right';
import { ladderNext, ladderOf, ladderPatch, ladderStep, ladderTask, type LadderState } from '../../../src/domain/apply/ladder';
import { patternById, patternsOf, topicsWithPatterns } from '../../../src/domain/grammar/patterns';
import { easierTask } from '../../../src/domain/grammar/easier';
import { grammarWrite } from '../../../src/domain/grammar/write';
import { afterEasier, afterUnclear, isUnclear, unclearPatch } from '../../../src/domain/grammar/unclear';
import { allSeedTasks } from '../../../src/domain/grammar/tasks';
import type { GrammarAnswer } from '../../../src/domain/learn/types';

const D = '2026-12-23';
const st = (s: LadderState['s'], k = 0, w = 0): LadderState => ({ s, k, w, d: D });

describe('Anwenden: Stufen statt Sprung', () => {
  it('Einstieg aus dem Grammatik-Stand: neu → ansehen, einmal richtig → ergänzen, gut geübt → umbauen, frei benutzt → eigener Satz', () => {
    expect(ladderOf(null, 'cp.pp', D).s).toBe(1);
    expect(ladderOf({ n: 3, pats: { 'cp.pp': { n: 0, c: 0 } } }, 'cp.pp', D).s).toBe(1);
    // Emrahs Stand am 23.12.2026: 3 Antworten, 2 richtig – vorher sofort „eigener Satz“ (abgebrochen).
    expect(ladderOf({ pats: { 'cp.pp': { n: 3, c: 2 } } }, 'cp.pp', D).s).toBe(2);
    expect(ladderOf({ pats: { 'cp.pp': { n: 5, c: 4 } } }, 'cp.pp', D).s).toBe(3);
    expect(ladderOf({ pats: { 'cp.pp': { n: 5, c: 4 } }, fu: { 'cp.pp': { n: 1, d: D } } }, 'cp.pp', D).s).toBe(4);
  });

  it('steigt erst nach zwei sauberen Antworten, geht bei zwei Fehlern eine Stufe zurück; Hilfe bewegt nichts', () => {
    const one = ladderStep(st(2), 'clean', D);
    expect(one).toMatchObject({ s: 2, k: 1 });
    expect(ladderStep(one, 'helped', D)).toMatchObject({ s: 2, k: 1 });
    expect(ladderStep(one, 'clean', D)).toMatchObject({ s: 3, k: 0 });
    const miss = ladderStep(st(4), 'wrong', D);
    expect(miss).toMatchObject({ s: 4, w: 1 });
    expect(ladderStep(miss, 'wrong', D)).toMatchObject({ s: 3, w: 0 });
    expect(ladderStep(miss, 'clean', D)).toMatchObject({ s: 4, w: 0 });
    expect(ladderStep(st(1), 'seen', D).s).toBe(2);
    expect(ladderStep(st(2, 0, 1), 'wrong', D).s).toBe(1);
  });

  it('„Verstehe ich nicht“: höchstens Stufe 2; ein später in der Grammatik nicht verstandenes Muster beginnt beim Ansehen', () => {
    expect(ladderStep(st(4), 'unclear', D).s).toBe(2);
    expect(ladderStep(st(2), 'unclear', D).s).toBe(1);
    expect(ladderOf({ ap: { 'cp.pp': { s: 4, k: 0, w: 0, d: '2026-12-20' } }, nu: { 'cp.pp': { n: 1, d: '2026-12-22' } } }, 'cp.pp', D).s).toBe(1);
    expect(ladderOf({ ap: { 'cp.pp': { s: 3, k: 0, w: 0, d: D } }, nu: { 'cp.pp': { n: 1, d: '2026-12-22' } } }, 'cp.pp', D).s).toBe(3);
  });

  it('„Verstehe ich nicht“ rechnet von der gespeicherten Stufe, auch wenn der Vermerk schon geschrieben ist', () => {
    const cur = { ap: { 'cp.pp': { s: 4, k: 0, w: 0, d: '2026-12-22' } }, nu: { 'cp.pp': { n: 1, d: D } } };
    expect(ladderPatch(cur, 'cp.pp', 'unclear', D)!.ap['cp.pp']!.s).toBe(2);
  });

  it('Speicherform nur ergänzend: ein Feld, nie in Unerwartetes, nie ohne Dokument', () => {
    expect(ladderPatch(null, 'cp.pp', 'clean', D)).toBeNull();
    expect(ladderPatch({ ap: 'x' }, 'cp.pp', 'clean', D)).toBeNull();
    expect(ladderPatch({ ap: { 'cp.pp': { s: 9 } } }, 'cp.pp', 'clean', D)).toBeNull();
    expect(ladderPatch({ pats: { 'cp.pp': { n: 3, c: 2 } } }, 'cp.pp', 'clean', D)).toEqual({ ap: { 'cp.pp': { s: 2, k: 1, w: 0, d: D } } });
  });

  it('für fast jedes Muster gibt es eine Aufgabe zum Ergänzen; Aufgaben gehören zum Muster', () => {
    const ids = topicsWithPatterns().flatMap((t) => patternsOf(t)!.patterns.map((p) => p.id));
    const none = { 2: [] as string[], 3: [] as string[] };
    for (const id of ids)
      for (const s of [2, 3] as const) {
        const t = ladderTask(id, s, { day: D });
        if (!t) none[s].push(id);
        else {
          expect(t.topic).toBe(patternById(id)!.topic);
          expect(ladderTask(id, s, { day: D })!.key).toBe(t.key);
        }
      }
    expect(none[2], `ohne Lücke: ${none[2].join(' ')}`).toHaveLength(0);
    expect(none[3].length, `ohne Umformung: ${none[3].join(' ')}`).toBeLessThan(25);
  });
});

describe('Nahtstellen (23.12.2026): Umbauen ohne Wiederholung, Vorrat leer, zwei Tabs', () => {
  const ids = topicsWithPatterns().flatMap((t) => patternsOf(t)!.patterns.map((p) => p.id));
  /** Vorgegebener Satz einer Umformung, ohne Lücke und Pfeil. */
  const lead = (t: { prompt: string; x?: unknown }): string => ((t.x as { from?: string } | undefined)?.from ?? t.prompt.split('→')[0] ?? '').trim();

  it('zwei Karten „Umbauen“ in Folge: nie derselbe Satz erst mit Bausteinen, dann zum Tippen', () => {
    let tiles = 0;
    for (const id of ids) {
      const a = ladderTask(id, 3, { day: D, first: true });
      if (!a) continue;
      const b = ladderTask(id, 3, { day: D, avoid: new Set([a.key]) });
      if (a.ease === 'tiles') tiles++;
      if (b) expect(lead(b), id).not.toBe(lead(a));
    }
    expect(tiles).toBeGreaterThan(100);
  });

  it('Vorrat der Stufe aufgebraucht: „reicht für heute“ statt sofort eigener Satz; ohne jede Aufgabe entfällt die Stufe', () => {
    for (const id of ids) {
      const used = new Set<string>();
      let steps = 0;
      while (ladderNext(id, 3, { day: D, steps, used }) === 'card') {
        used.add(ladderTask(id, 3, { day: D, avoid: used, first: steps === 0 })!.key);
        steps++;
      }
      expect(ladderNext(id, 3, { day: D, steps, used }), id).toBe(steps ? 'enough' : 'own');
    }
    expect(ladderNext('cp.pp', 1, { day: D, steps: 0, used: new Set() })).toBe('look');
    expect(ladderNext('cp.pp', 4, { day: D, steps: 0, used: new Set() })).toBe('own');
  });

  it('nie über Tage in „Umbauen“ fest: am nächsten Tag gibt es wieder Karten; richtig gelöst ist jedes Muster nach höchstens zwei Tagen beim eigenen Satz', () => {
    for (const id of ids) {
      let lad = st(3);
      for (const day of ['2026-12-23', '2026-12-24']) {
        const used = new Set<string>();
        let steps = 0;
        // Neuer Tag: `used` ist leer, nie gleich „reicht für heute“.
        expect(ladderNext(id, lad.s, { day, steps, used }), id).not.toBe('enough');
        while (lad.s === 3 && ladderNext(id, 3, { day, steps, used }) === 'card') {
          used.add(ladderTask(id, 3, { day, avoid: used, first: steps === 0 && lad.k === 0 })!.key);
          steps++;
          lad = ladderStep(lad, 'clean', day);
        }
      }
      expect(ladderNext(id, lad.s, { day: '2026-12-25', steps: 0, used: new Set() }), id).toBe('own');
    }
  });

  it('dieselbe Abgabe bewegt die Stufe nur einmal (zweiter Tab, Nachbuchen); die Marke überlebt Karten dazwischen', () => {
    const doc = { pats: { 'cp.pp': { n: 3, c: 2 } } };
    const one = ladderPatch(doc, 'cp.pp', 'clean', D, 1000)!;
    expect(one).toEqual({ ap: { 'cp.pp': { s: 2, k: 1, w: 0, d: D, t: 1000 } } });
    expect(ladderPatch({ ...doc, ...one }, 'cp.pp', 'clean', D, 1000)).toBeNull();
    const card = ladderPatch({ ...doc, ...one }, 'cp.pp', 'helped', D)!;
    expect(card.ap['cp.pp']).toMatchObject({ k: 1, t: 1000 });
    expect(ladderPatch({ ...doc, ...card }, 'cp.pp', 'clean', D, 1000)).toBeNull();
    expect(ladderPatch({ ...doc, ...card }, 'cp.pp', 'clean', D, 2000)!.ap['cp.pp']).toMatchObject({ s: 3, t: 2000 });
    // Ältere Einträge ohne Marke und Unlesbares stören nicht.
    expect(ladderPatch({ ap: { 'cp.pp': { s: 2, k: 0, w: 0, d: D, t: 'x' } } }, 'cp.pp', 'clean', D)!.ap['cp.pp']).toEqual({ s: 2, k: 1, w: 0, d: D });
  });
});

describe('„Verstehe ich nicht“', () => {
  it('leichtere Aufgabe: dasselbe Muster, leichtere Form', () => {
    const hard = allSeedTasks().filter((t) => t.type === 'kwt' || t.type === 'find');
    const easy = hard.slice(0, 200).map((t) => [t, easierTask(t, { profile: 'touch' })] as const);
    const got = easy.filter(([, e]) => e);
    expect(got.length / easy.length).toBeGreaterThan(0.95);
    for (const [t, e] of got) {
      expect(e!.topic).toBe(t.topic);
      expect(['mc', 'meaning', 'gap', 'find']).toContain(e!.type);
    }
  });

  it('zählt nie als „ohne Hilfe“ und nie als Fehler', () => {
    const a = { kind: 'g', help: { level: 0 }, grade: 4, verdict: 'correct' } as unknown as GrammarAnswer;
    expect(afterUnclear(a)).toMatchObject({ help: { level: 2 }, grade: 2 });
    expect(afterUnclear(a).aside).toBeUndefined();
    expect(afterUnclear({ ...a, verdict: 'wrong', grade: 1 })).toMatchObject({ aside: true, lost: true, help: { level: 2 } });
    // Fehlversuch vor dem Knopf: zählt ebenfalls nicht mehr (Nachprüfung learning-scientist B1).
    expect(afterUnclear({ ...a, firstWrong: 'zzz' }).firstWrong).toBeUndefined();
    // Sichtbare Stütze zählt als Hilfe, auch am Rundenende (B3).
    expect(helpedAnswer({ ...a, sup: true })).toBe(true);
    expect(helpedAnswer(a)).toBe(false);
    // Leichtere Aufgabe direkt danach: richtig nur mit Hilfe (kein Aufstieg).
    expect(afterEasier(a).help.level).toBe(1);
  });

  it('Buchung: kein BKT-Schritt, kein Fehlersatz, fälliger Fehlersatz bleibt, Einführung bleibt offen', () => {
    const task = allSeedTasks().find((t) => t.topic === 'c1-participle' && t.type === 'gap' && t.pat)!;
    const a = afterUnclear({ kind: 'g', t: 1_790_000_000_000, day: D, lang: 'de', ctx: 'duty', task: { ...task, fo: 1 }, given: 'zzz', dontKnow: false, verdict: 'wrong', grade: 1, ms: 5000, help: { level: 0 }, judged: 'local' });
    const w = grammarWrite(undefined, a);
    if (w.kind !== 'create') throw new Error(w.kind);
    expect(w.doc.errors ?? []).toEqual([]);
    // Nur Muster des Einführungsschritts gelten als eingeführt, keins als geübt (vorher: alle).
    const pats = w.doc.pats as Record<string, { n: number; i?: string }>;
    expect(pats[task.pat!]).toMatchObject({ n: 0, i: D });
    expect(Object.keys(pats).length).toBeLessThanOrEqual(2);
    const err = { t: 5, q: task.prompt, ans: task.answer, given: 'x', box: 1, due: 6, pat: task.pat };
    const cur = { ...w.doc, last: 7, errors: [err] };
    const w2 = grammarWrite(cur, { ...a, t: a.t + 1, task: { ...task, errorT: 5, src: 'review' } });
    if (w2.kind !== 'update') throw new Error(w2.kind);
    expect(w2.patch.errors).toBeUndefined();
  });

  it('Merker je Muster und Lerntag einmal, 21 Tage wirksam', () => {
    const p = unclearPatch({}, 'cp.pp', D);
    expect(p).toEqual({ nu: { 'cp.pp': { n: 1, d: D } } });
    expect(unclearPatch(p, 'cp.pp', D)).toBeNull();
    expect(isUnclear(p, 'cp.pp', '2027-01-10')).toBe(true);
    expect(isUnclear(p, 'cp.pp', '2027-01-20')).toBe(false);
  });
});
