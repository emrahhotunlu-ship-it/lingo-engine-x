import { describe, expect, it } from 'vitest';
import { bandOf } from '../../../src/modules/vocab/domain/band';
import { checkAnswer, type CheckDict, type Target } from '../../../src/modules/vocab/domain/check';
import { checkMeaning } from '../../../src/modules/vocab/domain/flow';
import { applyAnswer, type PlanCtx } from '../../../src/modules/vocab/domain/planner';
import { DEFAULT_CFG, type Form, type LexKind } from '../../../src/modules/vocab/domain/types';
import { sameNumberDe } from '../../../src/modules/vocab/domain/wordForms';
import { translate as tr } from '../../../src/i18n';
import { D, learned, T0 } from './p2World';

// Offensive O1, Befund B7 (Emrah 23.12.2026: „Schutzmechanismen“ → „guardrails“ galt als Fehler). Tabelle typischer Fälle: was ohne Satz fair
// als richtig gelten muss, was im Satz „Wort richtig, andere Form“ ist, und was ein Fehler bleibt.

const WORDS = new Set(['guardian', 'good', 'goods', 'guard', 'rail', 'rails', 'custom', 'customs', 'cost', 'costs', 'sturdy', 'shore', 'shores', 'expense', 'expenses', 'expensive', 'decide', 'decision', 'manager', 'manage', 'brought', 'bring', 'people', 'person', 'complaints', 'complaint', 'criteria', 'the', 'a']);
const dict: CheckDict = { isWord: (w) => WORDS.has(w), misspell: new Map(), confusable: new Map(), toUS: (s) => s.replace(/isation/g, 'ization').replace(/ise\b/g, 'ize').replace(/colour/g, 'color') };
const T = (answer: string, pos: Target['pos'], bare: boolean, k: LexKind = 'w'): Target => ({ answer, k, pos, ...(bare ? { bare: true } : {}) });

type Row = [given: string, answer: string, pos: Target['pos'], bare: string, sentence: string];
// Ausgang, dahinter ggf. der Hinweis: `ok:numSg` = richtig, die Karte hat die Einzahl.
const ROWS: Row[] = [
  // Zahl
  ['guardrails', 'guardrail', 'noun', 'ok:numSg', 'typo:numSg'],
  ['guardrail', 'guardrails', 'noun', 'ok:numPl', 'typo:numPl'],
  ['guard rails', 'guardrail', 'noun', 'ok:numSg', 'typo:numSg'],
  ['guard rail', 'guardrail', 'noun', 'ok:hyphen', 'ok:hyphen'],
  ['shores', 'shore', 'noun', 'ok:numSg', 'typo:numSg'],
  ['companies', 'company', 'noun', 'ok:numSg', 'typo:numSg'],
  ['people', 'person', 'noun', 'ok:numSg', 'typo:numSg'],
  ['criteria', 'criterion', 'noun', 'ok:numSg', 'typo:numSg'],
  ['organisations', 'organization', 'noun', 'ok:numSg', 'typo:numSg'],
  ['code rollback', 'code rollbacks', 'noun', 'ok:numPl', 'typo:numPl'],
  ['the guardrails', 'guardrail', 'noun', 'ok:numSg', 'typo:numSg'],
  // eigene Bedeutung in der Mehrzahl: kein Freibrief
  ['customs', 'custom', 'noun', 'ok:numSg', 'typo:numSg'],
  ['custom', 'customs', 'noun', 'other', 'other'],
  ['good', 'goods', 'noun', 'other', 'other'],
  ['earning', 'earnings', 'noun', 'typo:form', 'typo:form'],
  ['persons', 'person', 'noun', 'ok:numSg', 'typo:numSg'],
  // nicht zählbar, auch ohne Markierung an der Karte
  ['evidences', 'evidence', 'noun', 'plural:plural', 'plural:plural'],
  // „a“ + Mehrzahl ist ein Grammatikfehler
  ['file a complaints', 'file a complaint', null, 'typo:afterA', 'infl:afterA'],
  ['file complaint', 'file a complaint', null, 'ok:article', 'infl:article'],
  // Artikel
  ['a guardrail', 'guardrail', 'noun', 'ok:article', 'ok:article'],
  ['quick recap', 'a quick recap', null, 'ok:article', 'infl:article'],
  ['usual suspect', 'the usual suspect', null, 'ok:article', 'infl:article'],
  // Zeitform und Steigerung
  ['competed', 'compete', 'verb', 'typo:form', 'infl:grammar'],
  ['brought up', 'bring up', 'verb', 'typo:form', 'infl:grammar'],
  ['lay', 'lie', 'verb', 'typo:form', 'infl:grammar'],
  ['find', 'found', 'verb', 'wrong', 'wrong'],
  ['better', 'good', 'adj', 'typo:form', 'infl:grammar'],
  ['sturdy', 'sturdier', 'adj', 'typo:form', 'infl:grammar'],
  // Bindestrich, US/UK
  ['e-mail', 'email', 'noun', 'ok:hyphen', 'ok:hyphen'],
  ['heads up', 'heads-up', 'noun', 'ok:hyphen', 'ok:hyphen'],
  ['follow up', 'follow-up', 'noun', 'typo:form', 'hyph:pos'],
  ['prioritise', 'prioritize', 'verb', 'ok:uk', 'ok:uk'],
  // bleibt ein Fehler
  ['decide', 'decision', 'noun', 'pos:pos', 'pos:pos'],
  ['manager', 'manage', 'verb', 'pos:pos', 'pos:pos'],
  ['expensive', 'expense', 'noun', 'pos:pos', 'pos:pos'],
  ['guardian', 'guardrail', 'noun', 'other', 'other'],
  ['zzzz', 'guardrail', 'noun', 'wrong', 'wrong'],
];

describe('Einzahl/Mehrzahl, Artikel, Zeitform, Bindestrich, US/UK (Tabelle)', () => {
  const run = (g: string, t: Target) => {
    const c = checkAnswer(g, t, dict);
    return c.note ? `${c.outcome}:${c.note}` : c.outcome;
  };
  it.each(ROWS)('%s für %s', (given, answer, pos, bare, sentence) => {
    expect(run(given, T(answer, pos, true))).toBe(bare);
    expect(run(given, T(answer, pos, false))).toBe(sentence);
  });
  it('nicht Zählbares: „informations“ bleibt ein Fehler, auch ohne Satz', () => {
    expect(checkAnswer('informations', { ...T('information', 'noun', true), uncount: true }, dict).outcome).toBe('plural');
  });
});

describe('Folgen: Wort gewusst heißt kein Rückfall', () => {
  const ctx: PlanCtx = { cfg: DEFAULT_CFG, path: 'vocab/guardrail', planned: true, load: () => 0, siblings: new Set() };
  const answer = (form: Form, bare: boolean) => {
    const before = { ...learned('vocab/guardrail', T0 - 10 * D), lv: 3 };
    const check = checkAnswer('guardrails', T('guardrail', 'noun', bare), dict);
    const result = applyAnswer(before, { t: T0, form, outcome: check.outcome, hint: 0, ms: 9000, fk: 2000, sentence: bare ? null : 'x#1' }, ctx);
    const band = bandOf({ check, given: 'guardrails', answer: 'guardrail', de: 'Schutzmechanismen', pos: 'noun', teach: {}, lang: 'de', before, result, planned: true, t: T0, moreSentences: true })!;
    return { before, result, band };
  };
  it('ohne Satz: „Gut“, Stufe sinkt nicht, Überschrift „Richtig“', () => {
    const { before, result, band } = answer('nosent', true);
    expect(result.grade).toBe(3);
    expect(result.lex.lv).toBeGreaterThanOrEqual(before.lv);
    expect(band.verdict).toBe('ok');
    expect(band.why).toMatchObject({ key: 'vmWhyNumOk' });
  });
  it('im Satz: „Wort richtig, andere Form“, Stufe sinkt nicht, Beleg-Tag zählt, keine Wiederkehr in der Runde', () => {
    const { before, result, band } = answer('gap', false);
    expect(result.grade).toBe(2);
    expect(result.lex.lv).toBeGreaterThanOrEqual(before.lv);
    expect(result.lex.lc).toBe(before.lc);
    expect(result.lex.ev.f.length).toBe(before.ev.f.length + 1);
    expect(result.lex.step).toBeNull();
    expect(band.verdict).toBe('form');
    expect(band.why).toMatchObject({ key: 'vmWhyNumSg' });
  });
  it('die Texte gibt es in beiden Sprachen', () => {
    for (const k of ['vmVerdict_form', 'vmWhyNumOk', 'vmWhyNumPl', 'vmWhyNumSg', 'vmWhyForm', 'vmWhyAfterA'] as const) for (const l of ['de', 'en'] as const) expect(tr(l, k, { answer: 'x' }).length).toBeGreaterThan(5);
  });
});

describe('Bedeutung auf Deutsch: Einzahl oder Mehrzahl ist gleich gut', () => {
  it.each([['Frist', 'Fristen'], ['Schutzmechanismus', 'Schutzmechanismen, Leitplanken'], ['Leitplanke', 'Schutzmechanismen, Leitplanken'], ['Verträge', 'Vertrag'], ['Mängel', 'Mangel'], ['Bilder', 'Bild'], ['Kriterium', 'Kriterien'], ['Konten', 'Konto'], ['Risiken', 'Risiko']])('%s für „%s“', (given, de) => {
    expect(checkMeaning(given, de, true).outcome).toBe('ok');
  });
  it('andere Wörter bleiben andere Wörter', () => {
    expect(sameNumberDe('arbeit', 'arbeiter')).toBe(false);
    expect(sameNumberDe('besuch', 'besucher')).toBe(false);
    expect(checkMeaning('Rahmen', 'Umfang', true).outcome).toBe('wrong');
  });
});
