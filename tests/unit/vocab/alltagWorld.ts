import { createWriter } from '../../../src/data/writer';
import type { AlltagSource } from '../../../src/modules/vocab/data/alltag';
import type { AlltagFile, Level } from '../../../src/modules/vocab/domain/alltag';
import { type CheckDict } from '../../../src/modules/vocab/domain/check';
import type { AlltagRaw } from '../../../src/modules/vocab/domain/sources';
import type { Lex } from '../../../src/modules/vocab/domain/types';
import { type LearnEnv, LearnRun, type LearnView } from '../../../src/modules/vocab/ui/learnRun';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';

// „Alltag zuerst“ (Emrah 28.12.2026): kleine erfundene Liste in Portionen und eine Runde darüber (LearnRun ohne React, Speicher-Datenbank).

type Doc = Record<string, unknown>;
export const T0 = Date.parse('2026-12-28T17:00:00Z');
export const D = 86_400_000;
const LV: Level[] = ['A2', 'B1', 'B2'];

const NAMES = ['apple', 'bridge', 'candle', 'doctor', 'engine', 'forest', 'garden', 'hammer', 'island', 'jacket', 'kitchen', 'ladder', 'mirror', 'needle', 'orange', 'pillow', 'queen', 'ribbon', 'saddle', 'ticket', 'umbrella', 'violin', 'window', 'yogurt', 'zebra', 'anchor', 'basket', 'carpet', 'dragon', 'elbow'];
/** Eintrag `r` (ab 1): Kunst-Bedeutung, drei Sätze. */
export const entry = (r: number, over: Partial<AlltagRaw> = {}): AlltagRaw => {
  const w = over.w ?? NAMES[(r - 1) % NAMES.length]! + (r > NAMES.length ? String.fromCharCode(96 + Math.floor((r - 1) / NAMES.length)) : '');
  return { r, w, k: 'w', p: 'noun', d: `Ding${String.fromCharCode(97 + ((r - 1) % 26))}${Math.floor((r - 1) / 26)}`, g: 'a thing', s: ['Please bring the', 'I lost my', 'Where is your'].map((a) => ({ x: `${a} [${w}] today.`, xd: `Satz ${r} ${a}` })), syn: [], trap: [], lvl: LV[r % 3]!, ...over };
};
export const indexOf = (files: Record<string, readonly AlltagRaw[]>): AlltagFile[] =>
  Object.entries(files).map(([f, l]) => ({ f, from: Math.min(...l.map((e) => e.r)), to: Math.max(...l.map((e) => e.r)), n: Object.fromEntries(LV.map((x) => [x, l.filter((e) => e.lvl === x).length])) as Record<Level, number> }));
export const source = (files: Record<string, readonly AlltagRaw[]>, loaded: string[] = []): AlltagSource => ({ index: { v: 1, files: indexOf(files) }, load: (f) => (loaded.push(f), Promise.resolve({ items: files[f] })) });
export const list = (n: number, from = 1): AlltagRaw[] => Array.from({ length: n }, (_, i) => entry(from + i));

const dict: CheckDict = { isWord: (w) => ['remember', 'lend', 'however'].includes(w), misspell: new Map(), confusable: new Map(), toUS: (w) => w };
export const PROFILE: Doc = { vcfg: { min: 15, ret: 0.9, mod: 1 }, goalMin: 25, /** Fünf neue am Tag: kleine, überschaubare Runden (das volle Tempo prüft planner.test.ts und backlog.test.ts). */ newPerDay: 5 };
const SCHEMA: Doc = { vocabModule: { v: 1, t: 1, state: 'done' } };

export function world(o: { seed?: Record<string, Doc>; profile?: Doc; src?: AlltagSource; env?: Partial<LearnEnv> } = {}) {
  const profile = o.profile ?? PROFILE;
  const h = createMemoryDb({ seed: { 'app/profile': profile, ...(o.seed ?? {}) } });
  const writer = createWriter(h.db);
  let now = T0;
  let value: string | null = null;
  const drafts = { get: () => value, set: (v: string) => void (value = v), remove: () => void (value = null) };
  const read = (p: string): Promise<Doc | null> => Promise.resolve(h.dump()[p] ?? null);
  const round = async (kind: Parameters<LearnRun['start']>[0]['kind'] = 'pflicht', at: { docs?: [string, Doc][]; env?: Partial<LearnEnv> } = {}): Promise<LearnRun> => {
    const run = new LearnRun({ deps: { writer, device: 'phone' }, dict, lang: () => 'de', drafts, readDay: () => read('vmod/day'), read, now: () => (now += 1000), loadSources: () => Promise.resolve({ job: [], col: [], band: [] }), ...(o.src ? { alltag: o.src } : {}), ...(o.env ?? {}), ...(at.env ?? {}) });
    const docs = at.docs ?? Object.entries(h.dump()).filter(([p]) => /^(vocab|chunk)\//.test(p));
    await run.start({ kind, docs, profile: h.dump()['app/profile'] ?? null, schema: SCHEMA });
    return run;
  };
  const cards = () => Object.entries(h.dump()).filter(([p]) => /^(vocab|chunk)\//.test(p));
  const plan = () => ((h.dump()['vmod/day']?.plan ?? []) as [string, string, string][]).filter((e) => e[1] === 'n').map((e) => e[0].slice(6));
  const lex = (id: string) => h.dump()[`vocab/${id}`]!.lex as Lex;
  return { h, writer, round, cards, plan, lex, setNow: (t: number) => void (now = t), now: () => now };
}

/** Bis zur nächsten Karte, die `stop` will: alles andere wird durchgespielt (Einführung bestätigen, Auswahl und Abfragen richtig). */
export function skipTo(run: LearnRun, stop: (v: LearnView) => boolean, max = 200): LearnView {
  for (let i = 0; i < max; i++) {
    const v = run.get();
    if (v.k === 'done' || stop(v)) return v;
    if (v.k === 'start') run.begin();
    else if (v.k === 'pick') {
      run.pickChoose(v.right);
      run.pickNext();
    } else if (v.k === 'band') run.next();
    else if (v.k === 'card' && v.ask) run.knowNo();
    else if (v.k === 'card' && v.kind === 'intro') run.introSeen({ ms: 3000, fk: 0 });
    else if (v.k === 'card') run.check(v.kind === 'probe' ? '' : v.card.answer, { ms: 5000, fk: 1500 }, v.kind === 'probe');
    else return v;
  }
  return run.get();
}
export const isAsk = (v: LearnView): boolean => v.k === 'card' && v.kind === 'probe';
