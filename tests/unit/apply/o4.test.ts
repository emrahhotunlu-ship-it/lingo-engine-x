import { describe, expect, it } from 'vitest';
import { bridgeAskVars, frameTask, unfinished } from '../../../src/modules/apply/domain/bridgeResult';
import type { BridgeTarget } from '../../../src/domain/apply/bridge';
import { patternById, patternsOf, topicsWithPatterns } from '../../../src/domain/grammar/patterns';
import { termsIn } from '../../../src/domain/grammar/terms';
import { bridgeFrames } from '../../../src/content/apply/frames';
import { applyBridge } from '../../../src/prompts/applyBridge';
import { applyBridgeGoal, goalOk, type BridgeGoalVars } from '../../../src/prompts/applyBridgeGoal';
import { topicName } from '../../../src/features/grammar/topicUi';
import { readPartial } from '../../../src/ai/partial';

const pat = patternById('cp.pp')!;
const target = (frame: BridgeTarget['frame'] = null): BridgeTarget => ({ slot: 1, word: { key: 'vocab/narrow', path: 'vocab/narrow', head: 'narrow', word: 'narrow', de: 'eng', kind: 'w', lv: 6, example: null, own: 0, intro: null, practiced: null }, pat: 'cp.pp', topic: 'c1-participle', frame, whyWord: 'sits', whyPat: 'known' });

describe('Aufgabe vom Sinn her', () => {
  it('jede Anwenden-Aufgabe nennt eine Aussage; Situation und Aussage kommen ohne Fachwort aus', () => {
    for (const topic of topicsWithPatterns())
      for (const p of patternsOf(topic)!.patterns) {
        const frames = bridgeFrames().get(p.id) ?? [null];
        for (const f of frames)
          for (const l of ['de', 'en'] as const) {
            const x = frameTask({ ...target(f), pat: p.id }, patternById(p.id)!, l);
            expect(x.say, p.id).toBeTruthy();
            expect(termsIn(`${x.sit} ${x.say}`, l).map((h) => h.id), `${p.id}: ${x.sit}`).toEqual([]);
          }
      }
  });

  it('Claudes Prüfung bekommt genau die gezeigte Aufgabe; ohne Satzanfang keine leere Zeile', () => {
    const v = bridgeAskVars(target(), pat, 'A sentence.', 'de', undefined, { sit: 'Ein Kunde fragt.', say: 'Sag ihm, dass …', starter: null, src: 'claude' });
    expect(v.situation).toBe('Ein Kunde fragt. Sag ihm, dass …');
    expect(v.starter).toBeUndefined();
    expect(applyBridge.build(v)).toContain('Plain language');
  });

  it('unbrauchbare Situationen (Fachwort, Übungswort verraten, falsche Sprache) fallen weg', () => {
    const items = [{ id: 's0', word: 'narrow', meaning: 'eng', pat: { say: 'x', form: 'y', example: 'z' } }];
    const ok = { id: 's0', sit: 'Dein Lieferant erklärt eine Verspätung am Hafen.', say: 'Sag ihm, dass das Schiff durch eine enge Einfahrt gelotst wurde und deshalb zu spät kam.' };
    expect(goalOk(ok, items[0]!, 'de')).toBe(true);
    expect(goalOk({ ...ok, say: 'Sag es im Passiv: Das Schiff wurde gelotst.' }, items[0]!, 'de')).toBe(false);
    expect(goalOk({ ...ok, say: 'Sag ihm, dass die Einfahrt sehr narrow war.' }, items[0]!, 'de')).toBe(false);
    expect(goalOk({ ...ok, sit: 'Your supplier explains a delay.', say: 'Tell him that the ship was guided through the harbor.' }, items[0]!, 'de')).toBe(false);
    const vars: BridgeGoalVars = { items, uiLang: 'de' };
    expect(applyBridgeGoal.schema(vars).parse({ goals: [ok, { id: 'fremd', sit: 'a', say: 'b' }] }).goals).toEqual([ok]);
  });

  it('abgebrochener Satz wird vor der Prüfung bemerkt (echter Fall vom 23.12.2026)', () => {
    expect(unfinished('Our cloud is very secure. We')).toBe(true);
    expect(unfinished('We need')).toBe(true);
    expect(unfinished('Our cloud is very secure. We host it in Germany')).toBe(false);
    expect(unfinished('Hosted in Germany, our cloud is secure.')).toBe(false);
  });

  it('Urteil zuerst: Wort und Muster sind lesbar, bevor Erklärung und Profi-Fassung fertig sind', () => {
    const raw = '{"word":{"v":"ok","err":null,"at":"narrow","why":"passt"},"pat":{"v":"wrong","at":"x","why":"weil"},"extra":null,"fixed":"The har';
    expect(readPartial(raw)).toMatchObject({ word: { v: 'ok' }, pat: { v: 'wrong' } });
  });

  it('Themennamen ohne Fachwort', () => {
    for (const t of topicsWithPatterns()) for (const l of ['de', 'en'] as const) expect(termsIn(topicName(t, l), l).map((h) => h.id), topicName(t, l)).toEqual([]);
  });
});
