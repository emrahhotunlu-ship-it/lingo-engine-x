import { describe, expect, it } from 'vitest';
import { grammarExplanation, filledSentence } from '../../src/domain/grammar/explain';
import { exampleSpans, markParts, patternOf, patternsOf, promptPattern, topicsWithPatterns, techName } from '../../src/domain/grammar/patterns';
import { mistakeWhy } from '../../src/prompts/mistakeWhy';
import { allSeedTasks } from '../../src/domain/grammar/tasks';

// Stimmigkeits-Test (Polierrunde 2 Q2 Punkt 3, docs/umbau/politur-2/plan.md): Je Kartenart kommen Aufgabe, Markierung, Lösung, Warum und Claude-Auftrag
// aus EINER Quelle. Bestandsliste (woher was kommt):
//   Wort-Karte (Lücke, Bedeutung, Auswahl, ohne Satz):  gefragte Bedeutung = `cardOf` (meaningFor) → Karte, Wortkarte der Rückmeldung (`viewOf`),
//                                                       Satz und Lücke aus den Sätzen DIESER Bedeutung.
//   Grammatik (Lücke, Auswahl, Satzkorrektur, Umformung, Fehler finden, Bedeutungspaar, Buch A/B):  Muster = `patternOf(task)` → Erklär-Karte,
//                                                       Regel-Karte, Beispiele, Claude-Auftrag (`mistake-why`/`explain-answer` bekommen `pattern` daraus).
//                                                       `mistake-why` bekommt das Muster über `promptPattern(task)` (= `patternOf`), Test unten.
//   Eigener Satz (Anwenden):  Muster = `patternById(target.pat)` → Zeilen über dem Feld, Musterbeispiel (Stelle `ex.mark`), Claude-Aufträge `apply-bridge`
//                                                       und `apply-bridge-help` über `bridgeAskVars`/`bridgeHelpVars` (Test: tests/unit/apply/bridgeHelp.test.ts).
// Dauer-Tests je Emrah-Kommentar: stroke (gefragt ≠ erklärt, 10.12.), treat (Satz und Übersetzung derselben Bedeutung), Regel-Karte (08.11.),
// „already“ statt „had … closed“ (Plan B2).

describe('Musterbeispiele: die Musterform ist markiert, nie nur ein Signalwort', () => {
  // Diese Beispiele zeigen das Muster laut Lehrer-Gegenlesung (12.12.2026) nicht; sie bleiben ohne Markierung, bis der Satz ersetzt ist.
  const WITHOUT = new Set(['art.zero#1', 'rc.that-what#2', 'fp.would-narr#1', 'pp.first-time#1', 'qn.number#2']);

  it('jedes Beispiel hat eine gesetzte Stelle, die im Satz steht (Teile der Reihe nach)', () => {
    let n = 0;
    for (const topic of topicsWithPatterns())
      for (const p of patternsOf(topic)?.patterns ?? [])
        p.ex.forEach((e, i) => {
          const key = `${p.id}#${i}`;
          n++;
          if (WITHOUT.has(key)) {
            expect(e.mark, key).toBeUndefined();
            return;
          }
          expect(e.mark, `${key}: ${e.en}`).toBeTruthy();
          expect(exampleSpans(e.en, e.mark), `${key}: ${e.mark}`).not.toBeNull();
          // Ein einzelnes Signalwort ist keine Musterform.
          const parts = markParts(e.mark ?? '');
          const lone = parts.length === 1 && !/\s/.test(parts[0]!) && p.signals.some((s) => s.trim().toLowerCase() === parts[0]!.toLowerCase());
          expect(lone, `${key}: nur Signalwort „${e.mark}“`).toBe(false);
        });
    expect(n).toBeGreaterThan(600);
  });

  it('Dauer-Test „already“ (Plan B2): Past Perfect markiert „had … closed“, das Signalwort nicht', () => {
    const p = patternsOf('past-perfect')?.patterns.find((x) => x.ex.some((e) => e.en.includes('the deal had already closed')));
    const e = p?.ex.find((x) => x.en.includes('the deal had already closed'));
    expect(e).toBeDefined();
    const sp = exampleSpans(e!.en, e!.mark) ?? [];
    expect(sp.map(([a, b]) => e!.en.slice(a, b))).toEqual(['had', 'closed']);
    // „So sieht das Muster aus“ (Eigener Satz) zeigt dieselbe Stelle: tests/unit/apply/bridgeHelp.test.ts (Modulgrenze Anwenden).
  });
});

describe('Musterstelle nur an Wortgrenzen (learning-scientist W3)', () => {
  it('„had“ nie in „shadow“, „is“ nie in „This“', () => {
    expect(exampleSpans('The shadow team had left.', 'had')).toEqual([[16, 19]]);
    expect(exampleSpans('This plan is late.', 'is')).toEqual([[10, 12]]);
    expect(exampleSpans('Thistle.', 'is')).toBeNull();
  });
});

describe('Grammatik: Muster der Aufgabe = Muster der Erklärung, der Beispiele und des Claude-Auftrags', () => {
  const tasks = allSeedTasks().filter((t) => patternOf(t));

  it('Erklär-Karte nennt das Muster der Aufgabe; Beispiele nur aus diesem Muster (Dauer-Test Regel-Karte 08.11.)', () => {
    expect(tasks.length).toBeGreaterThan(500);
    for (const task of tasks) {
      const p = patternOf(task)!;
      const m = grammarExplanation({ task, verdict: 'wrong', given: 'zzz', lang: 'de', learning: true });
      const head = m.lines.find((l) => l.k === 'pattern');
      expect(head && head.k === 'pattern' ? head.name : null, task.key).toBe(p.name.de);
      const own = new Set([...p.ex.map((e) => e.en), p.trap.good]);
      for (const ex of m.examples) expect(own.has(ex.en), `${task.key}: ${ex.en}`).toBe(true);
    }
  });

  it('die eigene Antwort steht in der Zeile „Deine Antwort“, wenn es eine aufgabengenaue Erklärung gibt', () => {
    for (const task of tasks) {
      const m = grammarExplanation({ task, verdict: 'wrong', given: 'zzz wrong', lang: 'de', learning: false });
      for (const l of m.lines) if (l.k === 'yours') expect(l.given, task.key).toBe('zzz wrong');
    }
  });

  it('Claude-Auftrag mistake-why (Lücke und Satzform): enthält Name und Formel des Musters der Aufgabe', () => {
    const ws = (x: string): string => x.replace(/\s+/g, ' ');
    for (const task of tasks) {
      const p = patternOf(task)!;
      const base = { task: task.prompt, given: 'zzz', answer: task.answer, accepted: task.accepted, du: 'zzz', richtig: task.answer, known: null, pattern: promptPattern(task), uiLang: 'de' as const };
      for (const built of [mistakeWhy.build(base), mistakeWhy.build({ ...base, sentence: { target: null, devs: [] } })]) {
        expect(ws(built), `${task.key}: Name`).toContain(ws(techName(p, 'en')).slice(0, 60));
        expect(ws(built), `${task.key}: Formel`).toContain(ws(p.form.en).slice(0, 60));
      }
    }
  });

  it('Lücke: die Lösung steht im fertigen Satz an der Stelle der Lücke', () => {
    for (const task of tasks.filter((t) => t.type === 'gap' && /_{3,}/.test(t.prompt))) expect(filledSentence(task).includes(task.answer), task.key).toBe(true);
  });

  it('Bedeutungspaar: das Warum nennt die Sätze wie auf dem Bildschirm (A/B), nie „Satz a“ oder „In b“', () => {
    const bad = /\b(?:Satz|Text|[Ss]entence)\s+[ab]\b|(?:^|[.:;!?]\s+)In\s+[ab]\b|(?:^|[.:;!?,]\s+)[ab]\s+(?:nennt|meint|ist|is|names|means)\b/;
    for (const task of tasks.filter((t) => t.type === 'meaning')) {
      const w = task.why;
      for (const s of [w?.ok.de ?? '', w?.ok.en ?? '', ...(w?.wrong ?? []).flatMap((r) => [r.de, r.en])]) expect(bad.test(s), `${task.key}: ${s}`).toBe(false);
    }
  });
});

// Wort-Karten: tests/unit/vocab/stimmigkeitWort.test.ts (das Wörter-Modul ist nur von dort aus innen prüfbar).
