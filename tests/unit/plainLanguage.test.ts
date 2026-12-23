import { describe, expect, it } from 'vitest';
import { patternsOf, topicsWithPatterns, v2Tasks } from '../../src/domain/grammar/patterns';
import { explainTerms, termExplainer, termsIn, unexplained } from '../../src/domain/grammar/terms';
import { bookTasks } from '../../src/domain/grammar/bookContent';
import { seedTasks } from '../../src/domain/grammar/tasks';

// Offensive O4 (Emrah 23.12.2026: „Passiv Partizip … keine Ahnung was das ist“): kein Grammatikbegriff ohne Erklärung im selben Bild.

const LANGS = ['de', 'en'] as const;
const pats = topicsWithPatterns().flatMap((t) => patternsOf(t)!.patterns.map((p) => ({ ...p, topic: t })));

describe('Alltagssprache', () => {
  it('jedes Muster hat Alltagsname, Fachname und Aussage; Name und Aussage kommen ohne Fachwort aus', () => {
    expect(pats.length).toBeGreaterThan(200);
    for (const p of pats)
      for (const l of LANGS) {
        expect(p.tech?.[l], p.id).toBeTruthy();
        expect(p.say?.[l], p.id).toBeTruthy();
        expect(termsIn(p.name[l], l).map((h) => h.id), `${p.id} ${p.name[l]}`).toEqual([]);
        expect(termsIn(p.say![l], l).map((h) => h.id), `${p.id} ${p.say![l]}`).toEqual([]);
        expect(p.name[l].length, p.name[l]).toBeLessThanOrEqual(64);
      }
    for (const l of LANGS) for (const t of topicsWithPatterns()) {
      const names = patternsOf(t)!.patterns.map((p) => p.name[l]);
      expect(new Set(names).size, t).toBe(names.length);
    }
  });

  it('Muster-Karte (Formel, Regel, Falle, Frage): nach dem Erklärer steht kein Begriff ohne Erklärung, jede Klammer nur einmal', () => {
    let before = 0;
    for (const p of pats)
      for (const l of LANGS) {
        const card = [p.form[l], p.use[l], p.trap.cause[l], p.nudge[l], ...(p.contrast ? [p.contrast.diff[l]] : [])];
        before += unexplained(card, l).length;
        const ex = termExplainer(l);
        const after = card.map(ex);
        expect(unexplained(after, l), p.id).toEqual([]);
        // Zweimal angewandt ändert sich nichts.
        const again = termExplainer(l);
        expect(after.map(again)).toEqual(after);
      }
    expect(before).toBeGreaterThan(500);
  });

  it('Aufgaben-Erklärungen: nach dem Erklärer steht kein Begriff ohne Erklärung', () => {
    const texts: string[] = [];
    for (const t of v2Tasks()) texts.push(t.why.ok.de, ...t.why.wrong.map((x) => x.de));
    for (const t of bookTasks()) texts.push(t.why.ok.de, ...t.why.wrong.map((x) => x.de));
    for (const t of seedTasks()) if (t.expl.de) texts.push(t.expl.de);
    expect(texts.length).toBeGreaterThan(3000);
    for (const x of texts) expect(unexplained([explainTerms(x, 'de')], 'de'), x).toEqual([]);
  });

  it('setzt das Mini-Beispiel beim ersten Vorkommen je Karte, lässt Vorhandenes stehen', () => {
    const ex = termExplainer('de');
    expect(ex('Danach steht das Partizip.')).toBe('Danach steht das Partizip (done, signed).');
    expect(ex('Das Partizip bleibt gleich.')).toBe('Das Partizip bleibt gleich.');
    expect(explainTerms('Hier steht das Past Perfect (had signed).', 'de')).toBe('Hier steht das Past Perfect (had signed).');
    expect(explainTerms('Das „Passiv“ passt.', 'de')).toBe('Das „Passiv“ (is done, was signed) passt.');
    expect(explainTerms('Nice subject line', 'de')).toBe('Nice subject line');
    // In einer Klammer: Doppelpunkt statt Klammer in der Klammer (Prüfbefund english-teacher).
    expect(explainTerms('Ein Fahrplan gibt sie vor (Present Simple).', 'de')).toBe('Ein Fahrplan gibt sie vor (Present Simple: do, signs).');
    expect(explainTerms('Das Partizip Präsens von grow.', 'de')).toBe('Das Partizip Präsens (using, knowing) von grow.');
    expect(explainTerms('Vor der Lücke steht report als Bezugswort.', 'de')).toContain('das Wort davor');
    expect(explainTerms('The bare infinitive follows.', 'en')).toBe('The bare infinitive (do, sign) follows.');
  });
});
