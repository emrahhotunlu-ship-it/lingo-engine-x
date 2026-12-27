import { describe, expect, it } from 'vitest';
import { dictLookup, isDictWord } from '../../../src/domain/lexicon/dict';
import { toUSText } from '../../../src/domain/text/british';
import { translate as tr } from '../../../src/i18n';
import { checkDict, teachOf } from '../../../src/modules/vocab/content';
import { bandOf } from '../../../src/modules/vocab/domain/band';
import { locateGap } from '../../../src/modules/vocab/domain/card';
import type { Check, CheckDict } from '../../../src/modules/vocab/domain/check';
import { cardOf, evaluate, partsDe } from '../../../src/modules/vocab/domain/flow';
import { applyAnswer } from '../../../src/modules/vocab/domain/planner';
import type { Task } from '../../../src/modules/vocab/domain/session';
import { fairCheck, type OwnCard, slotFits } from '../../../src/modules/vocab/domain/twin';
import { DEFAULT_CFG, type Lex } from '../../../src/modules/vocab/domain/types';
import { D, learned, T0, world } from './p2World';

// Fairness bei gleicher Bedeutung (Emrah 26.12.2026): Auf „Alles in allem“ passen mehrere seiner Karten. Mit den Fehlerfällen aus der Gegenlesung
// (english-teacher) und der Code-Prüfung vom 27.12.2026: falsches Englisch darf nie als „passt hier auch“ gelten. Echtes Wörterbuch, erfundene Karten.

type Own = { word: string; de: string; ex?: string; pos?: string; pair?: string };
const dict = checkDict(isDictWord, toUSText, (w) => dictLookup(w)?.senses ?? []);
/** Ohne Wörterbuch-Bedeutungen: nur die Regeln dieser Prüfung. */
const bareDict: CheckDict = { ...dict, senses: undefined };
const path = (w: string) => `vocab/${w.toLowerCase().replace(/[^a-z]+/g, '-')}`;
const lexOf = (r: Own): Lex => ({ ...learned(path(r.word), T0 - 10 * D), k: r.pos === 'phrasal verb' ? 'pv' : r.word.includes(' ') ? 'ch' : 'w', pair: r.pair ?? null });
const docOf = (r: Own) => ({ word: r.word, de: r.de, ex: r.ex ?? '', ...(r.pos ? { pos: r.pos } : {}) });

type Res = { before: Check; after: Check };
function check(r: Own, given: string, form: Task['form'], own: Own[] = [], d: CheckDict = dict): Res {
  const task: Task = { path: path(r.word), form, step: 0, intro: false, planned: true, why: 'due', sent: form === 'nosent' ? 'n' : 's', cue: form !== 'nosent' };
  const m = cardOf({ task, doc: docOf(r), lex: lexOf(r), teach: teachOf(r.word), nowMs: T0, sbGate: null })!;
  expect(m.mode, `${r.word}: ${r.ex ?? ''}`).toBe(form === 'nosent' ? 'nosent' : form === 'listen' ? 'listen' : 'gap');
  const before = evaluate(m, given, d);
  const cards = [r, ...own].map((o): OwnCard => ({ path: path(o.word), doc: docOf(o), lex: lexOf(o) }));
  return { before, after: fairCheck(m, given, before, { own: () => cards, dict: d }) };
}
/** Karte „Stichwort“ mit dem Satz `ex` (Lücke am Stichwort, markiert wie in den Inhalten); passende deutsche Bedeutung, damit die Gruppe stimmt. */
const inText = (word: string, de: string, ex: string, given: string): Res => check({ word, de, ex: ex.replace(new RegExp(word, 'i'), '[$&]') }, given, 'gap');
const rejected = (r: Res, what: string) => {
  // Eine Lehrer-Angabe `syn` fällt nur weg, wenn eine Ergänzung folgt, die allein zum gesuchten Ausdruck gehört; sonst bleibt das Urteil, wie es war.
  if (r.before.outcome === 'syn') expect(r.after, what).toEqual({ outcome: 'wrong' });
  else expect(r.after, what).toEqual(r.before);
  expect(r.after.outcome, what).not.toBe('syn');
};

const LIST: Own[] = [
  { word: 'all things considered', de: 'Alles in allem', ex: 'All things considered, the second offer is the better fit.' },
  { word: 'on balance', de: 'alles in allem / unterm Strich', ex: 'On balance, the second offer is the better fit.' },
  { word: 'at the end of the day', de: 'letzten Endes, unterm Strich', ex: 'At the end of the day, the client decides.' },
  { word: 'ultimately', de: 'letztendlich', ex: 'Ultimately, the client decides.', pos: 'adv' },
  { word: 'having said that', de: 'Allerdings / Trotzdem', ex: 'The offer is good. Having said that, the price is too high.' },
  { word: 'that being said', de: 'Nichtsdestotrotz / Dennoch', ex: 'The offer is good. That being said, the price is too high.' },
  { word: 'I tend to think that', de: 'Ich neige zu der Ansicht, dass', ex: 'I tend to think that the plan will work.' },
  { word: "I'm inclined to believe that", de: 'Ich bin geneigt zu glauben, dass', ex: "I'm inclined to believe that the plan will work." },
  { word: 'from my perspective', de: 'Aus meiner Sicht', ex: 'From my perspective, the plan will work.' },
  { word: 'if you ask me', de: 'Wenn du mich fragst / Meiner Meinung nach', ex: 'If you ask me, the plan will work.' },
];
const card = (w: string) => LIST.find((x) => x.word === w)!;

describe('gepflegte Liste: eine austauschbare Wendung ist kein Fehler', () => {
  it('mit und ohne Satz „Auch richtig“ (vorher: falsch)', () => {
    const PAIRS: [string, string][] = [
      ['all things considered', 'on balance'],
      ['on balance', 'all things considered'],
      ['having said that', 'that being said'],
      ['that being said', 'having said that'],
      ['I tend to think that', "I'm inclined to believe that"],
      ['I tend to think that', 'I am inclined to believe that'],
      ['from my perspective', 'in my view'],
      ['ultimately', 'at the end of the day'],
    ];
    for (const [w, g] of PAIRS)
      for (const f of ['gap', 'nosent'] as const) {
        const r = check(card(w), g, f, LIST);
        expect(['wrong', 'syn'], `${w} ← ${g} (${f}) vorher`).toContain(r.before.outcome);
        expect(r.after, `${w} ← ${g} (${f})`).toEqual({ outcome: 'syn', hit: g, note: 'swap' });
      }
  });
  it('auch am Satzende ohne Komma, in gebeugter Form und hinter „To“', () => {
    const ok = (word: string, de: string, ex: string, given: string) => expect(inText(word, de, ex, given).after, `${ex} ← ${given}`).toMatchObject({ outcome: 'syn', note: 'swap' });
    ok('for the time being', 'vorerst', "We'll keep both systems for the time being.", 'for now');
    ok('so far', 'bisher', "We've had no complaints so far.", 'to date');
    ok('in the long run', 'auf lange Sicht', 'This will pay off in the long run.', 'in the long term');
    ok('to some extent', 'bis zu einem gewissen Grad', 'I agree with you to some extent.', 'to a certain extent');
    ok('I completely agree', 'ich stimme völlig zu', 'I completely agree that we should wait.', 'I fully agree');
    ok('take into account', 'berücksichtigen', 'We are taking into account all the risks.', 'taking into consideration');
    ok('to take into account', 'berücksichtigen', 'We need to take into account all the risks.', 'to take into consideration');
    ok('to sum up', 'zusammenfassend', 'To sum up, we need more time.', 'to summarize');
    ok('feel free to contact me', 'melden Sie sich gern', 'Feel free to contact me if anything is unclear.', "please don't hesitate to reach out");
    ok('unlike', 'im Gegensatz zu', 'Unlike last year, the budget was approved early.', 'in contrast to');
  });
});

describe('im Satz gilt nur die Liste', () => {
  it('eine eigene Karte mit gleicher deutscher Bedeutung bleibt falsch', () => {
    const cases: [Own, Own][] = [
      [{ word: 'shortage', de: 'Mangel, Knappheit', pos: 'noun', ex: 'A shortage of skilled installers is delaying our projects.' }, { word: 'defect', de: 'Mangel, Defekt', pos: 'noun' }],
      [{ word: 'enforce', de: 'durchsetzen', pos: 'verb', ex: 'We will strictly enforce the new payment terms from January onward.' }, { word: 'prevail', de: 'sich durchsetzen', pos: 'verb' }],
      [{ word: 'remind', de: 'erinnern', pos: 'verb', ex: 'Please remind me of the deadline.' }, { word: 'remember', de: 'sich erinnern', pos: 'verb' }],
      [{ word: 'null', de: 'nichtig', pos: 'adjective', ex: 'The contract becomes null and void.' }, { word: 'void', de: 'nichtig', pos: 'adjective' }],
      [{ word: 'during', de: 'während', ex: 'During the meeting, nobody took notes.' }, { word: 'while', de: 'während', ex: 'While we waited, it rained.' }],
      [{ word: 'since', de: 'seit', ex: 'Since 2019, we have had one supplier.' }, { word: 'for', de: 'seit' }],
      [{ word: 'ultimately', de: 'letztendlich, schließlich', pos: 'adv', ex: 'The client ultimately decides.' }, { word: 'eventually', de: 'schließlich, letztendlich', pos: 'adv' }],
      [{ word: 'ultimately', de: 'letztendlich, schließlich', pos: 'adv', ex: 'Ultimately, what matters is trust.' }, { word: 'eventually', de: 'schließlich, letztendlich', pos: 'adv' }],
      [{ word: 'actually', de: 'eigentlich, tatsächlich', pos: 'adv', ex: 'Actually, could we move the call?' }, { word: 'in fact', de: 'tatsächlich' }],
      [{ word: 'by now', de: 'inzwischen', ex: 'By now, everyone has the link.' }, { word: 'meanwhile', de: 'inzwischen' }],
      [{ word: 'overall', de: 'insgesamt, unterm Strich', pos: 'adv', ex: 'Overall, revenue rose 12 percent.' }, { word: 'on balance', de: 'unterm Strich' }],
      [card('on balance'), card('at the end of the day')],
      [{ word: 'contrary', de: 'im Gegensatz zu', ex: 'Contrary to our forecast, sales went up.' }, { word: 'in contrast to', de: 'im Gegensatz zu', ex: 'In contrast to last year, we are on time.' }],
      [{ word: 'in contrast to', de: 'im Gegensatz zu', ex: 'In contrast to last year, we are on time.' }, { word: 'contrary', de: 'im Gegensatz zu', ex: 'Contrary to our forecast, sales went up.' }],
    ];
    for (const [a, b] of cases) rejected(check(a, b.word, 'gap', [b]), `${a.ex} ← ${b.word}`);
  });
  it('die Wendung passt nicht an diese Stelle oder der Anschluss stimmt nicht', () => {
    const cases: [string, string, string, string][] = [
      // Nach der Lücke geht der Satz ohne Komma weiter.
      ['in addition', 'außerdem', 'In addition to the training, we offer support.', 'furthermore'],
      ['besides', 'außerdem', 'Besides the price, the date matters.', 'moreover'],
      ['in contrast', 'im Gegensatz dazu', 'In contrast to last year, we are on time.', 'by contrast'],
      ['as a consequence', 'infolgedessen', 'As a consequence of the delay, we lost a week.', 'consequently'],
      ['as a result', 'infolgedessen', 'As a result of the delay, we lost a week.', 'consequently'],
      ['to sum up', 'zusammenfassend', 'To sum up the main points, we need more time.', 'in sum'],
      ['ultimately', 'letztendlich', 'The client ultimately decides.', 'at the end of the day'],
      // Fehlendes oder doppeltes „to“/„that“.
      ['to begin with', 'zunächst einmal', 'To begin with, we need a plan.', 'start with'],
      ['to a certain extent', 'bis zu einem gewissen Grad', 'To a certain extent, you are right.', 'some extent'],
      ['to a certain extent', 'bis zu einem gewissen Grad', 'To a certain extent, you are right.', 'a certain extent'],
      ['to the best of my knowledge', 'meines Wissens', 'To the best of my knowledge, it is signed.', 'my knowledge'],
      ['in other words', 'mit anderen Worten', 'In other words, we need a decision.', 'put it another way'],
      ['to sum up', 'zusammenfassend', 'To sum up, we need more time.', 'in summary'],
      ["what I'm hearing is", 'was ich höre, ist', "What I'm hearing is that integration matters.", "so what you're saying is that"],
      ['I tend to think that', 'Ich neige zu der Ansicht, dass', 'I tend to think that the plan will work.', "I'm inclined to believe"],
      ['there is a good chance', 'gut möglich, dass', 'There is a good chance of winning the contract.', 'chances are'],
      // Formeln, die nur am Satzanfang stehen.
      ['sorry for', 'ich entschuldige mich für', "We're sorry for the delay.", 'apologies for'],
      ['unlike', 'im Gegensatz zu', "This is unlike anything we've seen.", 'in contrast to'],
      ['as long as', 'solange', "Our rollout takes half as long as the competitor's.", 'so long as'],
      ['thank you for getting back to me', 'danke für die Rückmeldung', 'Thank you for getting back to me so quickly.', 'thanks for your reply'],
      // Zweite Bedeutung der Wendung.
      ['get back to', 'sich melden', "I'll get back to you by Friday.", 'come back to'],
      ['get back to', 'sich melden', "I'll get back to you by Friday.", 'coming back to'],
      ['due to', 'soll, geplant für', 'The module is due to launch in May.', 'because of'],
      ['at the end of the day', 'am Ende des Tages', 'At the end of the day, we send a status report.', 'in the final analysis'],
    ];
    for (const [w, de, ex, g] of cases) rejected(inText(w, de, ex, g), `${ex} ← ${g}`);
  });
  it('ähnlich, aber nicht austauschbar (Streichungen der Gegenlesung)', () => {
    const cases: [string, string, string, string][] = [
      ['in the end', 'letztendlich', 'In the end, we went with the smaller vendor.', 'when it comes down to it'],
      ['in the end', 'letztendlich', 'In the end, we went with the smaller vendor.', 'at the end of the day'],
      ['on the other hand', 'andererseits', "On the one hand, it's cheaper. On the other hand, it takes longer.", 'then again'],
      ['notwithstanding', 'trotz', 'Budget cuts notwithstanding, we hired two people.', 'despite'],
      ['to some extent', 'bis zu einem gewissen Grad', 'To some extent, the delay was caused by changes.', 'up to a point'],
      ['roughly speaking', 'grob gesagt', "Roughly speaking, that's 40 percent of revenue.", 'generally speaking'],
      ['in general', 'im Allgemeinen', 'In general, the mood is positive.', 'as a rule'],
      ['as a result', 'infolgedessen', 'As a result, the audit was completed two weeks early.', 'for this reason'],
      ['beyond that', 'darüber hinaus', "We can offer 5 percent. Beyond that, we'd need approval.", 'furthermore'],
      ['besides that', 'außerdem', 'The demo froze once. Besides that, all went well.', 'moreover'],
      ['first of all', 'zunächst einmal', 'First of all, thank you for joining.', 'for starters'],
      ["I'm on board with that", 'ich bin dafür', "It's not my first choice, but I'm on board with that.", "I'm all for it"],
      ['so that', 'sodass', 'The server went down, so that nobody could log in.', 'in order that'],
      ['rather than', 'anstatt', 'We should repair the machine rather than replace it.', 'instead of'],
      ['so far', 'bisher', "So far, we've had no complaints.", 'until now'],
      ['going forward', 'künftig', 'Going forward, we plan to expand into Spain.', 'from now on'],
      ['how about', 'wie wäre es mit', 'How about we meet on Friday?', 'what about'],
      ['to be honest', 'um ehrlich zu sein', "To be honest, I haven't looked at it yet.", 'frankly'],
      ['in my view', 'meiner Meinung nach', 'In my view, the terms are acceptable.', 'if you ask me'],
      ['most of the time', 'meistens', "Most of the time, I'm on the road.", 'in most cases'],
      ['after that', 'danach', 'After that, you can ask questions.', 'subsequently'],
      ['most of all', 'vor allem', 'Most of all, I enjoyed the workshop.', 'most importantly'],
      ['as it stands', 'so wie es derzeit aussieht', 'The draft, as it stands, is too vague.', 'as things stand'],
      ['likewise', 'ebenso', 'Likewise, it was nice to meet you.', 'similarly'],
    ];
    for (const [w, de, ex, g] of cases) rejected(inText(w, de, ex, g), `${ex} ← ${g}`);
  });
});

describe('Lehrer-Angaben `syn` bleiben gültig (Nachprüfung 27.12.2026, N1)', () => {
  it('auch mitten im Satz, am Satzende und nach einem Nebensatz', () => {
    const cases: [string, string, string, string][] = [
      ['please do not hesitate to contact me', 'zögern Sie nicht, mich zu kontaktieren', 'If you have any questions, please do not hesitate to contact me.', 'please feel free to contact me'],
      ['please find attached', 'anbei finden Sie', 'As discussed, please find attached the revised offer.', 'attached please find'],
      ['in contrast to', 'im Gegensatz zu', 'Sales went up, in contrast to last year.', 'unlike'],
      ['in any case', 'wie dem auch sei, jedenfalls', 'We will need written approval in any case.', 'anyway'],
      ['in all likelihood', 'aller Wahrscheinlichkeit nach', 'The go-live will in all likelihood slip into March.', 'in all probability'],
      ['in all likelihood', 'aller Wahrscheinlichkeit nach', "In all likelihood it won't snow today.", 'in all probability'],
      ['as a result', 'infolgedessen', 'Our train was delayed and as a result we missed the meeting.', 'consequently'],
      ['consequently', 'folglich', 'We consequently missed the audit date.', 'therefore'],
      ['consequently', 'als Konsequenz', 'The migration was delayed; consequently, we missed the audit date.', 'therefore'],
      ['nevertheless', 'trotzdem, dennoch', 'The project was nevertheless a success.', 'nonetheless'],
      ['in the meantime', 'in der Zwischenzeit', 'A lot has happened in the meantime.', 'meanwhile'],
    ];
    for (const [w, de, ex, g] of cases) {
      const r = inText(w, de, ex, g);
      expect(r.before.outcome, `${ex} ← ${g}`).toBe('syn');
      expect(r.after, `${ex} ← ${g}`).toEqual(r.before);
    }
  });
  it('fällt weg vor einer Ergänzung, die nur zum gesuchten Ausdruck gehört', () => {
    expect(inText('as a result', 'infolgedessen', 'As a result of the delay, we lost a week.', 'consequently')).toMatchObject({ before: { outcome: 'syn' }, after: { outcome: 'wrong' } });
  });
});

describe('ohne Satz: gleiche deutsche Bedeutung zählt, ehrlich benannt', () => {
  const free = (a: Own, b: Own, d: CheckDict = bareDict) => check(a, b.word, 'nosent', [b], d).after;
  it('nennt nur die gemeinsame Bedeutung', () => {
    expect(free(card('on balance'), card('at the end of the day'))).toEqual({ outcome: 'syn', hit: 'at the end of the day', note: 'own', de: 'unterm Strich' });
    expect(free({ word: 'shortage', de: 'Mangel, Knappheit', pos: 'noun' }, { word: 'defect', de: 'Mangel, Defekt', pos: 'noun' })).toMatchObject({ outcome: 'syn', de: 'Mangel' });
    // Wort nur aus dem Wörterbuch, keine eigene Karte.
    const small: CheckDict = { ...dict, senses: (w) => (w === 'robust' ? [{ pos: 'adj', de: 'robust, widerstandsfähig' }] : []) };
    expect(check({ word: 'sturdier', de: 'robuster', pos: 'adj' }, 'more robust', 'nosent', [], small).after).toMatchObject({ outcome: 'syn', note: 'dict', de: 'robuster' });
  });
  it('kleingeschriebene Bindewörter dürfen auf der Karte groß beginnen', () => {
    expect(free(card('that being said'), { word: 'all the same', de: 'dennoch, trotzdem' })).toMatchObject({ outcome: 'syn', de: 'Dennoch' });
  });
  it('groß geschrieben ohne Wortart ist kein Beleg für ein Nomen (Nachprüfung 27.12.2026, N2)', () => {
    const cases: [Own, string][] = [
      [{ word: 'postpone', de: 'Verschieben / Aufschieben' }, 'delay'],
      [{ word: 'enhance', de: 'Verbessern' }, 'improve'],
      [{ word: 'sufficient', de: 'Ausreichend' }, 'adequate'],
    ];
    for (const [a, g] of cases) expect(check(a, g, 'nosent').after, `${a.word} ← ${g}`).toMatchObject({ outcome: 'syn', note: 'dict' });
    // Dasselbe mit einer eigenen Karte statt des Wörterbuchs, mit und ohne Wortart.
    for (const pos of ['verb', undefined]) expect(free({ word: 'postpone', de: 'Verschieben / Aufschieben' }, { word: 'defer', de: 'aufschieben', ...(pos ? { pos } : {}) })).toMatchObject({ outcome: 'syn', de: 'Aufschieben' });
  });
  it('die angezeigte Bedeutung behält ihr Komma (N3)', () => {
    expect(partsDe('Es liegt auf der Hand, dass; offensichtlich, klar')).toEqual([
      { text: 'Es liegt auf der Hand, dass', key: 'es liegt auf der hand dass' },
      { text: 'offensichtlich', key: 'offensichtlich' },
      { text: 'klar', key: 'klar' },
    ]);
    expect(free({ word: "it's obvious that", de: 'Es liegt auf der Hand, dass' }, { word: 'it stands to reason that', de: 'es liegt auf der Hand, dass' })).toMatchObject({ outcome: 'syn', de: 'Es liegt auf der Hand, dass' });
  });
  it('„sich“, Nomen gegen Verb, null/void bleiben getrennt', () => {
    const cases: [Own, Own][] = [
      [{ word: 'enforce', de: 'durchsetzen', pos: 'verb' }, { word: 'prevail', de: 'sich durchsetzen', pos: 'verb' }],
      [{ word: 'remind', de: 'erinnern', pos: 'verb' }, { word: 'remember', de: 'sich erinnern', pos: 'verb' }],
      [{ word: 'bear in mind', de: 'bedenken, im Hinterkopf behalten' }, { word: 'reservation', de: 'Vorbehalt, Bedenken', pos: 'noun' }],
      [{ word: 'accommodate', de: 'entgegenkommen' }, { word: 'goodwill', de: 'Kulanz, Entgegenkommen', pos: 'noun' }],
      [{ word: 'leverage', de: 'nutzen' }, { word: 'payoff', de: 'Nutzen', pos: 'noun' }],
      [{ word: 'null', de: 'nichtig', pos: 'adj' }, { word: 'void', de: 'nichtig', pos: 'adj' }],
      [{ word: 'custom', de: 'Brauch, Sitte', pos: 'noun', pair: 'vocab/habit' }, { word: 'habit', de: 'Angewohnheit, Sitte', pos: 'noun' }],
    ];
    // Mit und ohne Wörterbuch.
    for (const [a, b] of cases) for (const d of [bareDict, dict]) expect(free(a, b, d).outcome, `${a.word} ← ${b.word}`).not.toBe('syn');
    expect(partsDe('sich durchsetzen; durchsetzen (Regeln)').map((p) => p.key)).toEqual(['sich durchsetzen', 'durchsetzen']);
  });
  it('das Warum: Liste „passt hier auch“, sonst „kann auch … heißen“', () => {
    const why = (c: Check, lang: 'de' | 'en') => {
      const before = lexOf(card('on balance'));
      const a = { t: T0, form: 'nosent' as const, outcome: c.outcome, hint: 0, ms: 5000, fk: 1500, sentence: null };
      const result = applyAnswer(before, a, { cfg: DEFAULT_CFG, path: 'vocab/x', planned: true, load: () => 0, siblings: new Set() });
      const w = bandOf({ check: c, given: 'x', answer: 'shortage', de: 'Mangel, Knappheit', pos: 'noun', teach: {}, lang, before, result, planned: true, t: T0, moreSentences: false })!.why;
      return w.kind === 'rule' ? tr(lang, w.key as 'vmWhySyn', w.vars) : '';
    };
    expect(why({ outcome: 'syn', hit: 'defect', note: 'own', de: 'Mangel' }, 'de')).toBe('defect kann auch „Mangel“ heißen. Geübt wird hier shortage.');
    expect(why({ outcome: 'syn', hit: 'defect', note: 'own', de: 'Mangel' }, 'en')).toBe("defect can also mean “Mangel.” The word you're practicing here is shortage.");
    expect(why({ outcome: 'syn', hit: 'on balance', note: 'swap' }, 'de')).toBe('on balance passt hier auch. Geübt wird aber shortage: Mangel, Knappheit.');
  });
});

describe('Fallen bleiben Fehler', () => {
  it('andere Sinngruppe, Tippfehler, Verwechslungspaar, andere Partikel', () => {
    for (const f of ['gap', 'nosent'] as const) {
      rejected(check(card('all things considered'), 'having said that', f, LIST), f);
      rejected(check(card('from my perspective'), "I'm inclined to believe that", f, LIST), f);
      rejected(check(card('all things considered'), 'on balence', f, LIST), f);
      const over: Own = { word: 'take over', de: 'übernehmen', pos: 'phrasal verb', ex: 'She will take over the project in May.' };
      rejected(check(over, 'take on', f, [{ word: 'take on', de: 'übernehmen', pos: 'phrasal verb' }]), f);
      const eco: Own = { word: 'economic', de: 'wirtschaftlich', pos: 'adj', ex: 'The economic situation is getting better.' };
      rejected(check(eco, 'economical', f, [{ word: 'economical', de: 'wirtschaftlich', pos: 'adj' }]), f);
    }
  });
  it('ein einzelnes Wort mit anderer Bedeutung („since“ = seit)', () => {
    rejected(check({ word: 'since', de: 'seit' }, 'because', 'nosent'), 'since');
  });
  it('Hören, Anfangsbuchstaben: die Antwort ist eindeutig', () => {
    rejected(check(card('on balance'), 'all things considered', 'listen', LIST), 'listen');
    rejected(check(card('on balance'), 'all things considered', 'gap_hint', LIST), 'gap_hint');
  });
});

describe('Stelle im Satz', () => {
  it('`adv` braucht Satzanfang oder Komma davor und ein Satzzeichen danach, `start` den Satzanfang', () => {
    const at = (slot: 'adv' | 'start', en: string, head: string) => slotFits(slot, locateGap(en, head)!);
    for (const en of ['On balance, it works.', 'It is late. On balance, it works.', 'It is, on balance, better.', 'But on balance, it works.', 'It works, on balance.']) expect(at('adv', en, 'on balance'), en).toBe(true);
    for (const en of ['On balance the plan works.', 'It is on balance better.']) expect(at('adv', en, 'on balance'), en).toBe(false);
    expect(at('start', 'Unlike last year, we won.', 'unlike')).toBe(true);
    expect(at('start', 'We are unlike them.', 'unlike')).toBe(false);
  });
});

describe('in der Runde', () => {
  it('„on balance“ bei „Alles in allem“: Auch richtig, kein Fehler am Wort, kommt noch einmal', async () => {
    const docs = [card('all things considered'), card('on balance')].map((r): [string, Record<string, unknown>] => [path(r.word), { ...docOf(r), lex: lexOf(r) }]);
    const w = world({ docs });
    await w.start();
    w.run.begin();
    const v = w.run.get();
    if (v.k !== 'card') throw new Error(v.k);
    const other = v.task.path === path('on balance') ? 'all things considered' : 'on balance';
    const was = v.card.answer;
    w.run.check(other, { ms: 5000, fk: 1500 });
    const b = w.run.get();
    if (b.k !== 'band') throw new Error(b.k);
    expect(b.band).toMatchObject({ verdict: 'syn', tone: 'ok', line: { kind: 'syn', given: other, answer: was }, why: { key: 'vmWhySyn' } });
    w.run.next();
    await w.run.leave();
    const lex = w.lexIn(v.task.path);
    expect(lex.lc).toBe(0);
    expect(lex.lv).toBe(lexOf(card('on balance')).lv);
  });
});
