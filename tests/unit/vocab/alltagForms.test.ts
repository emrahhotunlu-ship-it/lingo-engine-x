import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readAlltag } from '../../../src/modules/vocab/data/alltag';
import { freshDoc } from '../../../src/modules/vocab/data/refill';
import { sentencesOf, targetOf, usableSentences } from '../../../src/modules/vocab/domain/card';
import { cardOf, type CardModel, checkMeaning, evaluate } from '../../../src/modules/vocab/domain/flow';
import { alltagPool, plainEx } from '../../../src/modules/vocab/domain/sources';
import { formsOf, toPattern, slotUse } from '../../../src/modules/vocab/domain/synForm';
import type { Lex } from '../../../src/modules/vocab/domain/types';
import { usedIn } from '../../../src/modules/vocab/domain/used';

// Echte Alltagsliste (alle Portionen): jede Lücke sitzt, wo der Inhalt sie markiert, und jedes „passt auch“ zählt in der Form der Lücke
// (*turned down* → *declined*, *gave her a ride* → *drove her*). Liste zum Durchlesen: `SYN_LISTE=<Datei> npx vitest run …/alltagForms.test.ts`.

const WT = join(import.meta.dirname, '../../../src/content/wt');
const ITEMS = readdirSync(WT)
  .filter((n) => /^alltag(-\d+)?\.json$/.test(n))
  .flatMap((f) => readAlltag(JSON.parse(readFileSync(join(WT, f), 'utf8'))));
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
  it('das Stichwort wird im eigenen Satz erkannt (auch „changed my mind“, „was about to“)', () => {
    expect(DOCS.flatMap(({ e, doc }) => e.s.filter((s) => !usedIn(plainEx(s.x), e.w, (doc.lex as Lex).k)).map((s) => `${e.w}: ${plainEx(s.x)}`))).toEqual([]);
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
  it('gleichlautende Formen (*put off*) entscheidet der Satz davor', () => {
    expect(forms('put off', 'put off', 'postpone', 'We had to ')).toEqual(['postpone']);
    expect(forms('put off', 'put off', 'postpone', 'Did they ')).toEqual(['postpone']);
    expect(forms('put off', 'put off', 'postpone', 'The meeting was ')).toEqual(['postponed']);
    expect(forms('put off', 'put off', 'postpone', 'She ')).toEqual(['postponed']);
    expect(forms('put off', 'put off', 'postpone', 'They ')).toEqual(['postpone', 'postponed']);
  });
  it('ohne Satz gilt das Muster, auch mit eingesetzter Person', () => {
    expect(toPattern('did him a favor', 'do someone a favor')).toBe('did someone a favor');
    expect(toPattern('change my mind', 'change your mind')).toBe('change your mind');
    expect(toPattern('do a favor', 'do someone a favor')).toBe('do a favor');
    expect(toPattern('do a favor', 'do someone a favor', true)).toBe('do someone a favor');
    expect(toPattern('about to', 'be about to', true)).toBe('be about to');
    const { doc } = DOCS.find(({ e }) => e.w === 'give someone a hand')!;
    const m = cardOf({ task: { path: 'vocab/x', form: 'nosent', step: 0, intro: false, planned: true, why: '', sent: 'n', cue: false }, doc, lex: doc.lex as Lex, teach: {}, nowMs: T0, sbGate: null })!;
    expect(m.answer).toBe('give someone a hand');
    for (const [g, o] of [['give someone a hand', 'ok'], ['give me a hand', 'ok'], ['give a hand', 'ok'], ['help someone', 'syn'], ['help him', 'syn'], ['gave me a hand', 'typo'], ['take a hand', 'other']] as const) expect([g, evaluate(m, g, dict).outcome]).toEqual([g, o]);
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
  it('jede Verwechslung bringt ihren Hinweis, auch gebeugt', () => {
    const bad: string[] = [];
    for (const { e, doc } of DOCS) for (const c of cardsOf(doc)) for (const t of e.trap) {
      const use = slotUse(e.w, c.answer, '', c.pos === 'noun');
      for (const g of use ? formsOf(t.w, use) : [t.w]) {
        const r = evaluate(c, g, dict);
        if (r.outcome !== 'other' || r.de !== t.de) bad.push(`${e.w} [${c.answer}] „${g}“: ${r.outcome} ${r.note ?? ''}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
