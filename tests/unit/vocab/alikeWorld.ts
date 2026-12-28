import { createWriter } from '../../../src/data/writer';
import { dayKey } from '../../../src/domain/date';
import { emptyLex, introduce } from '../../../src/modules/vocab/domain/planner';
import type { Lex } from '../../../src/modules/vocab/domain/types';
import { LearnRun } from '../../../src/modules/vocab/ui/learnRun';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import { D } from './p2World';

// Emrah 26.12.2026 („warum so viele Wörter mit ähnlichem Sinn?“): eine Unterrichtsliste voller ähnlicher Wendungen neben normalen neuen Wörtern,
// Tag für Tag durch den echten Weg geplant (`LearnRun.prepare` friert `vmod/day` ein, dann wird eingeführt). Erfundene Karten.

type Doc = Record<string, unknown>;
export const START = Date.parse('2026-12-24T18:00:00Z');

/** Wendungen einer Unterrichtsstunde zum Thema „Meinung sagen, abwägen“ (allgemeines Englisch). */
export const LESSON: readonly [string, string][] = [
  ['all things considered', 'Alles in allem'],
  ['at the end of the day', 'letzten Endes, unterm Strich'],
  ["doesn't necessarily mean", 'bedeutet nicht unbedingt'],
  ['from my perspective', 'Aus meiner Sicht'],
  ['having said that', 'Allerdings / Trotzdem'],
  ["I'm inclined to believe that", 'Ich bin geneigt zu glauben, dass'],
  ['I tend to think that', 'Ich neige zu der Ansicht, dass'],
  ['if you ask me', 'Wenn du mich fragst / Meiner Meinung nach'],
  ['on balance', 'alles in allem / unterm Strich'],
  ['taking everything into account', 'Unter Berücksichtigung aller Faktoren'],
  ['that being said', 'Nichtsdestotrotz / Dennoch'],
  ["that's largely because", 'Das liegt größtenteils daran, dass'],
  ['ultimately', 'letztendlich'],
  ['what makes me say that is', 'Ich sage das, weil'],
  ['worth considering', 'bedenkenswert / sollte man berücksichtigen'],
];
const NORMAL: readonly [string, string][] = [
  ['invoice', 'Rechnung'], ['warranty', 'Garantie'], ['shipment', 'Sendung'], ['headcount', 'Personalbestand'], ['payroll', 'Lohnabrechnung'],
  ['forecast', 'Prognose'], ['outage', 'Ausfall'], ['milestone', 'Meilenstein'], ['shareholder', 'Aktionär'], ['subsidiary', 'Tochtergesellschaft'],
  ['vendor', 'Anbieter'], ['tender', 'Ausschreibung'], ['audit', 'Prüfung'], ['ledger', 'Hauptbuch'], ['surplus', 'Überschuss'],
  ['bottleneck', 'Engpass'], ['workload', 'Arbeitslast'], ['turnover', 'Umsatz'], ['appraisal', 'Mitarbeitergespräch'], ['liability', 'Haftung'],
  ['postpone', 'verschieben'], ['negotiate', 'verhandeln'], ['streamline', 'verschlanken'], ['reimburse', 'erstatten'], ['outsource', 'auslagern'],
  ['comply', 'einhalten'], ['enforce', 'durchsetzen'], ['delegate', 'delegieren'], ['merge', 'fusionieren'], ['allocate', 'zuweisen'],
  ['reliable', 'zuverlässig'], ['tedious', 'mühsam'], ['feasible', 'machbar'], ['robust', 'belastbar'], ['obsolete', 'veraltet'],
  ['scarce', 'knapp'], ['mandatory', 'verpflichtend'], ['thorough', 'gründlich'], ['volatile', 'schwankend'], ['transparent', 'nachvollziehbar'],
];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '-');

export const lessonDocs = (): [string, Doc][] => LESSON.map(([word, de], i) => [`vocab/${slug(word)}`, { word, de, pos: 'phrase', ex: `${word[0]!.toUpperCase()}${word.slice(1)}, we should talk about it.`, src: 'teacher', added: '2026-12-23', order: 9000 + i, lex: emptyLex('ch', 'edge', START - D) }]);
export const normalDocs = (): [string, Doc][] => NORMAL.map(([word, de], i) => [`vocab/${word}`, { word, de, ex: `We talked about ${word} today.`, src: 'v5:band', added: '2026-11-01', order: 100 + i, lex: emptyLex('w', 'edge', START - 40 * D) }]);
export const headOfDoc = (d: Doc): string => d.word as string;

/** `days` Lerntage: je Tag den Plan einfrieren und seine neuen Wörter einführen. `lvAt`: Stufe je Wort nach der Einführung (Standard 3). */
export async function simulate(docs0: [string, Doc][], days: number, perDay = 3, lvAt: (path: string) => number = () => 3): Promise<string[][]> {
  const docs = new Map(docs0);
  const out: string[][] = [];
  for (let d = 0; d < days; d++) {
    const now = START + d * D;
    const plan = await planOf(docs, now, perDay);
    out.push(plan.map((p) => headOfDoc(docs.get(p)!)));
    for (const p of plan) docs.set(p, { ...docs.get(p)!, lex: known(introduce(docs.get(p)!.lex as Lex, now), lvAt(p)) });
  }
  return out;
}
/** Eingeführt und erst weit in der Zukunft fällig (die Wiederholungen sollen hier keinen Platz nehmen). */
const known = (l: Lex, lv: number): Lex => ({ ...l, lv, step: null, u: { ...l.u, due: START + 400 * D } });

/** Neue Wörter im frisch eingefrorenen Tagesplan, über den echten Weg. */
export const planOf = async (docs: Map<string, Doc>, now: number, perDay: number): Promise<string[]> => (await planEntries(docs, now, perDay)).filter((e) => e[1] === 'n').map((e) => e[0]);

/** Der ganze eingefrorene Tagesplan. */
export async function planEntries(docs: Map<string, Doc>, now: number, perDay: number): Promise<[string, string, string][]> {
  // Das Tempo des Tages steht fest (Start 5 bei 25 Minuten, die App hat auf `perDay` gebremst) – wie bei Emrah.
  const h = createMemoryDb({ seed: { ...Object.fromEntries(docs), 'vmod/tempo': { v: 1, d: dayKey(now), n: perDay, base: 5, why: 'keep', ok: 0, all: 0, t: now } } });
  const read = (path: string): Promise<Doc | null> => Promise.resolve(h.dump()[path] ?? null);
  let value: string | null = null;
  const run = new LearnRun({
    deps: { writer: createWriter(h.db), device: 'phone' },
    dict: { isWord: () => false, misspell: new Map(), confusable: new Map(), toUS: (w) => w },
    lang: () => 'de',
    drafts: { get: () => value, set: (v) => void (value = v), remove: () => void (value = null) },
    readDay: () => read('vmod/day'),
    read,
    now: () => now,
  });
  await run.prepare({ docs, profile: { vcfg: { min: 15, ret: 0.9, mod: 1 }, goalMin: 25, newPerDay: 10 }, schema: { vocabModule: { v: 1, t: 1, state: 'done' } } });
  return (h.dump()['vmod/day']?.plan ?? []) as [string, string, string][];
}
