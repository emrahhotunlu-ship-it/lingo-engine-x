import { describe, expect, it } from 'vitest';
import { patternPracticed } from '../../../src/domain/apply/bridge';
import { exampleSpans, patternById, topicsWithPatterns, patternsOf, techName } from '../../../src/domain/grammar/patterns';
import { bridgeExample, exampleMark, splitMarks } from '../../../src/modules/apply/domain/bridgeExample';
import { bridgeAskVars, bridgeHelpVars, bridgeOutItem, countsFreeUse, helpCopied, helpOverlap, type BridgeRun } from '../../../src/modules/apply/domain/bridgeResult';
import type { BridgeTarget } from '../../../src/domain/apply/bridge';
import { applyBridge } from '../../../src/prompts/applyBridge';
import { applyBridgeHelpReply } from '../../../src/platform/dev/canned/applyBridge';
import type { BridgeOut } from '../../../src/prompts/applyBridge';
import { applyBridgeHelp, BRIDGE_HELP_EXAMPLE, spanOf, type BridgeHelpVars } from '../../../src/prompts/applyBridgeHelp';
import { promptBytes, PROMPT_MAX_BYTES } from '../../../src/prompts/common';
import { TEMPLATES } from '../../../src/prompts/registry';

// Live-Kommentar Emrah 07.12.2026 zu „Eigener Satz“ mit `cp.pp` („3. Form passiver Sinn..? ich verstehe die Aufgabenform gar nicht … ohne Hilfe“):
// Musterbeispiel immer (Wahl und Hervorhebung), Hilfe „Beispiel mit meinem Wort“ (apply-bridge-help@1), nur geübte Muster als „Muster von heute“.

const cpPP = patternById('cp.pp');
if (!cpPP) throw new Error('cp.pp fehlt');

const vars = (o: Partial<BridgeHelpVars> = {}): BridgeHelpVars => ({
  word: { word: 'postpone', meaning: 'verschieben', kind: 'w' },
  pat: { id: 'cp.pp', name: techName(cpPP, 'en'), form: cpPP.form.en, use: cpPP.use.en, example: cpPP.ex[0]?.en ?? '' },
  situation: 'A prospect asks how secure your cloud is. It is hosted in Germany and certified.',
  starter: 'Short answer: very secure. …',
  uiLang: 'de',
  ...o,
});
const reply = (v: BridgeHelpVars): unknown => JSON.parse(applyBridgeHelpReply(applyBridgeHelp.build(v)));

describe('apply-bridge-help@2', () => {
  it('Vorlage: Kopfzeile, Stufe quick, 24 h zwischengespeichert, registriert; Prompt enthält Wort mit Bedeutung und Muster mit Formel, Zweck und Beispiel', () => {
    const p = applyBridgeHelp.build(vars());
    expect(p.split('\n')[0]).toBe('[apply-bridge-help@2]');
    expect(applyBridgeHelp.tier).toBe('quick');
    expect(applyBridgeHelp.cache).toEqual({ gcTime: 86_400_000 });
    expect(TEMPLATES.some((t) => t.id === 'apply-bridge-help' && t.version === 2)).toBe(true);
    expect(p).toContain('Target word: postpone (word; meaning: verschieben)');
    expect(p).toContain('Target pattern: cp.pp: past participle · passive meaning | form: past participle alone, something is done to the subject');
    expect(p).toContain('| use: Stands for a passive without a helper verb');
    expect(p).toContain("example: Based on last year's data, the forecast looks realistic.");
    expect(p).toContain('8 to 18 words');
    expect(p).toContain('American business English');
    // Lehrer-Befund 07.12.2026: Partizip mit dem Subjekt des Hauptsatzes, keine festen Wendungen, Wort am Muster, kurze Fundstelle, wer handelt.
    expect(p).toContain('its implied subject must be the subject of the main clause');
    expect(p).toContain('Do not use fixed prepositional participles (based on, given, according to, considering) as the pattern.');
    expect(p).toContain('Put the target word inside or right next to the pattern words whenever natural.');
    expect(p).toContain('the shortest exact stretch that carries the pattern (max 6 words');
    expect(p).toContain('for participles say who does the action');
    expect(p).toContain('keep the participle structure if German allows it');
    expect(p).toContain('Explanation language: German');
    expect(p).toContain(BRIDGE_HELP_EXAMPLE);
    // Situation und Satzanfang nur als „nicht vorwegnehmen“.
    expect(p).toContain('His task situation (do NOT write about it');
    expect(p).toContain('(do NOT begin with it): Short answer: very secure. …');
    expect(promptBytes(p)).toBeLessThan(PROMPT_MAX_BYTES / 8);
    const bare = applyBridgeHelp.build(vars({ situation: undefined, starter: undefined, word: { word: 'rely on', meaning: '', kind: 'pv' } }));
    expect(bare).toContain('Target word: rely on (phrasal verb)');
    expect(bare).not.toContain('His task situation');
    expect(bare).not.toContain('Suggested start');
  });

  it('Schema: die Test-Antwort besteht; ohne Zielwort, zu lang, Übersetzung nicht deutsch oder unbelegte Fundstelle → Neuversuch', () => {
    const v = vars();
    const ok = applyBridgeHelp.schema(v).parse(reply(v));
    expect(ok.sentence).toContain('postpone');
    expect(ok.at).toBe('Reviewed by the whole team');
    expect(ok.de).toMatch(/Team/);
    expect(ok.why).toContain('Satzanfang');
    const good = { sentence: 'Revised after the call, the schedule lets us postpone the launch by a week.', de: 'Nach dem Anruf überarbeitet, erlaubt uns der Zeitplan, den Start um eine Woche zu verschieben.', why: 'Das Muster steckt in „Revised after the call“: Mit dem Zeitplan wird etwas gemacht.', at: 'Revised after the call' };
    expect(applyBridgeHelp.schema(v).safeParse(good).success).toBe(true);
    // Gebeugtes Zielwort zählt.
    expect(applyBridgeHelp.schema(v).safeParse({ ...good, sentence: 'Revised after the call, the plan was postponed by one more week.', at: 'Revised after the call' }).success).toBe(true);
    expect(applyBridgeHelp.schema(v).safeParse({ ...good, sentence: 'Revised after the call, the schedule moves the launch by one more week.' }).success).toBe(false);
    expect(applyBridgeHelp.schema(v).safeParse({ ...good, sentence: `${good.sentence} We will tell every customer about the new date in a short and friendly mail tomorrow.` }).success).toBe(false);
    expect(applyBridgeHelp.schema(v).safeParse({ ...good, de: 'Revised after the call, the schedule lets us postpone the launch.' }).success).toBe(false);
    expect(applyBridgeHelp.schema(v).safeParse({ ...good, at: 'Built in 1920' }).success).toBe(false);
    expect(applyBridgeHelp.schema(v).safeParse({ ...good, at: '' }).success).toBe(false);
    // Fundstelle höchstens 6 Wörter.
    expect(applyBridgeHelp.schema(v).safeParse({ ...good, at: 'Revised after the call, the schedule lets us' }).success).toBe(false);
    expect(applyBridgeHelp.lenient?.(v).parse({ ...good, at: 'Revised after the call, the schedule lets us' }).at).toBe('');
    // Neuversuch-Fassung: unbelegte Fundstelle und Erklärung in der falschen Sprache fallen weg; ohne Zielwort bleibt es ein Fehler.
    const len = applyBridgeHelp.lenient?.(v);
    expect(len?.parse({ ...good, at: 'Built in 1920', why: 'The pattern is the participle group at the start of the sentence.' })).toEqual({ ...good, at: '', why: '' });
    expect(len?.safeParse({ ...good, sentence: 'Revised after the call, the schedule moves the launch by one more week.' }).success).toBe(false);
  });

  it('Fundstelle im Satz: Groß-/Kleinschreibung und Apostroph-Formen egal', () => {
    expect(spanOf('Based on last year’s data, it works.', "based on last year's data")).toEqual([0, 25]);
    expect(spanOf('We met.', 'they')).toBeNull();
    expect(spanOf('We met.', '  ')).toBeNull();
  });
});

describe('Musterbeispiel der Brücken-Sätze', () => {
  it('cp.pp: Beispiel aus dem Berufsalltag ohne feste Wendung („Based on“ zuletzt), Musterstelle aus dem Inhalt hervorgehoben, mit Übersetzung; fest je Wort und Muster', () => {
    const ex = bridgeExample(cpPP, 'vocab/achieve|cp.pp');
    expect(ex).toEqual({ en: 'Revised after your feedback, the schedule is now attached.', de: 'Nach Ihrem Feedback überarbeitet, ist der Zeitplan jetzt angehängt.', mark: [[0, 27]] });
    expect(bridgeExample(cpPP, 'other|cp.pp')).toEqual(ex);
    expect(splitMarks(ex?.en ?? '', ex?.mark ?? null)).toEqual([{ text: 'Revised after your feedback', mark: true }, { text: ', the schedule is now attached.', mark: false }]);
  });

  it('Hervorhebung (Polierrunde 2 Q2): nur die gesetzte Musterstelle `mark`; ohne sie keine Markierung, nie ein Signalwort', () => {
    expect(exampleMark({ en: 'Built in 1920, the factory is now a cafe.', mark: 'built in 1920' })).toEqual([[0, 13]]);
    expect(exampleMark({ en: 'Built in 1920, the factory is now a cafe.' })).toBeNull();
    expect(exampleMark({ en: 'By the time legal reviewed it, the deal had already closed.', mark: 'had already closed' })).toEqual([[40, 58]]);
    expect(exampleMark({ en: 'By the time legal reviewed it, the deal had already closed.' })).toBeNull();
    // Zweiteilige Muster: Teile mit „…“ getrennt, der Reihe nach im Satz.
    expect(exampleMark({ en: 'If we had flagged the risk, we would have avoided the delay.', mark: 'If we had flagged … would have avoided' })).toEqual([[0, 17], [31, 49]]);
    expect(exampleMark({ en: 'We would have avoided it if we had flagged it.', mark: 'If we had flagged … would have avoided' })).toBeNull();
    // Eine Stelle, die nicht im Satz steht, markiert nichts.
    expect(exampleMark({ en: 'If we had known, we called.', mark: 'would have' })).toBeNull();
    // Feste Wendungen kommen bei Partizip-Mustern nur, wenn es nichts anderes gibt.
    const fixedOnly = { id: 'cp.pp', ex: [{ en: 'Given the delay, we wait.', de: 'Wegen der Verzögerung warten wir.', ctx: 'meeting' as const }, { en: 'Raised in Ohio, she likes snow.', ctx: 'talk' as const }], signals: [] };
    expect(bridgeExample(fixedOnly, 'x')?.en).toBe('Raised in Ohio, she likes snow.');
  });

  it('jedes Muster hat ein Beispiel; ein Beispiel aus dem Beruf geht vor; jede `mark` steht im Satz; alle Partizip-Beispiele haben eine `mark`', () => {
    let n = 0;
    for (const topic of topicsWithPatterns())
      for (const p of patternsOf(topic)?.patterns ?? []) {
        const ex = bridgeExample(p, `w|${p.id}`);
        expect(ex, p.id).not.toBeNull();
        if (p.ex.some((e) => e.ctx !== 'talk' && !/^(based on|given|according to|considering)\b/i.test(e.en))) expect(p.ex.find((e) => e.en === ex?.en)?.ctx, p.id).not.toBe('talk');
        for (const e of p.ex) {
          if (e.mark) expect(exampleSpans(e.en, e.mark), `${p.id}: ${e.mark}`).not.toBeNull();
          if (topic === 'c1-participle') expect(e.mark, `${p.id}: ${e.en}`).toBeTruthy();
        }
        n++;
      }
    expect(n).toBeGreaterThan(20);
    const plain = { id: 'xx.plain', ex: [{ en: 'Raised in a small town, she found the city loud.', ctx: 'talk' as const }, { en: 'We talked.', de: 'Wir sprachen.', ctx: 'talk' as const }], signals: ['given'] };
    expect(bridgeExample(plain, 'x')).toEqual({ en: 'We talked.', de: 'Wir sprachen.', mark: null });
    expect(bridgeExample({ id: 'xx.none', ex: [] }, 'x')).toBeNull();
  });

  it('Dauer-Test „already“ (Polierrunde 2, Plan B2): das Past-Perfect-Beispiel zeigt „had … closed“ markiert, „already“ nicht', () => {
    const p = patternsOf('past-perfect')?.patterns.find((x) => x.ex.some((e) => e.en.includes('the deal had already closed')));
    const e = p?.ex.find((x) => x.en.includes('the deal had already closed'));
    const shown = bridgeExample({ id: p!.id, ex: [e!] }, 'x');
    expect(shown?.mark?.map(([a, b]) => shown.en.slice(a, b))).toEqual(['had', 'closed']);
  });

  it('splitMark ohne gültige Stelle: alles vorn', () => {
    expect(splitMarks('abc', [[2, 9]])).toEqual([{ text: 'abc', mark: false }]);
  });
});

describe('Muster-Auswahl und Hilfe in der Wertung', () => {
  it('Muster von heute nur, wenn im Grammatik-Teil schon geübt (mindestens eine Antwort, oder Thema der alten App); der Einführungstag allein reicht nicht', () => {
    const docs: [string, Record<string, unknown>][] = [
      ['c1-participle', { pats: { 'cp.having': { n: 1, c: 1, k: 1, r: 1, dd: [] }, 'cp.ing': { n: 2, c: 0, k: 2, r: 0, dd: [] }, 'cp.subject': { n: 3, c: 0, k: 3, r: 0, dd: [] }, 'cp.pp': { n: 0, c: 0, k: 0, r: 0, dd: [], i: '2026-12-01' } } }],
    ];
    // Mindestens eine richtige Antwort oder mindestens drei Antworten.
    expect(patternPracticed(docs, 'cp.having', 'c1-participle')).toBe(true);
    expect(patternPracticed(docs, 'cp.ing', 'c1-participle')).toBe(false);
    expect(patternPracticed(docs, 'cp.subject', 'c1-participle')).toBe(true);
    expect(patternPracticed(docs, 'cp.pp', 'c1-participle')).toBe(false);
    expect(patternPracticed(docs, 'cp.within', 'c1-participle')).toBe(false);
    expect(patternPracticed(docs, 'cp.having', 'conditionals')).toBe(false);
    expect(patternPracticed([], 'cp.having', 'c1-participle')).toBe(false);
    // Thema aus der alten App (Antworten, aber noch keine Musterzähler): gilt als geübt; ohne Antworten nicht.
    expect(patternPracticed([['conditionals', { n: 15, c: 10 }]], 'cn.third', 'conditionals')).toBe(true);
    expect(patternPracticed([['conditionals', { n: 0 }]], 'cn.third', 'conditionals')).toBe(false);
  });

  it('nach der Hilfe zählt das Muster nicht als „frei verwendet“ (wie der Satzanfang); das Ergebnis vermerkt die Hilfe, die Urteile bleiben', () => {
    const out: BridgeOut = { word: { v: 'ok', err: null, at: 'postponed', why: 'x' }, pat: { v: 'ok', at: 'Revised after', why: 'y' }, extra: null, fixed: '', better: '', keep: 'z' };
    expect(countsFreeUse(out)).toBe(true);
    expect(countsFreeUse(out, { helped: true })).toBe(false);
    expect(countsFreeUse(out, { helped: false, starterUsed: false })).toBe(true);
    const run: BridgeRun = {
      day: '2026-12-07',
      now: Date.parse('2026-12-07T10:00:00Z'),
      target: { slot: 1, word: { key: 'vocab/postpone', path: 'vocab/postpone', head: 'postpone', word: 'postpone', de: 'verschieben', kind: 'w', lv: 3, example: null, own: 0, intro: null, practiced: null }, pat: 'cp.pp', topic: 'c1-participle', frame: null, whyWord: 'today', whyPat: 'today' },
      sentence: 'Revised after the call, the plan was postponed.',
      out,
      ms: 1000,
    };
    expect((bridgeOutItem(run).fb as Record<string, unknown>).h).toBeUndefined();
    const helped = bridgeOutItem({ ...run, help: { n: 1, text: 'Reviewed by the team, the plan was postponed.' } });
    expect((helped.fb as Record<string, unknown>).h).toBe(1);
    expect(helped.ok).toBe(true);
    expect((bridgeOutItem({ ...run, help: { n: 2, text: 'x' } }).fb as Record<string, unknown>).h).toBe(2);
  });

  it('Satz zu nah am Hilfesatz (ab 60 % seiner Wörter): kein Wort-Beleg', () => {
    const help = 'Reviewed by the whole team last week, the new plan helps us achieve our goals.';
    expect(helpOverlap(help, help)).toBe(1);
    expect(helpCopied('Reviewed by our team, the new plan helps us achieve our goals.', help)).toBe(true);
    expect(helpCopied('If we had called them earlier, we would have achieved the target in May.', help)).toBe(false);
    expect(helpOverlap('the the the the', 'the plan')).toBe(0.25);
    expect(helpCopied('anything', null)).toBe(false);
    expect(helpOverlap('', help)).toBe(0);
  });
});

// Stimmigkeit (Polierrunde 2 Punkt 7, learning-scientist; Bestandsliste in tests/unit/stimmigkeit.test.ts): die Claude-Aufträge des eigenen Satzes bekommen
// genau das Wort mit der gefragten Bedeutung und das Muster, die über dem Feld stehen (`target.pat` → `patternById`), für JEDES Muster mit Beispiel.
describe('Eigener Satz: apply-bridge und apply-bridge-help bekommen Bedeutung und Muster der Aufgabe', () => {
  const target = (pat: string, topic: string): BridgeTarget => ({
    slot: 1,
    word: { key: 'vocab/stroke', path: 'vocab/stroke', head: 'stroke', word: 'stroke', de: 'Glücksfall', kind: 'w', lv: 4, example: 'Winning that contract was a real stroke of luck.', own: 0, practiced: null, intro: '2026-11-20' },
    pat,
    topic,
    frame: { de: 'Ein Kunde hat überraschend unterschrieben.', en: 'A client signed unexpectedly.', starter: 'Honestly, …' },
    whyWord: 'learning',
    whyPat: 'today',
  });

  it('jedes Muster: Name, Formel und erstes Beispiel stehen im gebauten Auftrag, dazu Wort und gefragte Bedeutung', () => {
    let n = 0;
    for (const topic of topicsWithPatterns())
      for (const p of patternsOf(topic)?.patterns ?? []) {
        if (!p.ex[0]) continue;
        const t = target(p.id, topic);
        const pat = patternById(t.pat);
        expect(pat?.id, t.pat).toBe(p.id);
        const ask = applyBridge.build(bridgeAskVars(t, pat!, 'Winning that deal was a stroke of luck.', 'de'));
        const help = applyBridgeHelp.build(bridgeHelpVars(t, pat!, 'de'));
        // Leerzeichen zählen nicht (die Vorlagen fassen doppelte zusammen).
        const ws = (x: string): string => x.replace(/\s+/g, ' ');
        for (const [name, built] of [['apply-bridge', ws(ask)], ['apply-bridge-help', ws(help)]] as const) {
          expect(built, `${name} ${p.id}: Name`).toContain(ws(techName(p, 'en')).slice(0, 60));
          expect(built, `${name} ${p.id}: Formel`).toContain(ws(p.form.en).slice(0, 60));
          expect(built, `${name} ${p.id}: Bedeutung`).toContain('Glücksfall');
          expect(built, `${name} ${p.id}: Wort`).toContain('stroke');
        }
        expect(ws(ask), `${p.id}: Beispiel`).toContain(ws(p.ex[0].en).slice(0, 60));
        n++;
      }
    expect(n).toBeGreaterThan(150);
  });
});
