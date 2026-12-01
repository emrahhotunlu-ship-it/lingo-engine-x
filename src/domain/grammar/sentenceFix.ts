import { alignKey, alignWords, splitWords } from '../answer/align';
import type { WordOp } from '../learn/types';

// Satzkorrektur (Aufgabe `correct`, Emrah 01.12.2026, Option A): „Den Fehler (sign → signed) hast du richtig verbessert. Abweichung woanders: …“.
// Rein und ohne KI. Der Zielfehler ist der Unterschied zwischen Aufgabensatz und Lösung; die Antwort wird Wort für Wort gegen die Lösung
// gelegt (`alignWords`: Groß-/Kleinschreibung, Apostrophe und Satzzeichen am Wortrand zählen nicht, Leerzeichen auch nicht). Der Zielfehler gilt
// als verbessert, wenn jedes Lösungswort der Zielstelle in der Antwort steht und dort kein Wort zu viel steht. Alle übrigen Abweichungen der
// Antwort stehen in `elsewhere` (aufeinanderfolgende Änderungen als ein Block, wie im Vergleich „Du / Richtig“).

/** Eine Abweichung: `du` steht in der Antwort (bzw. im Aufgabensatz), `richtig` in der Lösung; leer = fehlt dort. */
export type Deviation = { du: string; richtig: string };

export type SentenceFix = {
  /** Der Zielfehler der Aufgabe (Aufgabensatz → Lösung); `null`, wenn Aufgabensatz und Lösung gleich sind. */
  target: Deviation | null;
  /** Zielfehler richtig verbessert? `null` ohne Zielfehler. */
  fixed: boolean | null;
  /** Abweichungen der Antwort von der Lösung außerhalb des Zielfehlers, in Satzreihenfolge. */
  elsewhere: Deviation[];
};

/** Satzzeichen am Rand einer Wortgruppe weg (für die Anzeige „client“ statt „client,“). */
const trimEdge = (s: string): string => s.replace(/^[("“„'«]+|[)"”'».,!?;:…]+$/g, '').trim();

type Run = { du: string[]; richtig: string[]; /** Lösungswörter dieses Blocks (Indizes). */ idx: number[]; /** Einfügestelle vor Lösungswort j (nur reine Einfügungen). */ at: number[] };

/** Blöcke aufeinanderfolgender Änderungen mit den betroffenen Lösungsindizes. Tippfehler gelten hier als Änderung (es gibt keine Tippfehler-Erkennung). */
function runsOf(ops: readonly WordOp[]): Run[] {
  const runs: Run[] = [];
  let cur: Run | null = null;
  let j = 0;
  for (const o of ops) {
    if (o.op === 'eq') {
      cur = null;
      j++;
      continue;
    }
    if (!cur) {
      cur = { du: [], richtig: [], idx: [], at: [] };
      runs.push(cur);
    }
    if (o.op === 'ins') {
      cur.du.push(o.given ?? '');
      cur.at.push(j);
      continue;
    }
    if (o.op !== 'del') cur.du.push(o.given ?? '');
    cur.richtig.push(o.expected ?? '');
    cur.idx.push(j);
    j++;
  }
  return runs;
}

const asDev = (r: Run): Deviation => ({ du: trimEdge(r.du.filter(Boolean).join(' ')), richtig: trimEdge(r.richtig.filter(Boolean).join(' ')) });

/**
 * Zielfehler und übrige Abweichungen einer Satzkorrektur. `prompt` = Aufgabensatz mit Fehler, `answer` = Musterlösung, `given` = Antwort.
 * Ohne Antwort oder ohne Unterschied zwischen Aufgabe und Lösung: `fixed: null`.
 */
export function sentenceFix(prompt: string, answer: string, given: string): SentenceFix {
  const tRuns = runsOf(alignWords(prompt, answer));
  const target = tRuns.length ? { du: tRuns.map((r) => asDev(r).du).filter(Boolean).join(' … '), richtig: tRuns.map((r) => asDev(r).richtig).filter(Boolean).join(' … ') } : null;
  if (!given.trim()) return { target, fixed: null, elsewhere: [] };
  const gRuns = runsOf(alignWords(given, answer));
  const tIdx = new Set(tRuns.flatMap((r) => r.idx));
  // Reine Streichung im Zielfehler (Wort zu viel im Aufgabensatz): die Stelle davor und danach gehört zum Ziel.
  const tAt = new Set(tRuns.flatMap((r) => (r.idx.length ? [] : r.at)));
  const touches = (r: Run): boolean => r.idx.some((j) => tIdx.has(j)) || r.at.some((j) => tAt.has(j));
  const fixed = target ? !gRuns.some(touches) : null;
  const elsewhere = gRuns.filter((r) => !touches(r)).map(asDev).filter((d) => d.du || d.richtig);
  return { target, fixed, elsewhere };
}

/** Genau die Lösung (nach derselben Vereinheitlichung wie im Vergleich)? Dann gibt es nichts zu prüfen. */
export const sameSentence = (a: string, b: string): boolean => {
  const k = (s: string): string => splitWords(s).map(alignKey).filter(Boolean).join(' ');
  return k(a) !== '' && k(a) === k(b);
};
