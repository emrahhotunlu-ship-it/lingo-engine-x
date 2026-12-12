import { gapFromMark, headWords, infinitiveTo, locateGap, matchesWord, SENT_MAX_WORDS, sentenceSpans } from './card';
import { normalize } from './check';

// Polierrunde 2 Q1: der Teil der EINEN Kartenprüfung (`cardCheck.ts`), den auch die leichten Stücke brauchen (Prüfung der Claude-Sätze
// `word-know@1`, „braucht Sätze“). Ohne die Liste britischer Schreibungen, damit das Bedeutungen-Stück klein bleibt (Budget-Tor); die
// vollständige Prüfung `sentenceIssues` in `cardCheck.ts` ergänzt sie. Rein.

type Doc = Record<string, unknown>;
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** Gründe an einem Satz. */
export type SentIssue =
  /** Ausschnitt: „…“ am Rand, klein begonnen oder ohne Satzzeichen am Ende. */
  | 'fragment'
  /** Mehr als ein Satz (Lese-Ausschnitt). */
  | 'multi'
  /** Länger als `SENT_MAX_WORDS` Wörter. */
  | 'too_long'
  /** Das Stichwort steht nicht (auffindbar) im Satz. */
  | 'head_missing'
  /** Die Markierung `[…]` deckt nicht das ganze Stichwort (Phrasal Verb: beide Teile). */
  | 'mark_partial'
  /** Britische Schreibung im Satz (Liste des Validators G0, `domain/text/british.ts`). */
  | 'british'
  /** Erkennbar berufsfremder Zusammenhang (Fußball, Urlaub, Küche …; nur, was sich an Wörtern sicher erkennen lässt). */
  | 'off_work';

const ELLIPSIS = /^\s*(…|\.\.\.)|(…|\.\.\.)\s*$/;
const START_OK = /^["'“‘(]?[A-Z0-9]/;
const END_OK = /[.!?]["'”’)]*$/;

/**
 * Wörter, an denen ein berufsfremder Zusammenhang sicher erkennbar ist. Bewusst kurz (lieber einen fremden Satz übersehen als einen
 * Geschäftssatz anstreichen); das Urteil „passt nicht zu Emrahs Beruf“ trifft sonst die Lehrkraft.
 */
const OFF_WORK =
  /\b(?:football|soccer|scouting|scouts?|footballers?|stadiums?|league|striker|goalkeeper|referee|recipes?|cooktop|oven|frying|bake[sd]?|sunbathing|beach(?:es)?|holiday-?makers?|flatmates?|girlfriend|boyfriend|missiles?|soldiers?|troops|battlefield|warplanes?|tankers?|straits?|motorists?|commuters?|piers?|ferry|ferries)\b/i;

/** Wortzahl wie in `tidySentence`. */
export const wordCount = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

/** Satz ohne Klammern und Markierung (erste `[…]`) im gezeigten Satz. */
export function unmark(raw: string): { en: string; mark: [number, number] | null } {
  const norm = raw.replace(/\s+/g, ' ').trim();
  const en = norm.replace(/\[([^\]]*)\]/g, '$1');
  const m = /\[([^\]]*)\]/.exec(norm);
  return { en, mark: m && m[1]!.trim() ? [m.index, m.index + m[1]!.length] : null };
}

/** Wörter aller markierten Stellen `[…]` (normalisiert wie das Stichwort: klein, Kurzformen ausgeschrieben). */
function markWords(raw: string): string[] {
  const out: string[] = [];
  for (const m of raw.matchAll(/\[([^\]]*)\]/g)) out.push(...normalize(m[1]!).split(' ').filter(Boolean));
  return out;
}

/** Artikel wechseln im Satz (*chair a meeting* → *chairing the meeting*) und zählen für die Markierung nicht. */
const ARTICLES = new Set(['a', 'an', 'the']);

/**
 * Wörter des Stichworts, die in der Markierung stehen müssen: ohne Artikel und ohne „be“ bei „to be …“ (gebeugt steht es oft außerhalb:
 * *Are you [aware of] the risks?*). Das Infinitiv-„to“ entfernt `headWords` schon.
 */
function markNeeds(head: string): string[] {
  const hw = headWords(head).filter((w) => !ARTICLES.has(w));
  const n = normalize(head);
  const beDrop = infinitiveTo(head) && /^to be \S/.test(n);
  return hw.filter((w, i) => !(beDrop && i <= 1 && (w === 'to' || w === 'be')));
}

/**
 * Gründe an EINEM Satz ohne die Schreibungs-Liste (Rohsatz, darf die Markierung `[…]` tragen). Leer = in Ordnung. `head` = Stichwort der Karte, `pv` = Phrasal Verb.
 * Die Markierung prüft nur, wenn sie da ist: Sie muss jedes Wort des Stichworts (gebeugt erlaubt) enthalten.
 */
export function shapeIssues(raw: string, head: string, o: { pv?: boolean } = {}): SentIssue[] {
  const { en, mark } = unmark(raw);
  const out: SentIssue[] = [];
  if (!en) return ['head_missing'];
  const t = en.trim();
  if (ELLIPSIS.test(t) || !START_OK.test(t) || !END_OK.test(t)) out.push('fragment');
  if (sentenceSpans(t).length > 1) out.push('multi');
  if (wordCount(t) > SENT_MAX_WORDS) out.push('too_long');
  const gap = locateGap(en, head, { pv: !!o.pv }) ?? (mark ? gapFromMark(en, mark, head) : null);
  if (!gap) out.push('head_missing');
  else if (mark) {
    const need = markNeeds(head);
    const inside = markWords(raw);
    if (need.length && !need.every((h) => inside.some((w) => matchesWord(w, h)))) out.push('mark_partial');
  }
  // Ist das Stichwort selbst ein Alltagswort (*pier*, *commuter*), ist ein Alltagssatz richtig.
  if (OFF_WORK.test(en) && !OFF_WORK.test(head)) out.push('off_work');
  return out;
}

/** Hauptsatz einer Karte: `ex`; bei Wendungen ohne `ex` die verbesserte Fassung aus `src.upgraded` (wie `sentencesOf`). */
export function anchorOf(doc: Doc, chunk: boolean): string {
  const ex = str(doc.ex);
  if (ex || !chunk) return ex;
  return isObj(doc.src) ? str(doc.src.upgraded) : '';
}

/** Taugt der Hauptsatz (keiner der harten Satzgründe außer der Schreibung)? Für „braucht Sätze“ (`needsKnow`). */
export const anchorOk = (doc: Doc, head: string, o: { chunk?: boolean; pv?: boolean } = {}): boolean => {
  const a = anchorOf(doc, !!o.chunk);
  return !!a && shapeIssues(a, head, { pv: !!o.pv }).length === 0;
};

