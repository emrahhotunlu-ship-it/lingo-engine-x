import { wordCount } from '../text/textStats';
import { keysOfCorrection } from './recurring';
import type { ErrorType, Lesson, LessonCorrection } from './types';

// Mitschrift einer Stunde (O5): Sprecher erkennen, Redeanteil zählen, für Claude kürzen, mit der letzten Stunde vergleichen. Rein, ohne KI.

export type Turn = { who: string; text: string };
export type Transcript = { turns: Turn[]; speakers: string[] };

const TIME = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d+)?`;
const PREFIX = new RegExp(String.raw`^[[(]?${TIME}(?:\s*(?:-->|[-–])\s*${TIME})?[\])]?\s*`);
const LABEL = /^\s*([\p{L}][\p{L}\p{N} .'-]{0,28}?)\s*(?:[[(]?(?:\d{1,2}:)?\d{1,2}:\d{2}[\])]?)?\s*[:：]\s*(\S.*)$/u;
const HEAD = new RegExp(String.raw`^\s*([\p{L}][\p{L}\p{N} .'-]{0,28}?)\s+[[(]?${TIME}[\])]?\s*$`, 'u');
const VTT = /^<v\s+([^>]{1,30})>(.*?)(?:<\/v>)?$/;
const MIN_TURNS = 6;

/**
 * Mitschrift mit Sprechernamen? `null` = normaler Text. Ein Name muss mehrfach vorkommen; eine Vokabelliste „Wort: Bedeutung“ hat lauter
 * verschiedene „Namen“ und gilt deshalb nie als Gespräch.
 */
export function parseTranscript(raw: string): Transcript | null {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const labelled = lines.map((l) => {
    const v = VTT.exec(l);
    if (v) return { who: v[1]!.trim(), text: v[2]!.trim() };
    const h = HEAD.exec(l);
    if (h) return { who: h[1]!.trim(), text: '' };
    const m = LABEL.exec(l.replace(PREFIX, ''));
    return m ? { who: m[1]!.trim(), text: m[2]!.trim() } : null;
  });
  const count = new Map<string, number>();
  for (const x of labelled) if (x) count.set(x.who, (count.get(x.who) ?? 0) + 1);
  const speakers = [...count].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w);
  if (speakers.length < 2) return null;
  const known = new Set(speakers);
  const turns: Turn[] = [];
  lines.forEach((l, i) => {
    const x = labelled[i];
    if (x && known.has(x.who)) {
      const last = turns[turns.length - 1];
      if (last && last.who === x.who) last.text = `${last.text} ${x.text}`.trim();
      else turns.push({ ...x });
      return;
    }
    const text = l.replace(PREFIX, '').trim();
    const last = turns[turns.length - 1];
    if (last && text && !/^\d+$/.test(text)) last.text = `${last.text} ${text}`.trim();
  });
  const full = turns.filter((t) => t.text);
  return full.length >= MIN_TURNS ? { turns: full, speakers } : null;
}

/**
 * Klingt der Text nach einem Gespräch, auch ohne dass die App die Sprecher sicher trennen kann? Dann wird sein Wortlaut nicht gespeichert
 * (Datenschutz der Lehrkraft).
 */
export function looksLikeTalk(raw: string): boolean {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.filter((l) => PREFIX.test(l) || HEAD.test(l) || VTT.test(l)).length >= 2) return true;
  const count = new Map<string, number>();
  for (const l of lines) {
    const w = LABEL.exec(l)?.[1];
    if (w) count.set(w, (count.get(w) ?? 0) + 1);
  }
  return [...count.values()].some((n) => n >= 2) || (lines.length < 5 && raw.length > 2500);
}

const ME = /^(?:ich|me|emrah|learner|student|schüler)$/i;
/** Steht schon am Namen, wer Emrah ist („Ich“)? Sonst fragt die App – geraten wird nicht. */
export const selfSpeaker = (t: Transcript): string | null => t.speakers.find((s) => ME.test(s)) ?? null;

export const ownText = (t: Transcript, me: string): string => t.turns.filter((x) => x.who === me).map((x) => x.text).join('\n');

export function talkCount(t: Transcript, me: string): { own: number; other: number } {
  let own = 0;
  let other = 0;
  for (const x of t.turns) {
    if (x.who === me) own += wordCount(x.text);
    else other += wordCount(x.text);
  }
  return { own, other };
}

/** Obergrenze der Mitschrift im Prompt (Bytes); der Rest der 60 KB gehört Anweisung und Beispiel. */
export const TALK_MAX_BYTES = 46_000;
/** Mehr als das hilft nicht (rund drei Stunden Gespräch) und kostet nur Wartezeit. */
const TALK_TOP_BYTES = 150_000;
/**
 * Obergrenze für die Grenze dieser Ansicht (`sample.limits().maxPromptBytes`): Vertrag 0.2.49 erlaubt 64 KiB, 0.2.111 256 KiB. Rund 20 KB bleiben für
 * Anweisung, Beispiel und den einen Neuversuch frei.
 */
export const talkMaxBytes = (promptMax: number): number => Math.max(TALK_MAX_BYTES, Math.min(TALK_TOP_BYTES, promptMax - 20_000));
const enc = new TextEncoder();
const bytes = (s: string): number => enc.encode(s).length;
const head = (s: string, max: number): string => (s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, '')} …`);

/** Text für Claude: „ME“/„TEACHER“. Zu lang → erst die Lehrkraft kürzen (Emrahs Sätze bleiben ganz), dann hinten abschneiden (`cut`, wird gesagt). */
export function talkForPrompt(t: Transcript, me: string, max = TALK_MAX_BYTES): { text: string; cut: boolean } {
  const make = (teacherMax: number): string[] => t.turns.map((x) => (x.who === me ? `ME: ${x.text}` : `TEACHER: ${head(x.text, teacherMax)}`));
  for (const lim of [600, 200, 80]) {
    const text = make(lim).join('\n');
    if (bytes(text) <= max) return { text, cut: false };
  }
  const out: string[] = [];
  let n = 0;
  for (const l of make(80)) {
    const b = bytes(l) + 1;
    if (n + b > max) break;
    out.push(l);
    n += b;
  }
  return { text: out.join('\n'), cut: true };
}

export const countTypes = (list: readonly LessonCorrection[]): Partial<Record<ErrorType, number>> => {
  const out: Partial<Record<ErrorType, number>> = {};
  for (const c of list) out[c.type ?? 'other'] = (out[c.type ?? 'other'] ?? 0) + 1;
  return out;
};

export type TalkCompare = {
  /** Redeanteil in Prozent, jetzt und in der letzten Stunde. */
  share: number;
  before: number;
  /** Fehler je 100 eigene Wörter; `null`, wenn eine der beiden Listen voll oder eine Stunde zu kurz war. */
  rate: { now: number; before: number } | null;
  /** Fehler der letzten Stunde, die diesmal nicht gefunden wurden. */
  gone: string[];
  t: number;
};

export const shareOf = (t: { own: number; other: number }): number => (t.own + t.other > 0 ? Math.round((100 * t.own) / (t.own + t.other)) : 0);
/** Darunter sagt eine Fehlerzahl nichts aus. */
export const MIN_WORDS = 300;

/** Vergleich mit der letzten ausgewerteten Stunde; `null`, wenn es keine gibt. */
export function compareTalk(cur: Lesson, all: readonly Lesson[]): TalkCompare | null {
  if (!cur.talk) return null;
  const last = all.filter((x) => x.talk && x.id !== cur.id && x.t < cur.t).sort((a, b) => b.t - a.t)[0];
  if (!last?.talk) return null;
  const sum = (l: Lesson): number => Object.values(l.talk?.types ?? {}).reduce((a, n) => a + n, 0);
  const fair = !cur.talk.full && !last.talk.full && !cur.talk.cut && !last.talk.cut && cur.talk.own >= MIN_WORDS && last.talk.own >= MIN_WORDS;
  const per = (l: Lesson): number => Math.round((1000 * sum(l)) / (l.talk?.own || 1)) / 10;
  const now = new Set(cur.corrections.flatMap(keysOfCorrection));
  const gone = last.corrections.filter((c) => c.key && !keysOfCorrection(c).some((k) => now.has(k))).map((c) => c.key as string);
  return { share: shareOf(cur.talk), before: shareOf(last.talk), rate: fair ? { now: per(cur), before: per(last) } : null, gone: [...new Set(gone)].slice(0, 3), t: last.t };
}
