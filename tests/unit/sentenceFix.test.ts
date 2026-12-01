import { describe, expect, it } from 'vitest';
import { sameSentence, sentenceFix } from '../../src/domain/grammar/sentenceFix';
import { mistakeWhy, mistakeWhySchema, type MistakeWhyVars } from '../../src/prompts/mistakeWhy';
import { mistakeWhyReply } from '../../src/platform/dev/canned/mistakeWhy';
import { grammarWrite } from '../../src/domain/grammar/write';
import { defaultTopic, topicById } from '../../src/domain/content';
import { answer } from './learnHelpers';

// Satzkorrektur (Emrah 01.12.2026, Option A): „Du / Richtig“ mit markierter Abweichung, Zielfehler erkannt, Claude prüft genau die Abweichung.

// Die echte Aufgabe (toolkit.json) sagt „login credentials“; „access data“ (Zugangsdaten) ist eine Lehnübersetzung und kommt nur als Antwort vor.
const PROMPT = 'Having sign the contract, the customer received the login credentials.';
const ANSWER = 'Having signed the contract, the customer received the login credentials.';

describe('sentenceFix: Zielfehler und Abweichung woanders', () => {
  it('Emrahs Fall: Zielfehler richtig verbessert, Abweichung customer → client', () => {
    const f = sentenceFix(PROMPT, ANSWER, 'Having signed the contract, the client received the login credentials.');
    expect(f.target).toEqual({ du: 'sign', richtig: 'signed' });
    expect(f.fixed).toBe(true);
    expect(f.elsewhere).toEqual([{ du: 'client', richtig: 'customer' }]);
  });
  it('mehrere Abweichungen woanders (Lehnübersetzung „access data“ als Antwort), Satzzeichen am Rand zählen nicht', () => {
    const f = sentenceFix(PROMPT, ANSWER, 'Having signed the contract, the client received the access data.');
    expect(f.fixed).toBe(true);
    expect(f.elsewhere).toEqual([
      { du: 'client', richtig: 'customer' },
      { du: 'access data', richtig: 'login credentials' },
    ]);
  });
  it('Groß-/Kleinschreibung, Satzzeichen und Leerzeichen sind tolerant', () => {
    const f = sentenceFix(PROMPT, ANSWER, '  having SIGNED the contract the customer   received the login credentials ');
    expect(f.fixed).toBe(true);
    expect(f.elsewhere).toEqual([]);
  });
  it('Zielfehler nicht verbessert → fixed false, die übrige Abweichung bleibt in elsewhere', () => {
    const f = sentenceFix(PROMPT, ANSWER, 'Having signing the contract, the client received the login credentials.');
    expect(f.fixed).toBe(false);
    expect(f.elsewhere).toEqual([{ du: 'client', richtig: 'customer' }]);
  });
  it('unveränderter Satz → nicht verbessert, keine weitere Abweichung', () => {
    const f = sentenceFix(PROMPT, ANSWER, PROMPT);
    expect(f.fixed).toBe(false);
    expect(f.elsewhere).toEqual([]);
  });
  it('fehlendes Wort als Zielfehler („look forward to hearing“)', () => {
    const p = 'We look forward hearing from you soon.';
    const a = 'We look forward to hearing from you soon.';
    expect(sentenceFix(p, a, 'We look forward to hearing from you shortly.')).toEqual({ target: { du: '', richtig: 'to' }, fixed: true, elsewhere: [{ du: 'shortly', richtig: 'soon' }] });
    expect(sentenceFix(p, a, 'We look forward hearing from you.').fixed).toBe(false);
  });
  it('Wort zu viel als Zielfehler („discuss about“)', () => {
    const p = 'We need to discuss about the budget today.';
    const a = 'We need to discuss the budget today.';
    expect(sentenceFix(p, a, 'We need to discuss the budget now.')).toEqual({ target: { du: 'about', richtig: '' }, fixed: true, elsewhere: [{ du: 'now', richtig: 'today' }] });
    expect(sentenceFix(p, a, 'We need to discuss about the budget today.').fixed).toBe(false);
  });
  it('fehlendes und zusätzliches Wort woanders', () => {
    const f = sentenceFix(PROMPT, ANSWER, 'Having signed the contract, the customer quickly received login credentials.');
    expect(f.fixed).toBe(true);
    expect(f.elsewhere).toEqual([
      { du: 'quickly', richtig: '' },
      { du: '', richtig: 'the' },
    ]);
  });
  it('ohne Antwort oder ohne Zielfehler', () => {
    expect(sentenceFix(PROMPT, ANSWER, '  ').fixed).toBeNull();
    expect(sentenceFix(ANSWER, ANSWER, 'Having signed the deal, the customer received the login credentials.')).toEqual({ target: null, fixed: null, elsewhere: [{ du: 'deal', richtig: 'contract' }] });
  });
  it('sameSentence: gleich trotz Groß/klein und Satzzeichen', () => {
    expect(sameSentence('having sign the contract the customer received the login credentials', PROMPT)).toBe(true);
    expect(sameSentence(ANSWER, PROMPT)).toBe(false);
    expect(sameSentence('', '')).toBe(false);
  });
});

describe('mistake-why@2 Satzform (Urteil ok + Erklärung genau zur Abweichung)', () => {
  const given = 'Having signed the contract, the client received the login credentials.';
  const v: MistakeWhyVars = {
    task: PROMPT,
    given,
    answer: ANSWER,
    accepted: [],
    du: 'client',
    richtig: 'customer',
    known: 'Nach „Having“ folgt die 3. Verbform.',
    pattern: { name: 'Perfect participle clause', form: 'Having + past participle' },
    sentence: { target: { du: 'sign', richtig: 'signed', fixed: true }, devs: [{ du: 'client', richtig: 'customer' }] },
    uiLang: 'de',
  };
  it('Prompt nennt Zielfehler (verbessert) und Abweichung, keine Lücken-Regeln', () => {
    const p = mistakeWhy.build(v);
    expect(p.startsWith('[mistake-why@2]')).toBe(true);
    expect(p).toContain('Target mistake of the task: "sign" → "signed" (the learner fixed it correctly)');
    expect(p).toContain('Differences from the model answer: "client" instead of "customer"');
    expect(p).toContain('"ok"');
    expect(p).not.toContain('nochmal: ONE new business sentence');
  });
  it('Nein mit Erklärung zur Abweichung (bis 3 Sätze) ist gültig', () => {
    const r = mistakeWhySchema(v).safeParse({
      ok: false,
      fitsGoal: true,
      warum: {
        de: '„signed“ ist richtig. „client“ ist hier ein anderes Wort für den Kunden im Vertrag. Im Satz steht „customer“, weil es um Endkunden geht.',
        en: '“signed” is right. “client” is a different word here. The sentence uses “customer” because it is about end customers.',
      },
      nochmal: { en: 'ignored ___', answer: 'x' },
    });
    expect(r.success).toBe(true);
    expect(r.success && r.data).toMatchObject({ ok: false, fitsGoal: true, nochmal: null });
  });
  it('Nein ohne die abweichenden Wörter → Schemafehler (genau ein Neuversuch im KI-Tor)', () => {
    const r = mistakeWhySchema(v).safeParse({ ok: false, warum: { de: 'Nach „Having“ steht die dritte Verbform.', en: 'After “Having” use the past participle.' } });
    expect(r.success).toBe(false);
  });
  it('mehr als drei Sätze → Schemafehler', () => {
    const r = mistakeWhySchema(v).safeParse({ ok: false, warum: { de: '„client“ ist falsch. Eins. Zwei. Drei.', en: '“client” is wrong. One. Two. Three.' } });
    expect(r.success).toBe(false);
  });
  it('Ja: ok true, fitsGoal fehlt → aus dem Zielfehler (verbessert = getroffen)', () => {
    const r = mistakeWhySchema(v).safeParse({ ok: 'true', warum: { de: 'Auch „client“ passt hier, es meint denselben Kunden.', en: '“client” also works here; it means the same customer.' } });
    expect(r.success && r.data).toMatchObject({ ok: true, fitsGoal: true, nochmal: null });
  });
  it('Prompt: Synonym nur mit gleicher Bedeutung und gleichem Register, Zielfehler zuerst bestätigen, wichtigste Abweichung zuerst', () => {
    const p = mistakeWhy.build(v);
    expect(p).toContain('A synonym is fine only if it keeps meaning AND register in this business context, e.g. customer/client, agreement/contract');
    expect(p).toContain('a German calque');
    expect(p).toContain('If the target mistake is fixed, confirm it first in a few words.');
    expect(p).toContain('Explain the most important difference first');
    expect(p).toContain('Name the German habit only if it is a real transfer; never invent one.');
    expect(p).not.toContain('for each difference');
  });
  it('Testantwort der Entwicklungsumgebung: customer/client → Ja, eine andere Abweichung → Nein mit dem Wort', () => {
    const yes = mistakeWhySchema(v).safeParse(JSON.parse(mistakeWhyReply(mistakeWhy.build(v))));
    expect(yes.success && yes.data.ok).toBe(true);
    const v2 = { ...v, given: 'Having signed the contract, the customer received the access data.', sentence: { ...v.sentence!, devs: [{ du: 'access data', richtig: 'login credentials' }] } };
    const no = mistakeWhySchema(v2).safeParse(JSON.parse(mistakeWhyReply(mistakeWhy.build(v2))));
    expect(no.success && no.data.ok).toBe(false);
    expect(no.success && no.data.warum.de).toContain('access data');
  });
});

describe('Buchung „Zielfehler verbessert, Abweichung woanders“ (aside)', () => {
  const tp = topicById('c1-participle');
  const base = { ...defaultTopic(tp as NonNullable<typeof tp>), n: 4, c: 3, p: 0.5, last: 1, recent: [1, 1], errors: [] };
  const mk = (extra: Record<string, unknown>) =>
    answer({ t: 5, given: 'Having signed the contract, the customer received the access data.', verdict: 'wrong', ...extra }, { topic: 'c1-participle', type: 'correct', prompt: PROMPT, answer: ANSWER, pat: 'cp.having' });
  it('ohne BKT-Schritt, ohne Musterbeleg und ohne Fehlersatz; zählt nur die Antwort', () => {
    const w = grammarWrite(base, mk({ aside: true }));
    if (w.kind !== 'update') throw new Error('update erwartet');
    expect(w.patch.p).toBeUndefined();
    expect(w.patch.due).toBeUndefined();
    expect(w.patch.hist).toBeUndefined();
    expect(w.patch.pats).toBeUndefined();
    expect(w.patch.recent).toBeUndefined();
    expect(w.patch.errors).toBeUndefined();
    expect(w.patch.n).toBe(5);
    expect(w.patch.seen).toBeDefined();
  });
  it('ohne aside: falsch mit BKT-Schritt und Fehlersatz (unverändert)', () => {
    const w = grammarWrite(base, mk({}));
    if (w.kind !== 'update') throw new Error('update erwartet');
    expect(w.patch.p).toBeDefined();
    expect(Array.isArray(w.patch.errors) && w.patch.errors.length).toBe(1);
  });
  it('Claudes Ja mit Ziel (Art alt, kein alt-Flag): voll richtig gebucht', () => {
    const w = grammarWrite(base, mk({ verdict: 'correct', judged: 'ai', fit: { by: 'ai', pv: 'mistake-why@2', a: 'x' } }));
    if (w.kind !== 'update') throw new Error('update erwartet');
    expect(w.patch.p).toBeDefined();
    expect(w.patch.c).toBe(4);
    expect(w.patch.errors).toBeUndefined();
  });
});
