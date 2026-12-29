import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readAlltag } from '../../../src/modules/vocab/data/alltag';
import { lexOf } from '../../../src/modules/vocab/data/lex';
import { freshDoc } from '../../../src/modules/vocab/data/refill';
import { gapUse, locateGap, sentencesOf, targetOf, usableSentences } from '../../../src/modules/vocab/domain/card';
import { cardOf, type CardModel, checkMeaning, evaluate, wordShown } from '../../../src/modules/vocab/domain/flow';
import { freshMeanings, meaningsOf } from '../../../src/modules/vocab/domain/senses';
import { alltagPool, plainEx } from '../../../src/modules/vocab/domain/sources';
import { formsOf, toPattern, slotUse } from '../../../src/modules/vocab/domain/synForm';
import { fairCheck } from '../../../src/modules/vocab/domain/twin';
import type { Lex } from '../../../src/modules/vocab/domain/types';
import { usedIn } from '../../../src/modules/vocab/domain/used';

// Echte Alltagsliste (alle Portionen): jede Lücke sitzt, wo der Inhalt sie markiert, und jedes „passt auch“ zählt in der Form der Lücke
// (*turned down* → *declined*, *gave her a ride* → *drove her*). Liste zum Durchlesen: `SYN_LISTE=<Datei> npx vitest run …/alltagForms.test.ts`.

const WT = join(import.meta.dirname, '../../../src/content/wt');
// Schreib-Portion vor dem Zusammenbau prüfen (docs/umbau/alltag/regeln.md): `ALLTAG_TEIL=<Datei> npx vitest run …`.
// Über 3.000 Einträge × alle Sätze: unter Last mehr als die üblichen 5 Sekunden.
vi.setConfig({ testTimeout: 30_000 });
const TEIL = process.env.ALLTAG_TEIL ?? '';
const part = (f: string): unknown => ({ items: (JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>[]).map((e, i) => ({ r: i + 1, k: e.p === 'phrase' ? 'ch' : 'w', ...e })) });
const ITEMS = TEIL
  ? readAlltag(part(TEIL))
  : readdirSync(WT)
      .filter((n) => /^alltag(-\d+)?\.json$/.test(n))
      .flatMap((f) => readAlltag(JSON.parse(readFileSync(join(WT, f), 'utf8'))))
      .sort((a, b) => a.r - b.r);
const T0 = Date.parse('2026-12-28T17:00:00Z');
const DOCS = alltagPool(ITEMS, new Set()).map((f, i) => ({ e: ITEMS[i]!, doc: freshDoc(f, T0, 0)!.doc }));
const dict = { isWord: () => true, misspell: new Map<string, string>(), confusable: new Map<string, string[]>(), toUS: (x: string) => x };
const cardsOf = (doc: Record<string, unknown>): CardModel[] => {
  const word = doc.word as string;
  const lex = doc.lex as Lex;
  const m = cardOf({ task: { path: 'vocab/x', form: 'gap', step: 0, intro: false, planned: true, why: '', sent: 's', cue: true }, doc, lex, teach: {}, nowMs: T0, sbGate: null })!;
  return usableSentences(sentencesOf(doc, T0, null), word, false).ok.map((s) => ({ ...m, sentence: s, answer: s.gap.answer, target: targetOf(lex, s.gap.answer, m.pos, m.teach, s.gap, word) }));
};

describe('Alltagsliste: Lücke und Wort', () => {
  it('drei nutzbare Sätze, die Lücke genau an der markierten Stelle, die Lösung zählt', () => {
    const bad: string[] = [];
    for (const { e, doc } of DOCS) {
      const cards = cardsOf(doc);
      const want = e.s.map((s) => /\[([^\]]+)\]/.exec(s.x)![1]!);
      if (cards.map((c) => c.answer).join('|') !== want.join('|')) bad.push(`${e.r} ${e.w}: ${cards.map((c) => c.answer).join(' | ')} statt ${want.join(' | ')}`);
      for (const c of cards) if (evaluate(c, c.answer, dict).outcome !== 'ok') bad.push(`${e.r} ${e.w}: „${c.answer}“ gilt nicht`);
    }
    expect(bad).toEqual([]);
  });
  it('weitere Bedeutungen (`m2`) stehen als `mns` auf der Karte, beide Sätze mit genau der markierten Lücke', () => {
    const bad: string[] = [];
    for (const { e, doc } of DOCS) {
      const all = meaningsOf(doc);
      if (all.length !== 1 + (e.m2?.length ?? 0)) bad.push(`${e.r} ${e.w}: ${all.length} Bedeutungen`);
      for (const [k, m] of (e.m2 ?? []).entries())
        for (const s of m.s) {
          const want = /\[([^\]]+)\]/.exec(s.x)![1]!;
          const got = locateGap(plainEx(s.x), e.w, { pv: false })?.answer;
          if (got !== want) bad.push(`${e.r} ${e.w} (${k + 2}. Bedeutung): ${got} statt ${want}`);
        }
    }
    expect(bad).toEqual([]);
  });
  it('jede Karte ist lesbar (strenges Lern-Schema), und „passt auch“ der weiteren Bedeutung steht nur dort', () => {
    expect(DOCS.filter(({ doc }) => !lexOf(doc)).map(({ e }) => e.w)).toEqual([]);
    expect(ITEMS.filter((e) => e.syn.length > 8 || (e.m2 ?? []).some((m) => m.syn.length > 8)).map((e) => e.w)).toEqual([]);
    for (const { e, doc } of DOCS) {
      expect((doc.lex as Lex).gr?.var ?? []).toEqual(e.syn);
      expect(meaningsOf(doc).slice(1).map((m) => m.syn)).toEqual((e.m2 ?? []).map((m) => m.syn));
      expect(freshMeanings(doc, T0)).toEqual([]);
    }
  });
  it('das Stichwort wird im eigenen Satz erkannt (auch „changed my mind“, „was about to“)', () => {
    expect(DOCS.flatMap(({ e, doc }) => e.s.filter((s) => !usedIn(plainEx(s.x), e.w, (doc.lex as Lex).k)).map((s) => `${e.w}: ${plainEx(s.x)}`))).toEqual([]);
  });
  it('Wendungen mit „someone“ stehen auch beim eigenen Satz und beim Anwenden ganz da', () => {
    expect(DOCS.filter(({ e }) => /someone/.test(e.w)).map(({ e, doc }) => wordShown(e.w, doc))).toEqual(ITEMS.filter((e) => /someone/.test(e.w)).map((e) => e.w));
    // Andere Karten bleiben, wie sie sind (dort ist der Platzhalter kein Teil der Antwort).
    expect(wordShown('to hold someone accountable', { src: 'lookup' })).toBe('hold accountable');
  });
  it('Klammern in der Bedeutung werden gezeigt, zählen aber nicht: mit oder ohne getippt richtig, allein falsch', () => {
    const bad: string[] = [];
    for (const e of ITEMS) {
      const inner = /\(([^)]*)\)/.exec(e.d)?.[1];
      const bare = e.d.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      const first = bare.split(/[,;/]/)[0]!.trim();
      const withInner = e.d.split(/[,;/](?![^(]*\))/)[0]!.trim();
      if (checkMeaning(first, e.d).outcome !== 'ok') bad.push(`${e.w}: „${first}“ zu ${e.d}`);
      // „sich gegenseitig“ = „gegenseitig“: das „sich“ davor ist nie Pflicht.
      if (inner && e.w !== 'each other' && checkMeaning(inner, e.d).outcome === 'ok') bad.push(`${e.w}: „${inner}“ allein zählt`);
      if (checkMeaning(withInner, e.d).outcome !== 'ok') bad.push(`${e.w}: „${withInner}“ mit Klammer zählt nicht`);
    }
    expect(bad).toEqual([]);
  });
});

describe('„passt auch“ in der Form der Lücke', () => {
  const forms = (head: string, answer: string, syn: string, before = '', noun = false) => formsOf(syn, slotUse(head, answer, before, noun)!);
  it('Zeit, Person, eingesetzte Wörter', () => {
    expect(forms('turn down', 'turned down', 'decline', 'She ')).toEqual(['declined']);
    expect(forms('turn down', 'turned down', 'say no to', 'She ')).toEqual(['said no to']);
    expect(forms('give someone a ride', 'gave her a ride', 'drive someone', 'I ')).toEqual(['drove her']);
    expect(forms('stand in line', 'standing in line', 'queue', 'We were ')).toEqual(['queuing', 'queueing']);
    expect(forms('make up', 'made up', 'come up with', 'He ')).toEqual(['came up with']);
    expect(forms('make up', 'made up', 'come up with', 'He has ')).toEqual(['come up with']);
    expect(forms('keep your fingers crossed', 'keeping my fingers crossed', 'cross your fingers')).toEqual(['crossing my fingers']);
    expect(forms('let someone down', 'let the team down', 'disappoint someone', "We can't ")).toEqual(['disappoint the team']);
    expect(forms('be sick of', 'were sick of', 'be tired of', 'We ')).toEqual(['were tired of']);
    expect(forms('look forward to', 'looking forward to', 'excited about', "I'm ")).toEqual(['excited about']);
    expect(forms('coworker', 'coworkers', 'colleague', 'My ', true)).toEqual(['colleagues']);
  });
  it('„to the side“ behält sein „to“, „yourself“ folgt der Person, Vorsilben beugen wie das Grundverb', () => {
    expect(forms('aside', 'aside', 'to the side', 'He pulled me ')).toEqual(['to the side']);
    expect(forms('have fun', 'had fun', 'enjoy yourself', 'We ')).toEqual(['enjoyed ourselves']);
    expect(forms('have fun', 'had fun', 'enjoy yourself', 'Tom and I ')).toEqual(['enjoyed ourselves']);
    expect(forms('have fun', 'have fun', 'enjoy yourself', '')).toEqual(['enjoy yourself', 'enjoy yourselves']);
    expect(forms('have fun', 'having fun', 'enjoy yourself', "I'm ")).toEqual(['enjoying myself']);
    expect(forms('enjoy yourself', 'enjoyed himself', 'have fun', 'Tom ')).toEqual(['had fun']);
    expect(forms('go too far', 'went too far', 'overdo it', 'He ')).toEqual(['overdid it']);
    expect(forms('go too far', 'gone too far', 'overdo it', "You've ")).toEqual(['overdone it']);
    expect(forms('pass on', 'passed on', 'relay', 'She ')).toEqual(['relayed']);
    expect(forms('agree', 'agreed', 'concur', 'She ')).toEqual(['concurred']);
    expect(forms('envy', 'envy', 'be jealous of', 'I ')).toEqual(['am jealous of']);
    expect(forms('envy', 'envy', 'be jealous of', 'My friends really ')).toEqual(['are jealous of']);
    expect(forms('envy', 'envied', 'be jealous of', 'My boss ')).toEqual(['was jealous of']);
    expect(forms('envy', 'envied', 'be jealous of', 'Tom ')).toEqual(['was jealous of', 'were jealous of']);
    expect(forms('keep an open mind', 'keep an open mind', 'be open-minded', 'Just ')).toEqual(['be open-minded']);
    expect(forms('watch your step', 'watch your step', 'be careful', "It's dark out here, so ")).toEqual(['be careful']);
    expect(forms('envy', 'envied', 'be jealous of', "I've always ")).toEqual(['been jealous of']);
    expect(forms('envy', 'envied', 'be jealous of', 'She ')).toEqual(['was jealous of']);
    expect(forms('envy', 'envies', 'be jealous of', 'She ')).toEqual(['is jealous of']);
    expect(forms('envy', 'envy', 'be jealous of', "Don't ")).toEqual(['be jealous of']);
    expect(forms('set an alarm', 'set an alarm', 'set your alarm', 'I ')).toEqual(['set my alarm']);
    expect(forms('keep a promise', 'kept a promise', 'keep your word', 'Has he ever ')).toEqual(['kept his word']);
    expect(forms('keep a promise', 'keep a promise', 'keep your word', "It's important to ")).toEqual(['keep your word', 'keep my word', 'keep our word']);
    expect(forms("it's up to you", "it's up to you", "it's your call", 'I think ')).toEqual(["it's your call"]);
    expect(forms('have nothing to do with', 'has nothing to do with', "don't have anything to do with", 'This ')).toEqual(["doesn't have anything to do with"]);
    expect(forms('get it over with', 'get it over with', 'be done with it', 'Call him now and ')).toEqual(['be done with it']);
    expect(forms('take place', 'take place', 'be held', 'Weddings sometimes ')).toEqual(['am held', 'are held']);
    expect(forms('chuckle', 'chuckle', 'laugh to yourself', 'I heard him ')).toEqual(['laugh to himself']);
    expect(forms('behave', 'behave', 'control yourself', 'I told the kids and her to ')).toEqual(['control herself']);
    expect(forms("get on someone's nerves", 'getting on my nerves', 'annoy someone', 'That noise is really ')).toEqual(['annoying me']);
    expect(forms("take someone's word for it", 'took her word for it', 'believe someone', 'We ')).toEqual(['believed her']);
    expect(forms("get on someone's nerves", "got on the boss's nerves", 'bug someone', 'It ')).toEqual(['bugged the boss']);
    expect(forms('get it over with', 'get it over with', 'be done with it', 'You should call him and ')).toEqual(['be done with it']);
    expect(forms('get it over with', 'got it over with', 'be done with it', 'I called him and ')).toEqual(['was done with it']);
    expect(forms('hit', 'hit', 'strike', 'She turned around and ')).toEqual(['struck']);
    expect(forms('tell a lie', 'told a lie', 'lie', 'He ')).toEqual(['lied']);
    expect(forms('go to bed', 'went to bed', 'lie down', 'He ')).toEqual(['lay down']);
    expect(forms('first of all', 'First of all', 'to begin with')).toEqual(['to begin with']);
    expect(forms('hit', 'hit', 'strike', 'The ball ')).toEqual(['struck']);
    expect(forms('hit', 'hit', 'strike', 'My older brother ')).toEqual(['struck']);
    expect(forms('hit', 'hit', 'strike', 'The kids ')).toEqual(['strike', 'struck']);
    expect(forms('hit', 'hit', 'strike', 'The people ')).toEqual(['strike', 'struck']);
    expect(toPattern('enjoy myself', 'enjoy yourself')).toBe('enjoy yourself');
    expect(['get on my nerves', "get on my boss's nerves", "get on someone's nerves", 'get on nerves'].map((g) => toPattern(g, "get on someone's nerves", { loose: true }))).toEqual(Array(4).fill("get on someone's nerves"));
  });
  it('gleichlautende Formen (*put off*) entscheidet der Satz davor', () => {
    expect(forms('put off', 'put off', 'postpone', 'We had to ')).toEqual(['postpone']);
    expect(forms('put off', 'put off', 'postpone', 'Did they ')).toEqual(['postpone']);
    expect(forms('put off', 'put off', 'postpone', 'The meeting was ')).toEqual(['postponed']);
    expect(forms('put off', 'put off', 'postpone', 'She ')).toEqual(['postponed']);
    expect(forms('put off', 'put off', 'postpone', 'They ')).toEqual(['postpone', 'postponed']);
  });
  it.skipIf(TEIL)('ohne Satz gilt das Muster, auch mit eingesetzter Person', () => {
    expect(toPattern('did him a favor', 'do someone a favor')).toBe('did someone a favor');
    expect(toPattern('change my mind', 'change your mind')).toBe('change your mind');
    expect(toPattern('do a favor', 'do someone a favor')).toBe('do a favor');
    expect(toPattern('do a favor', 'do someone a favor', { loose: true })).toBe('do someone a favor');
    expect(toPattern('about to', 'be about to', { loose: true })).toBe('be about to');
    const { doc } = DOCS.find(({ e }) => e.w === 'give someone a hand')!;
    const m = cardOf({ task: { path: 'vocab/x', form: 'nosent', step: 0, intro: false, planned: true, why: '', sent: 'n', cue: false }, doc, lex: doc.lex as Lex, teach: {}, nowMs: T0, sbGate: null })!;
    expect(m.answer).toBe('give someone a hand');
    for (const [g, o] of [['give someone a hand', 'ok'], ['give me a hand', 'ok'], ['give a hand', 'ok'], ['help someone', 'syn'], ['help him', 'syn'], ['gave me a hand', 'typo'], ['take a hand', 'colloc']] as const) expect([g, evaluate(m, g, dict).outcome]).toEqual([g, o]);
  });
  it.skipIf(TEIL)('ohne Satz: britisch und ein Tippfehler zählen wie in der Lücke, falsches Englisch nie als „passt auch“ (Code-Prüfung Nr. 4 und 6)', () => {
    const bare = (word: string) => {
      const { doc } = DOCS.find(({ e }) => e.w === word)!;
      return cardOf({ task: { path: 'vocab/x', form: 'nosent', step: 0, intro: false, planned: true, why: '', sent: 'n', cue: false }, doc, lex: doc.lex as Lex, teach: {}, nowMs: T0, sbGate: null })!;
    };
    const uk = { ...dict, isWord: (w: string) => !/rride|mnid|donw/.test(w), toUS: (s: string) => s.replace(/favour/g, 'favor') };
    const rows: [string, string, string][] = [
      ['do someone a favor', 'do me a favour', 'ok'],
      ['do someone a favor', 'make me a favor', 'colloc'],
      ['give someone a ride', 'give me a rride', 'typo'],
      ['give someone a ride', 'give my sister a ride', 'ok'],
      ['give someone a ride', 'take her', 'syn'],
      ['change your mind', 'change my mnid', 'typo'],
      ['let someone down', 'let me donw', 'typo'],
    ];
    for (const [w, g, o] of rows) expect([w, g, evaluate(bare(w), g, uk).outcome]).toEqual([w, g, o]);
    for (const g of ['take the bus', 'drive the car', 'take your time', 'take it']) expect([g, evaluate(bare('give someone a ride'), g, uk).outcome]).not.toEqual([g, 'syn']);
    // „früher oder später“ ist eine Wendung, keine zwei Bedeutungen.
    const senses = (h: string) => (({ earlier: [{ pos: 'adverb', de: 'früher' }], later: [{ pos: 'adverb', de: 'später' }] }) as Record<string, { pos: string; de: string }[]>)[h] ?? [];
    for (const g of ['earlier', 'later']) expect(evaluate(bare('sooner or later'), g, { ...uk, senses }).outcome).not.toBe('syn');
    expect(checkMeaning('früher', 'früher oder später').outcome).toBe('wrong');
    expect(checkMeaning('früher oder später', 'früher oder später').outcome).toBe('ok');
    expect(checkMeaning('Angebot', 'Angebot oder Offerte').outcome).toBe('ok');
    // *mad* „sauer“: die eigene Karte *sour* nennt mad als Verwechslung – dann ist sour auch hier keine Antwort, und der Hinweis steht da.
    const own = ['sour', 'mad', 'smooth', 'slippery'].map((x) => ({ path: `vocab/${x}`, doc: DOCS.find(({ e }) => e.w === x)!.doc })).map((x) => ({ ...x, lex: x.doc.lex as Lex }));
    for (const [w, g] of [['mad', 'sour'], ['smooth', 'slippery'], ['sour', 'mad']] as const) {
      const m = bare(w);
      const d = { ...uk, senses: () => [{ pos: 'adjective', de: 'sauer; glatt' }] };
      const c = fairCheck({ ...m, path: `vocab/${w}` }, g, evaluate(m, g, d), { own: () => own, dict: d });
      expect([w, g, c.outcome, c.note]).toEqual([w, g, 'other', 'pair']);
      expect(c.de).toContain(g);
    }
  });
  it.skipIf(TEIL)('fehlender Apostroph oder ein Buchstabe in der Kurzform ist ein Tippfehler, eine andere Kurzform nicht (Nr. 3)', () => {
    const card = (w: string) => cardsOf(DOCS.find(({ e }) => e.w === w)!.doc)[0]!;
    const d = { ...dict, isWord: (w: string) => !/dosnt|dosn't|yett/.test(w) };
    for (const [w, g] of [["can't stand", 'cant stand'], ["can't wait", 'cant wait'], ["that's why", 'thats why'], ["it's up to you", 'its up to you'], ["it doesn't matter", 'it doesnt matter'], ["it doesn't matter", "it dosn't matter"], ["I'm not sure yet", 'im not sure yet'], ["there's no point in", 'theres no point in'], ["I'd rather", 'id rather']] as const)
      expect([w, g, evaluate(card(w), g, d).outcome]).toEqual([w, g, 'typo']);
    for (const g of ["i'm rather", 'i rather', "i'll rather"]) expect([g, ['ok', 'typo', 'syn'].includes(evaluate(card("I'd rather"), g, d).outcome)]).toEqual([g, false]);
    expect(evaluate(card("it's up to you"), 'its your call', d).outcome).toBe('syn');
  });
  it.skipIf(TEIL)('auch das Synonym der Lehrer-Liste und die -s-Form gegen die Vergangenheit folgen der Lücke (Nr. 5 und 7)', () => {
    const { doc } = DOCS.find(({ e }) => e.w === 'make a decision')!;
    const c = cardsOf(doc).find((x) => x.answer === 'made a decision')!;
    const target = targetOf(doc.lex as Lex, c.answer, c.pos, { ...c.teach, syn: ['reach a decision'] }, c.sentence!.gap, 'make a decision');
    expect(evaluate({ ...c, target }, 'reached a decision', dict).outcome).toBe('syn');
    expect(evaluate({ ...c, target }, 'reach a decision', dict).outcome).not.toBe('syn');
    const at = (w: string, answer: string) => cardsOf(DOCS.find(({ e }) => e.w === w)!.doc).find((x) => x.answer.toLowerCase() === answer)!;
    // Andere Zeit = gewusst, mit Hinweis (Emrah 29.12.2026, `tenseOf`); jede andere falsche Form bleibt ein Formfehler.
    expect(evaluate(at('it takes me', 'it took me'), 'It takes me', dict)).toMatchObject({ outcome: 'typo', note: 'tensePast' });
    expect(evaluate(at('take care of', 'takes care of'), 'took care of', dict)).toMatchObject({ outcome: 'typo', note: 'tenseNow' });
    expect(evaluate(at('take care of', 'takes care of'), 'taking care of', dict).outcome).toBe('infl');
  });
  it('alle Einträge × alle Gleichwertigen × alle Sätze: passende Form zählt, die Grundform nur, wo sie passt', () => {
    const bad: string[] = [];
    const rows: string[] = [];
    for (const { e, doc } of DOCS) {
      if (!e.syn.length) continue;
      for (const c of cardsOf(doc)) {
        const got = e.syn.map((s) => {
          const f = targetOf({ ...(doc.lex as Lex), gr: { var: [s] } }, c.answer, c.pos, c.teach, c.sentence!.gap, e.w).syn ?? [];
          if (!f.length) bad.push(`${e.w} [${c.answer}]: keine Form von „${s}“`);
          for (const x of f) if (evaluate(c, x, dict).outcome !== 'syn') bad.push(`${e.w} [${c.answer}]: „${x}“ gilt nicht`);
          if (c.answer.toLowerCase() !== e.w.toLowerCase() && !f.includes(s) && evaluate(c, s, dict).outcome === 'syn') bad.push(`${e.w} [${c.answer}]: Grundform „${s}“ gilt`);
          return f.join(' / ');
        });
        const text = c.sentence!.gap.segs.map((s) => (s.t === 'gap' ? `[${s.s}]` : s.s)).join('');
        rows.push(`| ${e.r} | ${e.w} | ${text} | ${got.join(' · ')} |${got.join() === e.syn.join() ? '' : ' ≠'}`);
      }
    }
    if (process.env.SYN_LISTE) writeFileSync(process.env.SYN_LISTE, `| r | Wort | Satz | passt auch |\n|---|---|---|---|\n${rows.join('\n')}\n`);
    expect(bad).toEqual([]);
  });
  it.skipIf(TEIL)('zwei Bedeutungen: „passt auch“ gilt je Bedeutung (raise: erhöhen = increase, großziehen = bring up)', () => {
    const { doc } = DOCS.find(({ e }) => e.w === 'raise')!;
    const lex = { ...(doc.lex as Lex), intro: '2026-12-01', lv: 4 as const };
    const seen = new Set<number>();
    for (let d = 0; d < 40; d++) {
      const m = cardOf({ task: { path: 'vocab/raise', form: 'gap', step: 0, intro: false, planned: true, why: '', sent: 's', cue: true }, doc: { ...doc, msh: [0, 1] }, lex: { ...lex, sn: [], u: { ...lex.u, reps: d } }, teach: {}, nowMs: T0, sbGate: null })!;
      seen.add(m.meaning ?? 0);
      const past = m.answer.toLowerCase() === 'raised';
      const [up, grow] = past ? ['increased', 'brought up'] : ['increase', 'bring up'];
      expect([m.meaning, evaluate(m, up, dict).outcome === 'syn', evaluate(m, grow, dict).outcome === 'syn']).toEqual([m.meaning, m.meaning === 0, m.meaning === 1]);
    }
    expect([...seen].sort()).toEqual([0, 1]);
  });
  it('jede Verwechslung bringt ihren Hinweis, auch gebeugt', () => {
    const bad: string[] = [];
    for (const { e, doc } of DOCS) for (const c of cardsOf(doc)) for (const t of e.trap) {
      const use = gapUse(e.w, c.sentence!.gap, c.pos);
      for (const g of use ? formsOf(t.w, use) : [t.w]) {
        const r = evaluate(c, g, dict);
        if (r.outcome !== 'other' || r.de !== t.de) bad.push(`${e.w} [${c.answer}] „${g}“: ${r.outcome} ${r.note ?? ''}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
