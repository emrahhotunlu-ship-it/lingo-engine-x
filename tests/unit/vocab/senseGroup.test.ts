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
    expect(swapsOf('consequently', 'folglich').lists.length).toBeGreaterThan(0);
    expect(swapsOf('ultimately', 'endgültig').lists).toEqual([]);
    expect(swapsOf('at the end of the day', 'am Ende des Tages').lists).toEqual([]);
  });
  it('was die Gegenlesung getrennt hat, sperrt sich nicht mehr gegenseitig', () => {
    const apart: [string, string, string, string][] = [
      ['please find attached', 'anbei', 'I apologize for', 'ich entschuldige mich für'],
      ['I look forward to hearing from you', 'ich freue mich auf Ihre Antwort', 'as discussed', 'wie besprochen'],
      ['would you mind', 'würde es Ihnen etwas ausmachen', 'as soon as possible', 'so bald wie möglich'],
      ['to some extent', 'bis zu einem gewissen Grad', 'strictly speaking', 'streng genommen'],
      ['to some extent', 'bis zu einem gewissen Grad', 'at first glance', 'auf den ersten Blick'],
      ['I completely agree', 'ich stimme völlig zu', 'we could live with', 'damit könnten wir leben'],
      ['by the way', 'übrigens', "let's park that", 'lassen Sie uns das zurückstellen'],
      ['for the time being', 'vorerst', 'preliminary', 'vorläufig'],
      ['in the long run', 'auf lange Sicht', 'on short notice', 'kurzfristig'],
      ['at the moment', 'derzeit', 'current', 'aktuell'],
      ['first of all', 'zunächst', 'upfront', 'vorab'],
      ['having said that', 'allerdings', 'simultaneously', 'gleichzeitig'],
      ['worth considering', 'bedenkenswert', 'accommodate', 'berücksichtigen'],
    ];
    for (const [a, da, b, db] of apart) expect(sameSense(c(a, da), c(b, db)), `${a} / ${b}`).toBe(false);
    expect(sameSense(c('take into account', 'berücksichtigen'), c('worth considering', 'bedenkenswert'))).toBe(true);
  });
  it('Schreibweise: Kurzform, „to“ am Anfang, „…“, fehlendes „that“', () => {
    expect(phraseKey("I'm inclined to believe that …")).toBe('i am inclined to believe that');
    // Zum Vergleichen bleibt „to“ stehen, nur beim Gruppieren zählt es nicht.
    expect(phraseKey('To begin with,')).toBe('to begin with');
    expect(groupsOf('I am inclined to believe', 'ich glaube eher')).toEqual(['opinion']);
    expect(groupsOf('To sum up,', 'um es zusammenzufassen')).toEqual(['sumup']);
    expect(coreDe('hinweisen auf')).toBe(coreDe('hinweisen'));
  });
});

describe('gepflegte Liste', () => {
  const lists = SENSE_GROUPS.flatMap((g) => (g.swap ?? []).map((l) => l.en.split('|')));
  it('Kennungen einmalig, jede Liste hat mindestens zwei Wendungen, „dass“-Listen enden alle auf „that“', () => {
    expect(new Set(SENSE_GROUPS.map((g) => g.id)).size).toBe(SENSE_GROUPS.length);
    for (const l of lists) expect(new Set(l.map(phraseKey)).size, l[0]).toBeGreaterThan(1);
    for (const g of SENSE_GROUPS) for (const l of g.swap ?? []) if (l.slot === 'clause') for (const en of l.en.split('|')) expect(en).toMatch(/ that$/);
  });
  it('Paare, die nie austauschbar sind (Gegenlesung 27.12.2026), stehen in keiner gemeinsamen Liste', () => {
    const NEVER: [string, string[]][] = [
      ['eventually', ['ultimately', 'finally']],
      ['after all', ['finally', 'eventually', 'ultimately', 'in the end']],
      ['actually', ['in fact', 'as a matter of fact']],
      ['by now', ['meanwhile', 'in the meantime']],
      ['besides', ['in addition', 'additionally', 'furthermore', 'moreover']],
      ['beyond that', ['in addition', 'additionally', 'furthermore', 'moreover']],
      ['on balance', ['overall', 'at the end of the day', 'ultimately']],
      ['as a result', ['for this reason', 'for that reason']],
      ['going forward', ['from now on']],
      ['so far', ['until now']],
      ['how about', ['what about']],
      ['roughly speaking', ['generally speaking', 'broadly speaking']],
      ['in the end', ['when it comes down to it', 'at the end of the day']],
      ['get back to', ['come back to', 'to come back to', 'to get back to']],
      ['rather than', ['instead of']],
      ['so that', ['in order that']],
      ['to be honest', ['frankly']],
    ];
    const keys = lists.map((l) => new Set(l.map(phraseKey)));
    for (const [a, others] of NEVER) for (const b of others) expect(keys.some((k) => k.has(phraseKey(a)) && k.has(phraseKey(b))), `${a} / ${b}`).toBe(false);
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
