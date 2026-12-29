import { describe, expect, it } from 'vitest';
import { checkAnswer, type Target } from '../../../src/modules/vocab/domain/check';
import { looseOf } from '../../../src/modules/vocab/domain/card';
import { usedIn } from '../../../src/modules/vocab/domain/used';
import { sameIrregularVerb, verbForms, verbTo } from '../../../src/modules/vocab/domain/wordForms';

// Verbformen (Wortliste bis B2+, 29.12.2026): unregelmäßige Verben des Alltags, Verdopplung, Vorsilben. „Grundform:Vergangenheit:Partizip“.

const IRREGULAR =
  'awake:awoke:awoken bear:bore:borne beat:beat:beaten bend:bent:bent bet:bet:bet bind:bound:bound bite:bit:bitten bleed:bled:bled breed:bred:bred burst:burst:burst cling:clung:clung creep:crept:crept dig:dug:dug dive:dove:dived feed:fed:fed flee:fled:fled fly:flew:flown grind:ground:ground hang:hung:hung kneel:knelt:knelt kneel:kneeled:kneeled lay:laid:laid lie:lied:lied quit:quit:quit rid:rid:rid seek:sought:sought sew:sewed:sewn shake:shook:shaken shed:shed:shed shoot:shot:shot slide:slid:slid sneak:snuck:snuck sneak:sneaked:sneaked speed:sped:sped spin:spun:spun split:split:split spread:spread:spread spring:sprang:sprung stick:stuck:stuck sting:stung:stung strike:struck:struck sweep:swept:swept swell:swelled:swollen swing:swung:swung weep:wept:wept wind:wound:wound wring:wrung:wrung spit:spit:spit spit:spat:spat stride:strode:stridden tread:trod:trodden knit:knit:knit weave:wove:woven wet:wet:wet babysit:babysat:babysat proofread:proofread:proofread overdo:overdid:overdone redo:redid:redone outgrow:outgrew:outgrown reset:reset:reset';
const REGULAR =
  'panic:panicked die:died tie:tied plead:pleaded sweat:sweated text:texted travel:traveled cancel:canceled kidnap:kidnapped program:programmed handicap:handicapped format:formatted unplug:unplugged overlap:overlapped eavesdrop:eavesdropped unwrap:unwrapped scan:scanned quiz:quizzed chat:chatted vomit:vomited offer:offered visit:visited render:rendered reckon:reckoned revel:reveled recover:recovered return:returned repeat:repeated relay:relayed refer:referred concur:concurred overlook:overlooked wither:withered renew:renewed upload:uploaded';

describe('Verbformen', () => {
  it('unregelmäßige Verben des Alltags, auch mit Vorsilbe', () => {
    const bad = IRREGULAR.split(' ').filter((x) => {
      const [b, p, q] = x.split(':') as [string, string, string];
      return !verbForms(b).past.includes(p) || !verbForms(b).pp.includes(q);
    });
    expect(bad).toEqual([]);
  });
  it('regelmäßige: Verdopplung nur, wo sie hingehört', () => {
    expect(REGULAR.split(' ').map((x) => `${x.split(':')[0]!}:${verbForms(x.split(':')[0]!).past.join('/')}`).join(' ')).toBe(REGULAR);
    expect(['reset', 'unplug', 'babysit', 'render', 'overlap'].flatMap((v) => verbForms(v).ing)).toEqual(['resetting', 'unplugging', 'babysitting', 'rendering', 'overlapping']);
    expect([sameIrregularVerb('overdo', 'overdid'), sameIrregularVerb('snuck', 'sneaks'), sameIrregularVerb('redo', 'reset')]).toEqual([true, true, false]);
  });
});

describe('„to“ am Anfang', () => {
  it('gehört zur festen Wendung oder ist das Infinitiv-Zeichen', () => {
    expect(['to begin with', 'to make matters worse', 'to some extent', 'to say the least', 'to make a long story short', 'to no avail', 'to be fair'].filter(verbTo)).toEqual([]);
    // Ohne Satz ist auch dieses „to“ nie Pflicht (Emrah 23.11.2026), in der Lücke steht es da.
    expect([looseOf('to make matters worse', null), looseOf('to be honest', null), looseOf('to adjust', null)]).toEqual([{ toFree: true }, {}, { toFree: true }]);
    expect(['to adjust', 'to make things up', 'to begin', 'to tell the truth'].filter(verbTo)).toHaveLength(4);
  });
});

describe('Komma in der Wendung', () => {
  const t = { answer: 'first come, first served', k: 'ch', pos: null, syn: ['first come, first serve'] } as unknown as Target;
  const d = { isWord: () => true, misspell: new Map<string, string>(), confusable: new Map<string, string[]>(), toUS: (x: string) => x };
  it('ist nie Pflicht, und das Wort wird im eigenen Satz erkannt', () => {
    expect(['first come, first served', 'first come first served', 'First come , first served.'].map((x) => checkAnswer(x, t, d).outcome)).toEqual(['ok', 'ok', 'ok']);
    expect(['first come, first serve', 'first come first serve', 'first come first save'].map((x) => checkAnswer(x, t, d).outcome === 'syn')).toEqual([true, true, false]);
    expect([usedIn('I had to pull myself together before the call.', 'pull yourself together', 'ch'), usedIn('They helped themselves to cake.', 'help yourself', 'ch')]).toEqual([true, true]);
    expect(usedIn('Seats are first come, first served.', 'first come, first served', 'ch')).toBe(true);
  });
});
