import { describe, expect, it } from 'vitest';
import { patternPracticed } from '../../../src/domain/apply/bridge';
import { patternById, topicsWithPatterns, patternsOf } from '../../../src/domain/grammar/patterns';
import { bridgeExample, signalSpan, splitMark } from '../../../src/modules/apply/domain/bridgeExample';
import { bridgeOutItem, countsFreeUse, type BridgeRun } from '../../../src/modules/apply/domain/bridgeResult';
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
  pat: { id: 'cp.pp', name: cpPP.name.en, form: cpPP.form.en, use: cpPP.use.en, example: cpPP.ex[0]?.en ?? '' },
  situation: 'A prospect asks how secure your cloud is. It is hosted in Germany and certified.',
  starter: 'Short answer: very secure. …',
  uiLang: 'de',
  ...o,
});
const reply = (v: BridgeHelpVars): unknown => JSON.parse(applyBridgeHelpReply(applyBridgeHelp.build(v)));

describe('apply-bridge-help@1', () => {
  it('Vorlage: Kopfzeile, Stufe quick, 24 h zwischengespeichert, registriert; Prompt enthält Wort mit Bedeutung und Muster mit Formel, Zweck und Beispiel', () => {
    const p = applyBridgeHelp.build(vars());
    expect(p.split('\n')[0]).toBe('[apply-bridge-help@1]');
    expect(applyBridgeHelp.tier).toBe('quick');
    expect(applyBridgeHelp.cache).toEqual({ gcTime: 86_400_000 });
    expect(TEMPLATES.some((t) => t.id === 'apply-bridge-help' && t.version === 1)).toBe(true);
    expect(p).toContain('Target word: postpone (word; meaning: verschieben)');
    expect(p).toContain('Target pattern: cp.pp: past participle · passive meaning | form: past participle alone, something is done to the subject');
    expect(p).toContain('| use: Stands for a passive without a helper verb');
    expect(p).toContain("example: Based on last year's data, the forecast looks realistic.");
    expect(p).toContain('8 to 18 words');
    expect(p).toContain('American business English');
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
  it('cp.pp: Beispiel aus dem Berufsalltag mit Übersetzung, das Signalwort „Based on“ ist hervorgehoben; fest je Wort und Muster', () => {
    const ex = bridgeExample(cpPP, 'vocab/achieve|cp.pp');
    expect(ex).toEqual({ en: "Based on last year's data, the forecast looks realistic.", de: 'Auf Basis der Daten vom letzten Jahr wirkt die Prognose realistisch.', mark: [0, 8] });
    expect(bridgeExample(cpPP, 'vocab/achieve|cp.pp')).toEqual(ex);
    expect(splitMark(ex?.en ?? '', ex?.mark ?? null)).toEqual({ before: '', mid: 'Based on', after: " last year's data, the forecast looks realistic." });
  });

  it('jedes Muster mit Beispielen hat ein Beispiel; ohne Signalwort im Satz keine Hervorhebung; Alltag nur, wenn es nichts aus dem Beruf gibt', () => {
    let n = 0;
    for (const topic of topicsWithPatterns())
      for (const p of patternsOf(topic)?.patterns ?? []) {
        const ex = bridgeExample(p, `w|${p.id}`);
        expect(ex, p.id).not.toBeNull();
        if (ex?.mark) expect(p.signals.some((s) => ex.en.slice(ex.mark?.[0], ex.mark?.[1]).toLowerCase() === s.toLowerCase().replace(/’/g, "'")), p.id).toBe(true);
        if (p.ex.some((e) => e.ctx !== 'talk')) expect(p.ex.find((e) => e.en === ex?.en)?.ctx, p.id).not.toBe('talk');
        n++;
      }
    expect(n).toBeGreaterThan(20);
    const plain = { ex: [{ en: 'Raised in a small town, she found the city loud.', ctx: 'talk' as const }, { en: 'We talked.', de: 'Wir sprachen.', ctx: 'talk' as const }], signals: ['given'] };
    expect(bridgeExample(plain, 'x')).toEqual({ en: 'We talked.', de: 'Wir sprachen.', mark: null });
    expect(bridgeExample({ ex: [], signals: [] }, 'x')).toBeNull();
  });

  it('Signalwort nur als ganzes Wort', () => {
    expect(signalSpan('Given the delay, we wait.', ['given'])).toEqual([0, 5]);
    expect(signalSpan('The forgiven debt is gone.', ['given'])).toBeNull();
    expect(splitMark('abc', [2, 9])).toEqual({ before: 'abc', mid: '', after: '' });
  });
});

describe('Muster-Auswahl und Hilfe in der Wertung', () => {
  it('Muster von heute nur, wenn im Grammatik-Teil schon geübt (mindestens eine Antwort, oder Thema der alten App); der Einführungstag allein reicht nicht', () => {
    const docs: [string, Record<string, unknown>][] = [
      ['c1-participle', { pats: { 'cp.having': { n: 3, c: 2, k: 3, r: 3, dd: [] }, 'cp.pp': { n: 0, c: 0, k: 0, r: 0, dd: [], i: '2026-12-01' } } }],
    ];
    expect(patternPracticed(docs, 'cp.having', 'c1-participle')).toBe(true);
    expect(patternPracticed(docs, 'cp.pp', 'c1-participle')).toBe(false);
    expect(patternPracticed(docs, 'cp.subject', 'c1-participle')).toBe(false);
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
    const helped = bridgeOutItem({ ...run, helped: true });
    expect((helped.fb as Record<string, unknown>).h).toBe(1);
    expect(helped.ok).toBe(true);
  });
});
