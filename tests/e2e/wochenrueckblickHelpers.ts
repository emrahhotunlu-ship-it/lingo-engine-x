import { expect, type Page } from '@playwright/test';
import { bootAt, type BootOptions } from './fixtures';

// Gemeinsame Bausteine für den Wochenrückblick 3.0 (P50): Testdaten der Woche 14.–20.09.2026 und das Öffnen der Seite mit Schalter `weekly3`.

export type Doc = Record<string, unknown>;
export const NOW = '2026-09-21T10:00:00+02:00';
const T = (iso: string): number => Date.parse(iso);
export const FLAGS = { 'lx:flags': JSON.stringify({ weekly3: true }) };

const pat = (n: number, c: number, last: string, extra: Doc = {}): Doc => ({ n, c, last: T(last), i: '2026-09-01', r: 0, k: 0, dd: [], ...extra });

/** Lernstand der Wörter-App (Paket O6: „sicher“ = Stufe 5 bis 7). */
export function lex(lv: number, k = 'w', last = '2026-09-18T10:00:00+02:00'): Doc {
  const f = { s: 9, d: 5, st: 2, reps: 4, lapses: 0, last: T(last), sd: 3, ls: 0, due: T('2026-09-22T04:00:00+02:00') };
  return { v: 1, k, of: null, core: null, sense: null, lv, u: f, b: f, day: null, dayU: null, step: null, ev: { f: ['2026-09-01', '2026-09-05', '2026-09-12'], o: 0, s: 0 }, sn: [], gr: null, reg: null, pri: 'core', lc: 0, pair: null, mv: 0, sync: T('2026-09-20T10:00:00+02:00'), mig: null, intro: '2026-09-01' };
}
const ans = (day: string, path: string, note: number, lv: number): unknown[] => [T(`${day}T10:00:00+02:00`), path, 1, 'gap', note, note === 1 ? 'wrong' : 'ok', 9000, 3000, 0, '', lv, 0];

/** Testdaten für die Woche 14.–20.09.: drei neu sichere Wörter, eine Wendung, ein vergessenes Wort, ein hartnäckiges, ein eigener Satz, ein neu sicheres Muster. */
export function reviewPatch(): Record<string, Doc> {
  const rows = [
    ...['vocab/deserve', 'vocab/convince', 'vocab/avoid', 'chunk/zz-page'].flatMap((p, i) => [ans('2026-09-05', p, 3, 4), ans(`2026-09-1${5 + i}`, p, 3, 5)]),
    ans('2026-09-04', 'vocab/overcome', 3, 5),
    ans('2026-09-17', 'vocab/overcome', 1, 4),
    ans('2026-09-15', 'vocab/annoy', 1, 2),
    ans('2026-09-18', 'vocab/annoy', 1, 2),
  ];
  return {
    'app/schema': { version: 1, cutover: '2026-09-20', migratedAt: T('2026-09-20T20:30:00+02:00'), app: 'lingo-engine-x', vocabModule: { v: 1, t: T('2026-09-01T10:00:00+02:00'), state: 'done' } },
    'vmod/ix': { v: 1, docs: { '2026-09-a': 1, '2026-09-b': 1 } },
    'vlog/2026-09-a': { v: 1, e: Object.fromEntries(rows.filter((r) => (r[0] as number) < T('2026-09-16T04:00:00+02:00')).map((r, i) => [`a${i}-test`, r])) },
    'vlog/2026-09-b': { v: 1, e: Object.fromEntries(rows.filter((r) => (r[0] as number) >= T('2026-09-16T04:00:00+02:00')).map((r, i) => [`b${i}-test`, r])) },
    'vocab/deserve': { lex: lex(5) },
    'vocab/convince': { lex: lex(5) },
    'vocab/avoid': { lex: lex(5) },
    'vocab/overcome': { lex: lex(4) },
    'vocab/annoy': { word: 'annoy', de: 'nerven', ex: 'Long meetings annoy the whole team.', lex: lex(2) },
    'chunk/zz-page': { en: 'on the same page', de: 'auf dem gleichen Stand', lex: lex(5, 'ch') },
    'out/2026-09': { v: 1, month: '2026-09', items: [{ id: 'bridge-a', k: 'bridge', d: '2026-09-16', t: T('2026-09-16T10:00:00+02:00'), ok: true, text: 'By the end of the quarter, we will have finished the rollout.', fb: { w: 'ok', p: 'ok', wd: 'rollout', pat: 'fut.perfect' } }] },
    'grammar/articles': {
      id: 'articles',
      p: 0.5,
      n: 20,
      errors: [],
      pats: {
        'art.definite': pat(10, 9, '2026-09-18T10:00:00+02:00', { r: 31, k: 5, dd: ['2026-09-16', '2026-09-18'], s: '2026-09-18' }),
        'art.indefinite': pat(8, 3, '2026-09-19T10:00:00+02:00'),
        'art.zero': pat(6, 2, '2026-09-17T10:00:00+02:00'),
      },
    },
    'app/profile': {
      vcfg: { min: 15, ret: 0.9, mod: 1 },
    },
  };
}

export async function openReview(page: Page, o: BootOptions & { patch?: Record<string, Doc>; bare?: boolean } = {}) {
  const { patch, fake, localStorage, bare, ...rest } = o;
  const f = { ...(fake === false ? {} : (fake ?? {})), patch: { ...(bare ? {} : reviewPatch()), ...(fake === false ? {} : (fake?.patch ?? {})), ...(patch ?? {}) } };
  const booted = await bootAt(page, { name: 'weekly' }, { now: NOW, ...rest, localStorage: { ...FLAGS, ...(localStorage ?? {}) }, fake: f });
  await expect(page.getByTestId('wk3')).toHaveAttribute('data-state', 'ready');
  return booted;
}

