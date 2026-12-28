import { describe, expect, it } from 'vitest';
import { forFocus, isRetiredDuty, retireDuties } from '../../src/domain/plan/retire';
import { unitGrammarArgs } from '../../src/domain/unit/plan';
import type { DutyId, StoredPlan } from '../../src/domain/plan/types';

describe('retireDuties', () => {
  it('trennt entfallene Pflichtpunkte von den weiter geltenden', () => {
    const duty: DutyId[] = ['review', 'lesson', 'ch:u-in', 'ch:u-task', 'ch:u-focus', 'ch:u-again', 'ch:say'];
    expect(retireDuties(duty)).toEqual({ kept: ['review', 'ch:u-task', 'ch:u-focus', 'ch:u-again'], retired: ['lesson', 'ch:u-in', 'ch:say'] });
  });

  it('lässt einen Plan ohne entfallene Punkte unverändert', () => {
    const duty: DutyId[] = ['review', 'ch:u-focus', 'ch:u-task'];
    expect(retireDuties(duty)).toEqual({ kept: duty, retired: [] });
  });

  it('kennt Wiederholen, Grammatik, Satzbau und Fehler korrigieren als weiter geltend', () => {
    for (const d of ['review', 'ch:u-focus', 'ch:u-task', 'ch:u-again', 'ch:u-check', 'ch:gram', 'ch:cloze', 'ch:order'] as DutyId[]) expect(isRetiredDuty(d)).toBe(false);
  });

  it('ändert die Eingabe nicht', () => {
    const duty: DutyId[] = ['lesson', 'review'];
    retireDuties(duty);
    expect(duty).toEqual(['lesson', 'review']);
  });
});

describe('Tagesweg von heute, noch mit Schritt 3 gespeichert (Emrah 28.12.2026: Anwenden ist freiwillig)', () => {
  const plan = (kind: string, duty: DutyId, tw?: 1): StoredPlan => ({
    d: '2026-12-29', ids: [], why: [], v: 1, duty: ['review', 'ch:u-focus', duty], goal: { review: 12 }, lesson: null, at: 1,
    u: { v: 1, shape: 'full', goalMin: 30, theme: '', min: 30, b: [[1, 'review', 21], [2, 'grammar', 6], [3, kind, 3]], ...(tw ? { tw } : {}) },
  });
  it('zeigt nur noch Wörter und Grammatik, auch sonntags mit Wochen-Check; der gespeicherte Plan bleibt, wie er ist', () => {
    for (const [kind, duty] of [['task.apply', 'ch:u-task'], ['task.check', 'ch:u-check']] as [string, DutyId][]) {
      const p = plan(kind, duty, 1);
      const v = forFocus(p);
      expect(v.duty).toEqual(['review', 'ch:u-focus']);
      expect(v.u?.b.map(([, k]) => k)).toEqual(['review', 'grammar']);
      expect(v.u?.min).toBe(27);
      expect(p.duty).toHaveLength(3);
    }
  });
  it('die Grammatik-Runde aus dem Reiter hat dieselbe Größe wie auf der Tageskarte (30 Minuten → 6 Min. → 5 Aufgaben)', () => {
    expect(unitGrammarArgs(plan('task.apply', 'ch:u-task', 1)).n).toBe(5);
  });
  it('ältere Pläne ohne Tagesweg behalten ihren Wochen-Check', () => {
    const p = plan('task.check', 'ch:u-check');
    expect(forFocus(p)).toBe(p);
  });
});
