import { describe, expect, it } from 'vitest';
import { toUSText } from '../../../src/domain/text/british';
import { SENSE_GROUPS } from '../../../src/modules/vocab/content/senseGroups';
import { coreDe, groupsOf, phraseKey, sameSense, sensePhrases, swapsOf } from '../../../src/modules/vocab/domain/senseGroup';
import { LESSON } from './alikeWorld';

// Sinngruppen (Emrah 26.12.2026: „warum so viele Wörter mit ähnlichem Sinn?“): welche Karten gelten als bedeutungsähnlich, welche nicht.

const c = (head: string, de: string) => ({ head, de });
const card = (head: string) => c(head, LESSON.find((x) => x[0] === head)![1]);

describe('gleiche Sinngruppe', () => {
  it('gemeinsame deutsche Bedeutung oder gemeinsamer Wortkern', () => {
    expect(sameSense(c('variance', 'Abweichung'), c('deviation', 'Abweichung, Differenz'))).toBe(true);
    expect(sameSense(c('deadline', 'Frist'), c('time limits', 'Fristen'))).toBe(true);
    expect(sameSense(c('approval', 'Genehmigung'), c('to approve', 'etwas genehmigen'))).toBe(true);
    expect(sameSense(c('x', 'letzten Endes'), c('y', 'letztendlich'))).toBe(true);
    expect(sameSense(c('x', 'Alles in allem'), c('y', 'unterm Strich'))).toBe(true);
    expect(sameSense(c('invoice', 'Rechnung'), c('warranty', 'Garantie'))).toBe(false);
    // Gleiches Nomen, andere Handlung.
    expect(sameSense(c('cut costs', 'Kosten senken'), c('bear the cost', 'die Kosten tragen'))).toBe(false);
  });
  it('die Unterrichtsliste zerfällt in sechs Gruppen', () => {
    const g = Object.fromEntries(LESSON.map(([h, de]) => [h, groupsOf(h, de)]));
    expect(g).toEqual({
      'all things considered': ['sumup'],
      'at the end of the day': ['sumup'],
      "doesn't necessarily mean": ['hedge'],
      'from my perspective': ['opinion'],
      'having said that': ['contrast'],
      "I'm inclined to believe that": ['opinion'],
      'I tend to think that': ['opinion'],
      'if you ask me': ['opinion'],
      'on balance': ['sumup'],
      'taking everything into account': ['sumup'],
      'that being said': ['contrast'],
      "that's largely because": ['reason'],
      ultimately: ['sumup'],
      'what makes me say that is': ['reason'],
      'worth considering': ['weigh'],
    });
  });
  it('„…, dass“ und „…, weil“ sind keine gemeinsame Bedeutung', () => {
    expect(sensePhrases('Ich neige zu der Ansicht, dass')).toEqual(['ich neige zu der ansicht']);
    expect(sensePhrases('Umfang, Rahmen; Spielraum')).toEqual(['umfang', 'rahmen', 'spielraum']);
    expect(sameSense(card('I tend to think that'), c('make sure that', 'sicherstellen, dass'))).toBe(false);
    expect(sameSense(c('I doubt that', 'ich bezweifle, dass'), c("chances are that", 'gut möglich, dass'))).toBe(false);
  });
  it('ein einzelnes englisches Wort zählt nur mit passender deutscher Bedeutung', () => {
    expect(groupsOf('since', 'weil, da')).toEqual(['reason']);
    expect(groupsOf('since', 'seit')).toEqual([]);
    expect(groupsOf('still', 'immer noch')).toEqual([]);
    expect(swapsOf('besides', 'außerdem')).not.toEqual([]);
    expect(swapsOf('besides', 'neben')[0]?.group).not.toBe('contrast');
  });
  it('Schreibweise: Kurzform, „to“ am Anfang, „…“, fehlendes „that“', () => {
    expect(phraseKey("I'm inclined to believe that …")).toBe('i am inclined to believe that');
    expect(groupsOf('I am inclined to believe', 'ich glaube eher')).toEqual(['opinion']);
    expect(groupsOf('To sum up,', 'um es zusammenzufassen')).toEqual(['sumup']);
    expect(coreDe('hinweisen auf')).toBe(coreDe('hinweisen'));
  });
});

describe('gepflegte Liste', () => {
  const swaps = SENSE_GROUPS.flatMap((g) => (g.swap ?? []).map((s) => ({ id: g.id, list: s.en.split('|') })));
  it('Kennungen einmalig, jede austauschbare Wendung steht in genau einer Liste', () => {
    expect(new Set(SENSE_GROUPS.map((g) => g.id)).size).toBe(SENSE_GROUPS.length);
    const seen = new Map<string, string>();
    for (const [i, s] of swaps.entries()) {
      expect(s.list.length, s.list[0]).toBeGreaterThan(1);
      for (const k of new Set(s.list.map(phraseKey))) {
        expect(seen.get(k), `${k} steht in ${seen.get(k)} und ${s.id}`).toBeUndefined();
        seen.set(k, `${s.id}#${i}`);
      }
    }
  });
  it('US-Schreibweise, keine leeren oder doppelten Einträge', () => {
    for (const g of SENSE_GROUPS) {
      for (const l of [g.en ?? null, g.de, ...(g.swap ?? []).map((s) => s.en)].filter((x) => x !== null)) {
        const parts = l.split('|');
        expect(parts.every((p) => p.trim() === p && p.length > 0), g.id).toBe(true);
        expect(new Set(parts).size, `${g.id}: ${parts.filter((p, i) => parts.indexOf(p) !== i).join(', ')}`).toBe(parts.length);
      }
      const en = [g.en ?? '', ...(g.swap ?? []).map((s) => s.en)].join('|');
      expect(toUSText(en), g.id).toBe(en);
    }
  });
});
