import { alignKey, alignWords } from '../answer/align';
import { dictPosOf, isDictWord } from '../lexicon/dict';
import { lemmaCandidates } from '../text/lemma';
import { wordDistance } from './check';

// Genau EIN Fehler je Aufgabe (Emrah 29.12.2026, „komisch und nicht gut lösbar“): „Im Satz steckt ein Fehler“ stand über „Is our figures in the
// balance sheed recovered?“ – mit zweien. Weicht ein eigener Satz an mehreren Stellen vom richtigen ab, wird der richtige Satz gezeigt und nur die eine
// Stelle zurückgetauscht, um die es geht: ein Formfehler vor einem Wortwechsel, nie ein Tippfehler. Rein; die Einträge bleiben, wie sie sind.

/** Eine Abweichung: Wörter im falschen Satz, Wörter im richtigen Satz, Stelle im richtigen Satz. */
type Spot = { a: string[]; b: string[]; at: number };

const FUNCTION = new Set(
  "a an the this that these those am is are was were be been being have has had do does did will would can could should must may might shall to of in on at by for from with about into over until since during as than then if whether when while who which whom whose what it its he she they them his her their there i me my we us our you your not no any some much many few little more most very so such up out off down and or but i'm it's that's we've i've you've they've he's she's isn't aren't wasn't weren't don't doesn't didn't won't can't couldn't wouldn't shouldn't haven't hasn't hadn't".split(' '),
);

function spotsOf(wrong: string, right: string): Spot[] {
  const out: Spot[] = [];
  let cur: Spot | null = null;
  let j = 0;
  for (const o of alignWords(wrong, right)) {
    if (o.op === 'eq') {
      cur = null;
      j++;
      continue;
    }
    if (!cur) out.push((cur = { a: [], b: [], at: j }));
    if (o.op !== 'del' && o.given) cur.a.push(o.given);
    if (o.op !== 'ins' && o.expected) {
      cur.b.push(o.expected);
      j++;
    }
  }
  return out;
}

const keys = (l: readonly string[]): string[] => l.map(alignKey).filter(Boolean);

/** Reiner Schreibfehler: dieselbe Wortzahl, das falsche Wort gibt es nicht und liegt höchstens 2 Zeichen daneben (*sheed*, *otherwhise*). */
function misspelled(s: Spot): boolean {
  const a = keys(s.a);
  const b = keys(s.b);
  return a.length > 0 && a.length === b.length && a.every((w, i) => w === b[i] || (w.length >= 4 && !isDictWord(w) && wordDistance([...w], [...b[i]!]) <= 2 && !b[i]!.startsWith(w)));
}

/** 2 = Formfehler (Funktionswörter, Beugung desselben Worts, fehlender Artikel), 1 = ein anderes Inhaltswort, 0 = zu viel auf einmal. */
function weight(s: Spot): 0 | 1 | 2 {
  const a = keys(s.a);
  const b = keys(s.b);
  if (a.length > 3 || b.length > 3 || (!a.length && !b.length)) return 0;
  const lemmas = new Set(b.flatMap((w) => [w, ...lemmaCandidates(w)]));
  const known = (w: string): boolean => FUNCTION.has(w) || lemmas.has(w) || lemmaCandidates(w).some((l) => lemmas.has(l));
  const back = new Set(a.flatMap((w) => [w, ...lemmaCandidates(w)]));
  const known2 = (w: string): boolean => FUNCTION.has(w) || back.has(w) || lemmaCandidates(w).some((l) => back.has(l));
  return a.every(known) && b.every(known2) ? 2 : 1;
}

/** Steht ein Wort da, das es nicht gibt (*forethat*, *e*)? Dann ist es ein Schreibfehler und nie die eine Stelle. */
const garbled = (s: Spot): boolean => keys(s.a).some((w) => !FUNCTION.has(w) && !isDictWord(w) && !lemmaCandidates(w).some(isDictWord));
/** Nur Einzahl/Mehrzahl eines Nomens (*revenues* → *revenue*): oft ist beides richtig. */
function numberOnly(s: Spot): boolean {
  const [a, b] = [keys(s.a), keys(s.b)];
  if (a.length !== 1 || b.length !== 1) return false;
  const [x, y] = [a[0]!, b[0]!].sort((p, q) => p.length - q.length) as [string, string];
  return (y === `${x}s` || y === `${x}es`) && dictPosOf(x).includes('noun') && !dictPosOf(x).includes('verb');
}
/** Wörter zwischen zwei Stellen: hängen Wortwechsel und Formfehler zusammen (*reach out the customer to* → *hand the customer over to*)? */
const near = (s: Spot, t: Spot): boolean => (s.at < t.at ? t.at - (s.at + s.b.length) : s.at - (t.at + t.b.length)) <= 3;

/** Ein verschobenes Wort (*No sooner we had* → *No sooner had we*) sind zwei Stellen, aber ein Fehler. */
function moved(l: readonly Spot[]): boolean {
  if (l.length !== 2) return false;
  const [a, b] = l.map((s) => [keys(s.a).join(' '), keys(s.b).join(' ')] as const) as [readonly [string, string], readonly [string, string]];
  return (a[0] !== '' && a[0] === b[1] && !a[1] && !b[0]) || (a[1] !== '' && a[1] === b[0] && !a[0] && !b[1]);
}

const EDGE = /^([("“„'«]*)(.*?)([)"”'».,!?;:…]*)$/;
/** Satzanfang bleibt groß, Satzzeichen am Rand bleiben stehen. */
function putBack(words: readonly string[], s: Spot): string {
  const mid = s.a.map((w) => EDGE.exec(w)?.[2] ?? w).filter(Boolean);
  const first = EDGE.exec(s.b[0] ?? '');
  const last = EDGE.exec(s.b.at(-1) ?? '');
  const prev = words[s.at - 1];
  const start = s.at === 0 || /[.!?]["”)]?$/.test(prev ?? '');
  if (mid[0] && start) mid[0] = mid[0].charAt(0).toUpperCase() + mid[0].slice(1);
  if (mid[0] && !start && /^[A-Z][a-z]/.test(mid[0]) && !/^[A-Z]/.test(first?.[2] ?? 'A')) mid[0] = mid[0].charAt(0).toLowerCase() + mid[0].slice(1);
  const before = words.slice(0, s.at);
  const after = words.slice(s.at + s.b.length);
  if (!mid.length) {
    // Im falschen Satz fehlt das Wort: sein Satzzeichen wandert an das Wort davor, ein neuer Satzanfang wird groß.
    if (last?.[3] && before.length) before[before.length - 1] += last[3];
    if (start && after[0]) after[0] = after[0].charAt(0).toUpperCase() + after[0].slice(1);
  } else {
    mid[0] = (first?.[1] ?? '') + mid[0];
    if (s.b.length) mid[mid.length - 1] += last?.[3] ?? '';
    // Wort zu viel im falschen Satz, am Satzende: das Satzzeichen steht am Wort davor.
    else if (before.length && !after.length) {
      const e = EDGE.exec(before.at(-1)!);
      before[before.length - 1] = (e?.[1] ?? '') + (e?.[2] ?? '');
      mid[mid.length - 1] += e?.[3] ?? '';
    }
  }
  return [...before, ...mid, ...after].join(' ');
}

/**
 * Der Fehlersatz mit genau einem Fehler. Eine Abweichung oder ein verschobenes Wort: unverändert. Mehrere: der richtige Satz mit der wichtigsten Stelle im Original
 * (`fix` = die gemeinte Korrektur, falls bekannt). `null`: keine Stelle eignet sich (nur Schreibfehler, freie Umformulierung).
 */
export function oneMistake(wrong: string, right: string, fix?: readonly string[]): { wrong: string; right: string } | null {
  const spots = spotsOf(wrong, right);
  if (spots.length < 2 || moved(spots)) return { wrong, right };
  const good = spots.filter((s) => !misspelled(s) && !garbled(s) && !numberOnly(s) && weight(s) === 2);
  const loose = spots.filter((s) => !misspelled(s) && weight(s) < 2);
  const free = good.filter((s) => !loose.some((t) => near(s, t)));
  const want = new Set((fix ?? []).map(alignKey).filter(Boolean));
  const pick = free.find((s) => want.has(alignKey(s.b.join(' ')))) ?? free[0];
  if (!pick) return null;
  const words = right.trim().split(/\s+/);
  const out = putBack(words, pick);
  return { wrong: out, right: words.join(' ') };
}
