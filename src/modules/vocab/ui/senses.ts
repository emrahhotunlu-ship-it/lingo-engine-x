import type { VocabAi } from '../aiPort';
import { getWriter, useLive } from '../sharedUi';
import { dayKey, logError, logWarn, type Writer } from '../shared';
import { lexOf } from '../data/lex';
import { lexWriteSchema } from '../data/schemas';
import { teachOf } from '../content';
import { kindOf, priOfSrc } from '../domain/migrate';
import { emptyLex } from '../domain/planner';
import type { Lex } from '../domain/types';
import { acceptSenses, hasSenses, mainPatch, matchCard, type Sense, SENSE_MAX, sensePath, SENSES_PV, siblingDoc } from '../domain/senses';
import { wordSenses } from '../prompts/senses';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, S3 „automatisch alle“): nach dem Speichern eines NEUEN Worts fragt die App im Hintergrund EINMAL
// `word-senses@1`. Jede Bedeutung geht durch `acceptSenses`; die gespeicherte Karte wird der Bedeutung ihres Satzes zugeordnet (fehlende Wortart
// und Erklärung ergänzt), die übrigen werden Geschwister-Karten `vocab/<kennung>~2`, `~3` (nacheinander: `sw` = vorige Bedeutung).
// Nur ergänzend: nie ein bestehendes Dokument ersetzen, nie etwas löschen. Ohne Claude, ohne Hintergrund-Budget oder bei jedem Fehler passiert
// nichts Sichtbares; es steht nur im Diagnose-Protokoll (`vocab:senses`). Nie wiederholt (kein zweiter Versuch, keine Schleife).

type Doc = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const plain = (s: string): string => s.replace(/\[([^\]]*)\]/g, '$1');

export const SENSES_PV_RUN = `${wordSenses.id}@${wordSenses.version}`;

export type SensesRun = {
  ai: VocabAi;
  writer: Writer;
  /** Pfad der gerade gespeicherten Karte (`vocab/<kennung>`). */
  path: string;
  /** Bestand (Pfade genügen; Geschwister-Prüfung), Berufsumfeld. */
  paths: Iterable<string>;
  ctx: string;
  nowMs: number;
  /** Dokument-Wächter (A6 Nr. 6): dürfen `n` neue Dokumente zusammen angelegt werden? */
  mayCreate: (n: number) => boolean;
  signal?: AbortSignal;
};

/** Ergebnis für Protokoll und Tests: angelegte Geschwister und warum nicht mehr. */
export type SensesResult = { made: string[]; why: 'made' | 'single' | 'nomatch' | 'noai' | 'skip' | 'fail' | 'full' };

let inflight = false;

/** Frischer Stand eines Dokuments durch die Warteschlange des Schreibpfads (ohne zu schreiben). */
async function fresh(writer: Writer, path: string): Promise<Doc | undefined> {
  let doc: Doc | undefined;
  await writer.transform(path, (cur) => {
    doc = cur;
    return null;
  });
  return doc;
}

/** Hauptkarte ergänzen (fehlende Wortart/Erklärung) und die Prüfmarke `sns` setzen (zuletzt gefragt, Version, Zahl der Bedeutungen). */
async function markMain(r: SensesRun, own: Sense | null, n: number): Promise<void> {
  await r.writer.transform(r.path, (cur) => {
    if (!cur || typeof cur.word !== 'string') return null;
    const patch = { ...(own ? (mainPatch(cur, own) ?? {}) : {}), sns: { t: Math.floor(r.nowMs), pv: SENSES_PV, n } };
    return { update: patch };
  });
}

/**
 * Bedeutungen der gespeicherten Karte holen und Geschwister anlegen. Läuft schon einer, passiert nichts. Wirft nie (Fehler → Protokoll).
 */
export async function fillSenses(r: SensesRun): Promise<SensesResult> {
  if (inflight) return { made: [], why: 'skip' };
  if (!r.ai.bg || !r.ai.ready()) return { made: [], why: 'noai' };
  if (!r.path.startsWith('vocab/')) return { made: [], why: 'skip' };
  inflight = true;
  try {
    const doc = await fresh(r.writer, r.path);
    const head = str(doc?.word);
    if (!doc || !head || doc.hidden === true || hasSenses(r.path, r.paths, doc)) return { made: [], why: 'skip' };
    const lex0 = lexOf(doc);
    const k = lex0?.k ?? kindOf(r.path, doc);
    if (k === 'ch') return { made: [], why: 'skip' };
    const card = { head, pv: k === 'pv', de: str(doc.de), pos: str(doc.pos), ex: plain(str(doc.ex)), wrong: teachOf(head).colloc ?? [] };
    let raw: unknown;
    try {
      raw = await r.ai.bg(wordSenses, { word: head, pos: card.pos, de: card.de, ex: card.ex, ctx: r.ctx }, r.signal ?? new AbortController().signal);
    } catch (err) {
      // Budget erschöpft, keine Zustimmung, Drosselung, ungültige Antwort: still beenden, nie wiederholen.
      logWarn('vocab:senses', { message: r.ai.fail(err).kind }, r.path);
      return { made: [], why: 'noai' };
    }
    const a = acceptSenses(raw, card, r.nowMs, SENSES_PV);
    const own = matchCard(a, card);
    if (a.senses.length < 2 || own === null) {
      await markMain(r, own === null ? null : (a.senses[own] ?? null), a.senses.length);
      const why = a.senses.length < 2 ? 'single' : 'nomatch';
      if (a.conflict) logWarn('vocab:senses', { message: 'cardConflict' }, `${r.path}: ${a.conflict}`);
      logWarn('vocab:senses', { message: why }, `${r.path}: ${a.senses.length} Bedeutung(en)${a.rejected.length ? `, verworfen: ${a.rejected.join(',')}` : ''}`);
      return { made: [], why };
    }
    const others = a.senses.filter((_, i) => i !== own).slice(0, SENSE_MAX - 1);
    // Alle neuen Karten zusammen prüfen (data-guard 30.11.2026): lieber keine als eine halbe Kette.
    if (!r.mayCreate(others.length)) {
      await markMain(r, a.senses[own] ?? null, a.senses.length);
      logWarn('vocab:senses', { message: 'full' }, r.path);
      return { made: [], why: 'full' };
    }
    const pri = lex0?.pri ?? priOfSrc(doc.src);
    // Die Hauptkarte bekommt ihr Lexem sofort (sonst erst bei der nächsten Übernahme neuer Karten): ohne es fände der Katalog die vorige
    // Bedeutung nicht, und die zweite würde nicht warten. Wie `addLexeme`: leeres Lexem, nur wenn noch keins da ist.
    if (!lex0) {
      const ml = lexWriteSchema.safeParse(emptyLex(k, pri, r.nowMs));
      if (ml.success) await r.writer.transform(r.path, (cur) => (cur && typeof cur.word === 'string' && cur.lex === undefined ? { update: { lex: ml.data } } : null));
    }
    const today = dayKey(r.nowMs);
    const made: string[] = [];
    let prev = r.path;
    let why: SensesResult['why'] = 'made';
    for (const [i, s] of others.entries()) {
      const n = i + 2;
      const path = sensePath(r.path, n);
      const lex = lexWriteSchema.safeParse({ ...emptyLex(k, pri, r.nowMs), sense: r.path });
      if (!lex.success) {
        logError('vocab:senses', lex.error, path);
        why = 'fail';
        break;
      }
      const sd = siblingDoc({ main: r.path, mainDoc: doc, lex: lex.data as Lex, n, prev, sense: s, nowMs: r.nowMs, today, ref: SENSES_PV_RUN });
      if (!sd) {
        why = 'fail';
        break;
      }
      const res = await r.writer.createIfMissing(path, sd.doc);
      // Schon da (zweites Gerät, Pflege-Auftrag): nichts überschreiben und keine weiteren anlegen (die Kette gehört dem, der sie anlegte).
      if (res !== 'created') {
        why = 'skip';
        break;
      }
      made.push(path);
      prev = path;
    }
    await markMain(r, a.senses[own] ?? null, a.senses.length);
    logWarn('vocab:senses', { message: why }, `${r.path}: ${made.length} Geschwister angelegt (${made.join(', ') || '–'})${a.rejected.length ? `, verworfen: ${a.rejected.join(',')}` : ''}`);
    return { made, why };
  } catch (err) {
    logError('vocab:senses', err, r.path);
    return { made: [], why: 'fail' };
  } finally {
    inflight = false;
  }
}

/**
 * Start aus der Tür (`api.addWordSenses`): Schreibweg und Bestand aus den Live-Daten, Berufsumfeld aus `app/profile.ctx`. Nur mit eingeschalteter
 * Wörter-App (sonst legte der alte Bereich Geschwister als gewöhnliche Karten an).
 */
export async function startSenses(path: string, ai: VocabAi, mayCreate: (n: number) => boolean, nowMs: number = Date.now()): Promise<SensesResult> {
  const writer = getWriter();
  if (!writer) return { made: [], why: 'skip' };
  const s = useLive.getState();
  const profile = s.docs['app/profile'] ?? null;
  const vcfg = profile && typeof profile.vcfg === 'object' && profile.vcfg ? (profile.vcfg as Doc) : null;
  if (!vcfg || vcfg.mod !== 1) return { made: [], why: 'skip' };
  const paths = [...(s.collections.vocab ?? new Map<string, Doc>()).keys()].map((id) => `vocab/${id}`);
  const ctx = typeof profile?.ctx === 'string' ? profile.ctx : '';
  return fillSenses({ ai, writer, path, paths, ctx, nowMs, mayCreate });
}
