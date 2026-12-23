import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { briefFor } from '../../src/ai/brief';
import { resetAiGate } from '../../src/ai/gate';
import { installSentencesDe, isWholeSentence, knownDe, planSentencesDe, rememberDe, resetSentencesDe, storedDeKeys } from '../../src/ai/sentenceDeStore';
import { exDeKey } from '../../src/domain/srs/exDeKey';
import { initCapabilities, markSampleConfirmed, useCapabilities } from '../../src/platform/capabilities';
import { resetInputQuiet } from '../../src/platform/inputQuiet';
import { sentenceDe, sentencesDe } from '../../src/prompts/sentenceDe';
import { translate } from '../../src/prompts/translate';
import { wordLookup } from '../../src/prompts/wordLookup';

// Offensive O2: Übersetzung an der Karte kurz fragen (sentence-de), Geholtes merken, Sätze der nächsten Karten gesammelt vorab holen.

const A = 'We had to postpone the launch because of the outage.';
const B = 'The figures do not add up this month.';
const C = 'Our team is catching up on the backlog.';
let prompts: string[] = [];
const sample = vi.fn((input: string) => {
  prompts.push(input);
  const n = [...input.matchAll(/^(\d+)\. /gm)].map((m) => [m[1]!, `Das ist Satz ${m[1]} auf Deutsch.`]);
  return Promise.resolve({ text: JSON.stringify(Object.fromEntries(n)), truncated: false, modelTierApplied: 'quick' });
});

const mem = new Map<string, string>();
beforeEach(async () => {
  prompts = [];
  mem.clear();
  vi.stubGlobal('window', {
    claude: { use: (n: string) => Promise.resolve(n === 'sample' ? sample : null) },
    localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: () => null, length: 0 },
  });
  initCapabilities();
  await vi.waitFor(() => expect(useCapabilities.getState().sample).toBe('ready'));
  resetAiGate();
  resetSentencesDe();
  resetInputQuiet();
});
afterEach(() => vi.unstubAllGlobals());

const V = { text: A, from: 'en' as const, register: 'neutral' as const, uiLang: 'de' as const };

describe('kurze Fassung für Karten', () => {
  it('ein englischer Satz geht über sentence-de: weniger als halb so viel Eingabe, nur EIN Feld als Antwort', () => {
    const b = briefFor(translate, V, false);
    expect(b.template.id).toBe('sentence-de');
    expect(b.template.build(V).length).toBeLessThan(translate.build(V).length / 2);
    expect(sentenceDe.schema(V).parse({ de: 'Wir mussten den Start verschieben.' })).toMatchObject({ translation: 'Wir mussten den Start verschieben.', alternatives: [] });
    expect(sentenceDe.schema(V).safeParse({ de: A }).success).toBe(false);
  });
  it('andere Vorlagen, andere Richtung und einzelne Wörter bleiben, wie sie sind', () => {
    expect(briefFor(translate, { ...V, from: 'de' }, false).template).toBe(translate);
    expect(briefFor(translate, { ...V, text: 'backlog' }, false).template).toBe(translate);
    expect(briefFor(wordLookup, { word: 'x', sentence: A, uiLang: 'de' }, false).template).toBe(wordLookup);
  });
  it('einmal geholt = sofort da, auch nach dem Neuladen; „Erneut“ fragt frisch', () => {
    const b = briefFor(translate, V, false);
    b.keep({ translation: 'Wir mussten den Start verschieben.', register: 'neutral', alternatives: [], notes: [], terms: [] });
    resetSentencesDe();
    expect(briefFor(translate, V, false).known?.translation).toBe('Wir mussten den Start verschieben.');
    expect(briefFor(translate, V, true).known).toBeNull();
  });
  it('die Ablage bleibt klein', () => {
    rememberDe(Array.from({ length: 350 }, (_, i) => [`Sentence number ${i} is here.`, `Satz ${i}`] as const));
    expect(JSON.parse(mem.get('lx:satz-de')!)).toHaveLength(300);
    expect(knownDe('Sentence number 0 is here.')).toBeNull();
    expect(knownDe('Sentence number 349 is here.')).toBe('Satz 349');
  });
});

describe('Vorab holen', () => {
  it('nur ganze Sätze', () => {
    expect(isWholeSentence(A)).toBe(true);
    for (const s of ['postpone', 'sign off on', 'We had to', 'We had to ___ the launch.']) expect(isWholeSentence(s)).toBe(false);
  });

  it('nichts ohne beantwortete Nutzer-Frage; danach EINE Anfrage für alle Sätze ohne gespeicherte Übersetzung', async () => {
    const off = installSentencesDe(() => new Set([exDeKey(B)]));
    planSentencesDe(['postpone', A, B, C, A]);
    await new Promise((r) => setTimeout(r, 30));
    expect(prompts).toHaveLength(0);
    markSampleConfirmed();
    await vi.waitFor(() => expect(knownDe(C)).toBe('Das ist Satz 2 auf Deutsch.'));
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('[sentences-de@1]');
    expect(prompts[0]).not.toContain(B);
    planSentencesDe([A, C]);
    await new Promise((r) => setTimeout(r, 30));
    expect(prompts).toHaveLength(1);
    off();
  });

  it('gespeicherte Übersetzungen der Karte: exDe, Sätze mit eigener Übersetzung, weitere Bedeutungen', () => {
    const k = storedDeKeys([{ exDe: { [exDeKey(A)]: 'x' }, wx: [{ en: B, de: 'y' }], mns: [{ ex: 'Our [team] is catching up on the backlog.', exDe: 'z' }], xEx: [{ en: 'No German here at all.' }] }]);
    expect(k).toEqual(new Set([exDeKey(A), exDeKey(B), exDeKey(C)]));
  });

  it('eine unbrauchbare Zeile kostet nur diese Zeile', () => {
    const sc = sentencesDe.schema({ sentences: [A, B] });
    expect(sc.parse({ 1: 'Wir mussten den Start verschieben.', 2: B })).toEqual({ de: ['Wir mussten den Start verschieben.', null] });
    expect(sc.safeParse({}).success).toBe(false);
  });
});
