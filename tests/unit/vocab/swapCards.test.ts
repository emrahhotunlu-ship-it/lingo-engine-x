import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toUSText } from '../../../src/domain/text/british';
import { teachOf } from '../../../src/modules/vocab/content';
import { SENSE_GROUPS } from '../../../src/modules/vocab/content/senseGroups';
import { swapsOf } from '../../../src/modules/vocab/domain/senseGroup';
import { cardOf, evaluate } from '../../../src/modules/vocab/domain/flow';
import type { Task } from '../../../src/modules/vocab/domain/session';
import { fairCheck } from '../../../src/modules/vocab/domain/twin';
import { D, learned, T0 } from './p2World';

// Alle ausgelieferten Karten mit Satz × alle Wendungen ihrer Austausch-Listen: Was die App als „passt hier auch“ gelten lässt, muss im Satz stehen
// können. Geprüft wird hier die Form (nie „that that“, „to to“); mit `SWAP_OUT=<Datei>` entsteht die Liste der ganzen Sätze zum Lesen.

type Row = { src: string; word: string; de: string; ex: string; pos: string };
const ROOT = join(import.meta.dirname, '../../..');
const json = (p: string): unknown => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const items = (p: string, key = 'items'): Record<string, unknown>[] => (json(p) as Record<string, Record<string, unknown>[]>)[key]!;
const s = (v: unknown): string => (typeof v === 'string' ? v : '');

const CARDS: Row[] = [
  ...items('src/content/legacy/vocab.json', 'seedVocab').map((c) => ({ src: 'seed', word: s(c.w), de: s(c.de), ex: s(c.ex), pos: s(c.p) })),
  ...items('src/content/c1/pack.json').map((c) => ({ src: 'c1', word: s(c.en), de: s(c.de), ex: s(c.ex), pos: '' })),
  ...items('src/modules/vocab/content/charge1-traps.json').map((c) => ({ src: 'charge1', word: s(c.en), de: s(c.de), ex: s(c.ex), pos: '' })),
  ...items('src/modules/vocab/content/charge2-business.json').map((c) => ({ src: 'charge2', word: s(c.en), de: s(c.de), ex: s(c.ex), pos: '' })),
  ...items('src/content/wt/bsl.json').map((c) => ({ src: 'bsl', word: s(c.w), de: s(c.d), ex: s(c.x), pos: s(c.p) })),
  ...items('src/content/atlas/atlas.json').map((c) => ({ src: 'atlas', word: s(c.w), de: s(c.d), ex: s(c.x), pos: s(c.p) })),
  ...items('src/content/col/charge1.json').flatMap((c) => (c.col as Record<string, unknown>[]).map((x) => ({ src: 'col', word: s(x.p), de: s(x.de), ex: s(x.ex), pos: '' }))),
];
const LISTS = SENSE_GROUPS.flatMap((g) => (g.swap ?? []).map((l) => l.en.split('|').flatMap((en) => (l.slot === 'clause' ? [en, en.replace(/ that$/, '')] : [en]))));
const MEMBERS = [...new Set(LISTS.flat())];
const dict = { isWord: () => false, misspell: new Map<string, string>(), confusable: new Map<string, readonly string[]>(), toUS: toUSText };

/** Sätze, in denen eine andere Wendung der Liste statt des Stichworts gälte. */
function accepted(r: Row): string[] {
  if (!swapsOf(r.word, r.de).lists.length) return [];
  const path = 'vocab/x';
  const task: Task = { path, form: 'gap', step: 0, intro: false, planned: true, why: 'due', sent: 's', cue: true };
  const lex = { ...learned(path, T0 - 10 * D), k: r.word.includes(' ') ? ('ch' as const) : ('w' as const) };
  const m = cardOf({ task, doc: { word: r.word, de: r.de, pos: r.pos, ex: r.ex }, lex, teach: teachOf(r.word), nowMs: T0, sbGate: null });
  if (m?.mode !== 'gap' || !m.sentence) return [];
  const { segs, before } = m.sentence.gap;
  return MEMBERS.flatMap((g) => {
    if (fairCheck(m, g, { outcome: 'wrong' }, { own: () => [], dict }).note !== 'swap') return [];
    const put = before === 'to' ? g.replace(/^to /, '') : g;
    let done = false;
    return [segs.map((x) => (x.t === 'text' ? x.s : done ? '' : ((done = true), `**${/^[A-Z]/.test(x.s) ? put[0]!.toUpperCase() + put.slice(1) : put}**`))).join('')];
  });
}

/** Sätze aus allen übrigen Inhalten, die eine Wendung der Listen enthalten – Ersatz für Karten, die Emrah selbst anlegt. */
function corpus(): Row[] {
  const out: Row[] = [];
  const seen = new Set<string>();
  const heads = MEMBERS.filter((m) => m.includes(' ')).map((m) => ({ m, re: new RegExp(`(?:^|[^\\w'])${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w'])`, 'i') }));
  const walk = (v: unknown): void => {
    if (typeof v === 'string') {
      if (v.length < 15 || v.length > 400 || !/[.!?]/.test(v) || seen.has(v)) return;
      seen.add(v);
      for (const sent of v.replace(/[[\]]/g, '').split(/(?<=[.!?])\s+(?=[A-Z])/)) if (/^[A-Z]/.test(sent)) for (const h of heads) if (h.re.test(sent)) out.push({ src: 'text', word: h.m, de: 'unterm Strich', ex: sent, pos: '' });
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : n.endsWith('.json') ? [join(dir, n)] : []));
  for (const f of files(join(ROOT, 'src/content'))) if (!/atlas\.json|dict/.test(f)) walk(JSON.parse(readFileSync(f, 'utf8')));
  return out;
}

describe('ausgelieferte Karten × Austausch-Listen', () => {
  it('im Satz der Lehrer-Charge bleibt jede ihrer „Auch richtig“-Angaben gültig', () => {
    let n = 0;
    for (const file of ['charge1-traps', 'charge2-business']) {
      for (const c of items(`src/modules/vocab/content/${file}.json`)) {
        const word = s(c.en);
        const task: Task = { path: 'vocab/x', form: 'gap', step: 0, intro: false, planned: true, why: 'due', sent: 's', cue: true };
        const lex = { ...learned('vocab/x', T0 - 10 * D), k: c.k as 'ch' };
        const m = cardOf({ task, doc: { word, de: c.de, ex: c.ex }, lex, teach: teachOf(word), nowMs: T0, sbGate: null });
        if (m?.mode !== 'gap') continue;
        for (const g of (c.syn as string[] | undefined) ?? []) {
          const before = evaluate(m, g, dict);
          if (before.outcome !== 'syn') continue;
          n++;
          expect(fairCheck(m, g, before, { own: () => [], dict }).outcome, `${s(c.ex)} ← ${g}`).toBe('syn');
        }
      }
    }
    expect(n).toBeGreaterThan(80);
  });
  it('jeder angenommene Satz ist der Form nach heil', () => {
    const rows = CARDS.map((r) => ({ r, list: accepted(r) })).filter((x) => x.list.length);
    const all = rows.flatMap((x) => x.list);
    expect(all.length).toBeGreaterThan(50);
    for (const x of all) expect(x.replace(/\*\*/g, ''), x).not.toMatch(/\b(\w+) \1\b/i);
    if (process.env.SWAP_OUT) {
      const block = (list: typeof rows) => list.map(({ r, list: l }) => `### ${r.word} (${r.src}) – ${r.de}\n${r.ex}\n${l.map((x) => `- ${x}`).join('\n')}`).join('\n\n');
      const extra = corpus().map((r) => ({ r, list: accepted(r) })).filter((x) => x.list.length);
      const uniq = [...new Map(extra.map((x) => [`${x.r.word}|${x.r.ex}`, x])).values()];
      writeFileSync(
        process.env.SWAP_OUT,
        `# Austauschbare Wendungen in ausgelieferten Sätzen\n\nKarten mit Satz: ${CARDS.length} · mit Austausch: ${rows.length} · Fälle: ${all.length}\n\n${block(rows)}\n\n# Zusatz: Sätze aus Lesetexten und Übungen\n\nSätze: ${uniq.length} · Fälle: ${uniq.reduce((n, x) => n + x.list.length, 0)}\n\n${block(uniq)}\n`,
      );
    }
  }, 60_000);
});
