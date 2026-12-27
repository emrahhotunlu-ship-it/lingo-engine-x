import { expect, test, type Page } from '@playwright/test';
import { bootAt, screen } from './fixtures';

// Lernplattform 2.0 §7 / §10.4 P1 (Abnahme): „Grün heißt richtig“ und „Ausgewählt ist nicht Richtig“ in allen
// 2 Akzenten × 3 Modi × 3 Farb-Stufen (ohne · A · B an `data-farbe`, Emrah 27.12.2026). Geprüft werden berechnete Stile von Bausteinen mit den
// Klassen der App; die Farben kommen aus den Tokens (`--lx-ok*` → `--ok`), nie aus dem Akzent.

const ACCENTS = ['lilac', 'graphite'] as const;
const THEMES = ['dark', 'dim', 'light'] as const;
/** '' = ohne Attribut (Stand 23.12.: richtig = Graphit); 'a'/'b' = richtig grün, falsch rot. */
const STUFEN = ['', 'a', 'b'] as const;

type Probe = {
  tokens: Record<'ok' | 'okText' | 'okSoft' | 'fg' | 'lineStrong' | 'nearSoft' | 'wrong', string>;
  verdict: string;
  choiceCorrect: { border: string; bg: string; mark: string };
  choiceSelected: { border: string; bg: string; width: string };
  gapCorrect: { bg: string; shadow: string };
  spotSelected: { bg: string; shadow: string };
  tileSelected: { border: string; bg: string };
  tileOk: { border: string; bg: string };
  /** UX-Audit U1 „Falsch ist nie grün“: aufgedeckte Lösung, eigene falsche Antwort, gesuchte Option nach falscher Wahl. */
  wrongSide: { gapReveal: string[]; revealText: string; given: string; choiceAnswer: string[]; chipAnswer: string[]; tapAnswer: string[]; soll: string[]; mark: string };
};

async function probe(page: Page, theme: string, accent: string, stufe: string): Promise<Probe> {
  return page.evaluate(
    ([th, acc, st]) => {
      const root = document.documentElement;
      root.dataset.theme = th;
      root.dataset.accent = acc;
      if (st) root.dataset.farbe = st;
      else delete root.dataset.farbe;
      const host = document.createElement('div');
      host.id = 'lx-probe';
      host.className = 'lx-exercise';
      host.innerHTML = `
        <span id="p-ok" style="color:var(--lx-ok);background:var(--lx-ok-soft);border:2px solid var(--lx-fg)"></span>
        <span id="p-oktext" style="color:var(--lx-ok-text)"></span>
        <span id="p-fg" style="color:var(--lx-fg);background:var(--lx-line-strong);border:2px solid var(--lx-ok);outline-color:var(--lx-near-soft)"></span>
        <span id="p-near" style="color:var(--lx-wrong);background:var(--lx-near-soft)"></span>
        <p id="p-verdict" class="text-ok-text">Richtig</p>
        <button id="c-correct" class="lx-choice" data-state="correct" aria-pressed="true"><span class="lx-choice-mark" data-mark="correct">✓</span></button>
        <button id="c-sel" class="lx-choice" aria-pressed="true"></button>
        <span id="g-correct" class="lx-gap" data-state="correct"></span>
        <span id="s-sel" class="lx-spot" data-selected></span>
        <span id="t-sel" class="lx-tile" data-selected></span>
        <span id="t-ok" class="lx-tile" data-state="ok"></span>
        <span id="g-reveal" class="lx-gap" data-state="reveal"><span id="g-given" class="lx-gap-given">mine</span><span id="g-reveal-text" class="lx-gap-reveal">answer</span></span>
        <span id="d-soll" class="lx-soll">answer</span>
        <span id="m-mark" class="lx-mark">word</span>
        <button id="c-answer" class="lx-choice" data-state="answer"></button>
        <button id="x-answer" class="cx-chip" data-state="answer"></button>
        <button id="f-answer" class="lx-fm-tap" data-state="answer"></button>`;
      document.body.appendChild(host);
      const q = (id: string) => getComputedStyle(host.querySelector(`#${id}`) as HTMLElement);
      const out: Probe = {
        tokens: { ok: q('p-ok').color, okText: q('p-oktext').color, okSoft: q('p-ok').backgroundColor, fg: q('p-fg').color, lineStrong: q('p-fg').backgroundColor, nearSoft: q('p-near').backgroundColor, wrong: q('p-near').color },
        verdict: q('p-verdict').color,
        choiceCorrect: { border: q('c-correct').borderTopColor, bg: q('c-correct').backgroundColor, mark: q('c-correct').getPropertyValue('color') },
        choiceSelected: { border: q('c-sel').borderTopColor, bg: q('c-sel').backgroundColor, width: q('c-sel').borderTopWidth },
        gapCorrect: { bg: q('g-correct').backgroundColor, shadow: q('g-correct').boxShadow },
        spotSelected: { bg: q('s-sel').backgroundColor, shadow: q('s-sel').boxShadow },
        tileSelected: { border: q('t-sel').borderTopColor, bg: q('t-sel').backgroundColor },
        tileOk: { border: q('t-ok').borderTopColor, bg: q('t-ok').backgroundColor },
        wrongSide: {
          gapReveal: [q('g-reveal').backgroundColor, q('g-reveal').boxShadow],
          revealText: q('g-reveal-text').color,
          given: q('g-given').color,
          choiceAnswer: [q('c-answer').borderTopColor, q('c-answer').backgroundColor],
          chipAnswer: [q('x-answer').borderTopColor, q('x-answer').backgroundColor],
          tapAnswer: [q('f-answer').color, q('f-answer').backgroundColor],
          soll: [q('d-soll').color, q('d-soll').backgroundColor, q('g-reveal-text').backgroundColor],
          mark: q('m-mark').backgroundColor,
        },
      };
      host.remove();
      return out;
    },
    [theme, accent, stufe] as const,
  );
}

/** Farbigkeit einer berechneten Farbe (`oklch(L C H)` bzw. `rgb(…)`): Chroma bzw. Spannweite der Kanäle. */
const colourful = (c: string): boolean => {
  const ok = /oklch\(\s*[\d.]+%?\s+([\d.]+)/.exec(c);
  if (ok) return Number(ok[1]) > 0.05;
  const rgb = /rgba?\((\d+), (\d+), (\d+)/.exec(c);
  return !!rgb && Math.max(...rgb.slice(1, 4).map(Number)) - Math.min(...rgb.slice(1, 4).map(Number)) > 25;
};

for (const accent of ACCENTS) {
  for (const theme of THEMES) {
    test(`Richtig trägt die Richtig-Farbe (ohne Stufe Graphit, in A und B Grün), Ausgewählt ist neutral: ${accent} / ${theme}`, async ({ page }) => {
      await bootAt(page, { name: 'today' }, { theme });
      await screen(page, 'today');
      for (const stufe of STUFEN) {
        await test.step(`Farbe „${stufe || 'ohne'}“`, async () => {
          const p = await probe(page, theme, accent, stufe);
          expect(colourful(p.tokens.ok)).toBe(stufe !== '');
          expect(colourful(p.wrongSide.mark)).toBe(stufe !== '');
          // Richtig: die Schrift der Urteilszeile trägt `--lx-ok-text`, Option und Lücke `--lx-ok` auf `--lx-ok-soft`.
          expect(p.verdict).toBe(p.tokens.okText);
          expect(p.choiceCorrect.border).toBe(p.tokens.ok);
          expect(p.choiceCorrect.bg).toBe(p.tokens.okSoft);
          expect(p.gapCorrect.bg).toBe(p.tokens.okSoft);
          expect(p.gapCorrect.shadow).toContain(p.tokens.ok);
          expect(p.tileOk.border).toBe(p.tokens.ok);
          expect(p.tileOk.bg).toBe(p.tokens.okSoft);
          // Ausgewählt: neutraler Rahmen in der Schriftfarbe, Fläche `--lx-line-strong`, nie `--lx-ok`.
          expect(p.choiceSelected.border).toBe(p.tokens.fg);
          expect(p.choiceSelected.border).not.toBe(p.tokens.ok);
          expect(p.choiceSelected.bg).toBe(p.tokens.lineStrong);
          expect(p.choiceSelected.width).toBe('2px');
          expect(p.choiceSelected.bg).not.toBe(p.choiceCorrect.bg);
          expect(p.choiceSelected.border).not.toBe(p.choiceCorrect.border);
          expect(p.spotSelected.shadow).not.toContain(p.tokens.ok);
          expect(p.tileSelected.border).toBe(p.tokens.fg);
          expect(p.tileSelected.bg).toBe(p.tokens.lineStrong);
          // Die eigene falsche Eingabe trägt nie die Richtig-Farbe.
          const w = p.wrongSide;
          expect(w.given).not.toBe(p.tokens.okText);
          expect(w.given).not.toBe(p.tokens.ok);
          const green = [p.tokens.ok, p.tokens.okSoft, p.tokens.okText];
          if (stufe === '') {
            // Ohne Stufe (UX-Audit U1): die Lösung neben einer falschen Antwort bleibt neutral, nur die Option trägt einen Rahmen in der Richtig-Farbe.
            for (const c of [...w.gapReveal, w.revealText, ...w.chipAnswer, ...w.tapAnswer]) for (const g of green) expect(c).not.toContain(g);
            for (const c of w.choiceAnswer) expect(c).not.toContain(p.tokens.okSoft);
          } else {
            // A und B (Emrah 27.12.2026: „kein Grün kein rot nix“): die Lösung ist überall grün hinterlegt, die eigene falsche Eingabe rot. Die Lücke
            // selbst bekommt neben einer falschen Antwort keine grüne Linie – grün ist die Lösung, nicht das Ergebnis.
            expect(w.given).toBe(p.tokens.wrong);
            expect(w.revealText).toBe(p.tokens.ok);
            expect(w.soll).toEqual([p.tokens.ok, p.tokens.okSoft, p.tokens.okSoft]);
            expect(w.choiceAnswer).toEqual([p.tokens.ok, p.tokens.okSoft]);
            for (const c of [w.chipAnswer[1], w.tapAnswer[1]]) expect(c).toBe(p.tokens.okSoft);
            for (const c of w.gapReveal) for (const g of green) expect(c).not.toContain(g);
          }
        });
      }
    });
  }
}
