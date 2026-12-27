import { describe, expect, it } from 'vitest';
import { dictLookup, isDictWord } from '../../../src/domain/lexicon/dict';
import { toUSText } from '../../../src/domain/text/british';
import { translate as tr } from '../../../src/i18n';
import { checkDict, teachOf } from '../../../src/modules/vocab/content';
import { locateGap } from '../../../src/modules/vocab/domain/card';
import type { Check } from '../../../src/modules/vocab/domain/check';
import { cardOf, evaluate } from '../../../src/modules/vocab/domain/flow';
import type { Task } from '../../../src/modules/vocab/domain/session';
import { fairCheck, type OwnCard, standsFree } from '../../../src/modules/vocab/domain/twin';
import type { Lex, LexKind } from '../../../src/modules/vocab/domain/types';
import { D, learned, T0, world } from './p2World';

// Fairness bei gleicher Bedeutung (Emrah 26.12.2026): Auf „Alles in allem“ passen mehrere seiner Karten. Echtes Wörterbuch, erfundene Karten.

type Row = { word: string; de: string; ex: string; pos?: string; k?: LexKind; pair?: string };
const CARDS: Row[] = [
  { word: 'all things considered', de: 'Alles in allem', ex: 'All things considered, the second offer is the better fit.' },
  { word: 'on balance', de: 'alles in allem / unterm Strich', ex: 'On balance, the second offer is the better fit.' },
  { word: 'at the end of the day', de: 'letzten Endes, unterm Strich', ex: 'At the end of the day, the client decides.' },
  { word: 'ultimately', de: 'letztendlich', ex: 'The client ultimately decides.', pos: 'adv' },
  { word: 'having said that', de: 'Allerdings / Trotzdem', ex: 'The offer is good. Having said that, the price is too high.' },
  { word: 'that being said', de: 'Nichtsdestotrotz / Dennoch', ex: 'The offer is good. That being said, the price is too high.' },
  { word: 'all the same', de: 'dennoch, trotzdem', ex: 'It was late. All the same, we finished the report.' },
  { word: 'I tend to think that', de: 'Ich neige zu der Ansicht, dass', ex: 'I tend to think that the plan will work.' },
  { word: "I'm inclined to believe that", de: 'Ich bin geneigt zu glauben, dass', ex: "I'm inclined to believe that the plan will work." },
  { word: 'from my perspective', de: 'Aus meiner Sicht', ex: 'From my perspective, the plan will work.' },
  { word: 'if you ask me', de: 'Wenn du mich fragst / Meiner Meinung nach', ex: 'If you ask me, the plan will work.' },
  { word: 'take into account', de: 'berücksichtigen', ex: 'We are taking into account all the risks.', pos: 'phrase' },
  { word: 'shortage', de: 'Mangel, Knappheit', ex: 'A shortage of skilled installers is delaying our projects.', pos: 'noun' },
  { word: 'defect', de: 'Mangel, Defekt', ex: 'The customer reported a defect in the door.', pos: 'noun' },
  { word: 'variance', de: 'Abweichung', ex: 'There is a large variance between the budget and the costs.', pos: 'noun' },
  { word: 'deviation', de: 'Abweichung', ex: 'Every deviation from the plan needs approval.', pos: 'noun' },
  { word: 'prohibit', de: 'verbieten', ex: 'The new rules prohibited gifts from suppliers.', pos: 'verb' },
  { word: 'ban', de: 'verbieten', ex: 'They want to ban smoking on site.', pos: 'verb' },
  { word: 'economic', de: 'wirtschaftlich', ex: 'The economic situation is getting better.', pos: 'adj' },
  { word: 'economical', de: 'wirtschaftlich', ex: 'The new van is more economical than the old one.', pos: 'adj' },
  { word: 'take over', de: 'übernehmen', ex: 'She will take over the project in May.', pos: 'verb', k: 'pv' },
  { word: 'take on', de: 'übernehmen', ex: 'He is ready to take on more tasks.', pos: 'verb', k: 'pv' },
  { word: 'since', de: 'seit', ex: 'We have worked together since 2019.', pos: 'prep' },
  { word: 'custom', de: 'Brauch, Sitte', ex: 'It is a custom to bring a small gift.', pos: 'noun', pair: 'vocab/habit' },
  { word: 'habit', de: 'Angewohnheit, Sitte', ex: 'Checking twice is a good habit.', pos: 'noun' },
];
const path = (w: string) => `vocab/${w.toLowerCase().replace(/[^a-z]+/g, '-')}`;
const lexOf = (r: Row): Lex => ({ ...learned(path(r.word), T0 - 10 * D), k: r.k ?? (r.word.includes(' ') ? 'ch' : 'w'), pair: r.pair ?? null });
const OWN: OwnCard[] = CARDS.map((r) => ({ path: path(r.word), doc: { word: r.word, de: r.de, ex: r.ex, ...(r.pos ? { pos: r.pos } : {}) }, lex: lexOf(r) }));
const dict = checkDict(isDictWord, toUSText, (w) => dictLookup(w)?.senses ?? []);

function ask(word: string, given: string, form: Task['form'], over: { ex?: string; own?: OwnCard[]; de?: string } = {}): { before: Check; after: Check } {
  const o = OWN.find((x) => x.path === path(word))!;
  const task: Task = { path: o.path, form, step: 0, intro: false, planned: true, why: 'due', sent: form === 'nosent' ? 'n' : 's', cue: form !== 'nosent' };
  const m = cardOf({ task, doc: { ...o.doc, ...(over.ex ? { ex: over.ex } : {}), ...(over.de ? { de: over.de } : {}) }, lex: o.lex, teach: teachOf(word), nowMs: T0, sbGate: null })!;
  expect(m.mode).toBe(form === 'nosent' ? 'nosent' : form === 'listen' ? 'listen' : 'gap');
  const before = evaluate(m, given, dict);
  return { before, after: fairCheck(m, given, before, { own: () => over.own ?? OWN, dict, nowMs: T0, sbGate: null }) };
}
const both = ['gap', 'nosent'] as const;
/** Bleibt das Urteil, wie es war (und ist es kein „Auch richtig“)? */
const stays = (r: { before: Check; after: Check }) => {
  expect(r.after).toEqual(r.before);
  expect(r.after.outcome).not.toBe('syn');
};

describe('eine andere Wendung derselben Bedeutung ist kein Fehler', () => {
  const PAIRS: [string, string][] = [
    ['all things considered', 'on balance'],
    ['on balance', 'all things considered'],
    ['on balance', 'at the end of the day'], // gemeinsame Bedeutung „unterm Strich“
    ['having said that', 'that being said'],
    ['that being said', 'having said that'],
    ['that being said', 'all the same'], // nur eigene Karte: „dennoch“, beide am Satzanfang
    ['I tend to think that', "I'm inclined to believe that"],
    ['I tend to think that', 'I am inclined to believe'],
    ['from my perspective', 'if you ask me'],
    ['if you ask me', 'in my opinion'], // keine eigene Karte, aber austauschbar laut Liste
  ];
  it('mit und ohne Satz „Auch richtig“ (vorher: falsch)', () => {
    for (const [w, g] of PAIRS)
      for (const f of both) {
        const r = ask(w, g, f);
        expect(r.before.outcome, `${w} ← ${g} (${f}) vorher`).toBe('wrong');
        expect(r.after, `${w} ← ${g} (${f})`).toEqual({ outcome: 'syn', hit: g, note: 'own' });
      }
  });
  it('das Warum nennt das gesuchte Wort (vorhandener Text)', () => {
    expect(tr('de', 'vmWhySyn', { given: 'on balance', answer: 'all things considered', de: 'Alles in allem' })).toBe('on balance passt hier auch. Geübt wird aber all things considered: Alles in allem.');
  });
  it('Inhaltswörter: ohne Satz bei gemeinsamer Bedeutung; im Satz nur bei derselben ganzen Vorgabe und passender Form', () => {
    expect(ask('variance', 'deviation', 'gap').after.outcome).toBe('syn');
    // „The new rules ___ gifts“ verlangt die Vergangenheit: „banned“ passt, „ban“ nicht.
    expect(ask('prohibit', 'banned', 'gap').after.outcome).toBe('syn');
    stays(ask('prohibit', 'ban', 'gap'));
    expect(ask('variance', 'deviation', 'nosent').after.outcome).toBe('syn');
    expect(ask('shortage', 'defect', 'nosent').after.outcome).toBe('syn');
    expect(ask('take into account', 'taking into consideration', 'gap').after.outcome).toBe('syn');
  });
});

describe('Fallen bleiben Fehler', () => {
  it('andere Bedeutung im Satz', () => {
    stays(ask('shortage', 'defect', 'gap'));
    // „a ___ of“: ein Wort mit Selbstlaut passt nicht hinter „a“.
    stays(ask('variance', 'aberration', 'gap', { own: [...OWN, { path: 'vocab/aberration', doc: { word: 'aberration', de: 'Abweichung', pos: 'noun', ex: 'It was an aberration.' }, lex: OWN[0]!.lex }], ex: 'We found a variance in the costs.' }));
  });
  it('andere Sinngruppe, anderes Wort', () => {
    for (const f of both) {
      stays(ask('all things considered', 'having said that', f));
      stays(ask('from my perspective', "I'm inclined to believe that", f));
      stays(ask('all things considered', 'on balence', f));
    }
  });
  it('Verwechslungspaar, andere Partikel, gespeichertes Paar', () => {
    for (const f of both) {
      stays(ask('take over', 'take on', f));
      stays(ask('custom', 'habit', f));
      expect(ask('economic', 'economical', f).after).toMatchObject(ask('economic', 'economical', f).before);
      expect(ask('economic', 'economical', f).after.outcome).not.toBe('syn');
    }
  });
  it('mitten im Satz ohne Kommas passt keine Satz-Wendung', () => {
    stays(ask('ultimately', 'at the end of the day', 'gap'));
    expect(ask('ultimately', 'at the end of the day', 'gap', { ex: 'Ultimately, the client decides.' }).after.outcome).toBe('syn');
  });
  it('ein einzelnes Wort mit anderer Bedeutung („since“ = seit)', () => {
    stays(ask('since', 'because', 'nosent'));
  });
  it('Hören, Anfangsbuchstaben: die Antwort ist eindeutig', () => {
    stays(ask('on balance', 'all things considered', 'listen'));
    stays(ask('on balance', 'all things considered', 'gap_hint'));
  });
});

describe('frei stehende Lücke', () => {
  it('Satzanfang oder zwischen Satzzeichen', () => {
    const free = (en: string, head: string) => standsFree(locateGap(en, head)!);
    expect(free('On balance, it works.', 'on balance')).toBe(true);
    expect(free('It is late. On balance, it works.', 'on balance')).toBe(true);
    expect(free('It is, on balance, better.', 'on balance')).toBe(true);
    expect(free('But on balance, it works.', 'on balance')).toBe(true);
    expect(free('It works, on balance.', 'on balance')).toBe(true);
    expect(free('We ultimately agreed.', 'ultimately')).toBe(false);
  });
});

describe('in der Runde', () => {
  it('„on balance“ bei „Alles in allem“: Auch richtig, kein Fehler am Wort, kommt noch einmal', async () => {
    const docs = OWN.slice(0, 2).map((o): [string, Record<string, unknown>] => [o.path, { ...o.doc, lex: o.lex }]);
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
    expect(lex.lv).toBe(OWN[0]!.lex.lv);
  });
});
