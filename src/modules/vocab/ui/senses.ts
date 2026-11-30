import type { VocabAi } from '../aiPort';
import { getWriter, useLive } from '../sharedUi';
import { logError, logWarn, type Writer } from '../shared';
import { lexOf } from '../data/lex';
import { teachOf } from '../content';
import { kindOf } from '../domain/migrate';
import { acceptSenses, mainPatch, matchCard, type Mn, mnOf, mnsPatch, rankFrom, type Sense, SENSE_MAX, SENSES_PV } from '../domain/senses';
import { wordSenses } from '../prompts/senses';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, eine Karte je Wort): nach dem Speichern eines NEUEN Worts fragt die App im Hintergrund EINMAL
// `word-senses@1`. Jede Bedeutung geht durch `acceptSenses`; die gespeicherte Karte wird der Bedeutung ihres Satzes zugeordnet (fehlende Wortart
// und Erklärung ergänzt), die übrigen kommen als `mns` an DIESELBE Karte (höchstens 3 Bedeutungen), dazu `mrk` (Rang aus Claudes Reihenfolge).
// Ein Schreibschritt auf dem frischen Stand, nur ergänzend (vorhandene `mns` bleiben, gleiche `de` = schon da). Ohne Claude, ohne Hintergrund-
// Budget oder bei einem Fehler passiert nichts Sichtbares (nur Protokoll `vocab:senses`). Nie wiederholt.

type Doc = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const plain = (s: string): string => s.replace(/\[([^\]]*)\]/g, '$1');

export type SensesRun = {
  ai: VocabAi;
  writer: Writer;
  /** Pfad der gerade gespeicherten Karte (`vocab/<kennung>`). */
  path: string;
  /** Berufsumfeld des Lernenden. */
  ctx: string;
  nowMs: number;
  signal?: AbortSignal;
};

/** Ergebnis für Protokoll und Tests: Zahl der ergänzten Bedeutungen und warum nicht mehr. */
export type SensesResult = { added: number; why: 'added' | 'single' | 'nomatch' | 'noai' | 'skip' | 'fail' | 'same' };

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

/** Schon geprüft (`sns`) oder schon mit weiteren Bedeutungen (`mns`): dann fragt S3 nicht. */
const checked = (doc: Doc): boolean => (!!doc.sns && typeof doc.sns === 'object') || (Array.isArray(doc.mns) && doc.mns.length > 0);

/**
 * Bedeutungen der gespeicherten Karte holen und als `mns` an die Karte schreiben. Läuft schon einer, passiert nichts. Wirft nie (Fehler → Protokoll).
 */
export async function fillSenses(r: SensesRun): Promise<SensesResult> {
  if (inflight) return { added: 0, why: 'skip' };
  if (!r.ai.bg || !r.ai.ready()) return { added: 0, why: 'noai' };
  if (!r.path.startsWith('vocab/')) return { added: 0, why: 'skip' };
  inflight = true;
  try {
    const doc = await fresh(r.writer, r.path);
    const head = str(doc?.word);
    if (!doc || !head || doc.hidden === true || checked(doc)) return { added: 0, why: 'skip' };
    const k = lexOf(doc)?.k ?? kindOf(r.path, doc);
    if (k === 'ch') return { added: 0, why: 'skip' };
    const card = { head, pv: k === 'pv', de: str(doc.de), pos: str(doc.pos), ex: plain(str(doc.ex)), wrong: teachOf(head).colloc ?? [] };
    let raw: unknown;
    try {
      raw = await r.ai.bg(wordSenses, { word: head, pos: card.pos, de: card.de, ex: card.ex, ctx: r.ctx }, r.signal ?? new AbortController().signal);
    } catch (err) {
      // Budget erschöpft, keine Zustimmung, Drosselung, ungültige Antwort: still beenden, nie wiederholen.
      logWarn('vocab:senses', { message: r.ai.fail(err).kind }, r.path);
      return { added: 0, why: 'noai' };
    }
    const a = acceptSenses(raw, card, r.nowMs, SENSES_PV);
    const own = matchCard(a, card);
    if (a.conflict) logWarn('vocab:senses', { message: 'cardConflict' }, `${r.path}: ${a.conflict}`);
    const others: { j: number; s: Sense }[] = own === null ? [] : a.senses.map((s, j) => ({ j, s })).filter((x) => x.j !== own).slice(0, SENSE_MAX - 1);
    let added = 0;
    await r.writer.transform(r.path, (cur) => {
      if (!cur || typeof cur.word !== 'string' || cur.hidden === true) return null;
      const upd: Doc = { ...(own !== null && a.senses[own] ? (mainPatch(cur, a.senses[own]) ?? {}) : {}), sns: { t: Math.floor(r.nowMs), pv: SENSES_PV, n: a.senses.length } };
      const built = others.map((x) => ({ j: x.j, m: mnOf(x.s, head, card.pv, SENSES_PV, r.nowMs) })).filter((x): x is { j: number; m: Mn } => !!x.m);
      const mp = built.length ? mnsPatch(cur, built.map((x) => x.m)) : null;
      if (mp) {
        upd.mns = mp.mns;
        added = mp.added.length;
        // Rang aus Claudes Reihenfolge (nach Nützlichkeit), nur wenn die Karte vorher keine weiteren Bedeutungen hatte.
        if (mp.added.length === mp.mns.length && own !== null) {
          const mapped = a.senses.map((_, j) => {
            const b = built.findIndex((x) => x.j === j);
            return b >= 0 && b < mp.added.length ? mp.added[b]! + 1 : null;
          });
          upd.mrk = rankFrom(mp.mns.length + 1, own, mapped);
        }
      }
      return { update: upd };
    });
    const why: SensesResult['why'] = a.senses.length < 2 ? 'single' : own === null ? 'nomatch' : added ? 'added' : 'same';
    logWarn('vocab:senses', { message: why }, `${r.path}: ${a.senses.length} Bedeutung(en), ${added} ergänzt${a.rejected.length ? `, verworfen: ${a.rejected.join(',')}` : ''}`);
    return { added, why };
  } catch (err) {
    logError('vocab:senses', err, r.path);
    return { added: 0, why: 'fail' };
  } finally {
    inflight = false;
  }
}

/**
 * Start aus der Tür (`api.addWordSenses`): Schreibweg aus den Live-Daten, Berufsumfeld aus `app/profile.ctx`. Nur mit eingeschalteter Wörter-App.
 */
export async function startSenses(path: string, ai: VocabAi, nowMs: number = Date.now()): Promise<SensesResult> {
  const writer = getWriter();
  if (!writer) return { added: 0, why: 'skip' };
  const profile = useLive.getState().docs['app/profile'] ?? null;
  const vcfg = profile && typeof profile.vcfg === 'object' && profile.vcfg ? (profile.vcfg as Doc) : null;
  if (!vcfg || vcfg.mod !== 1) return { added: 0, why: 'skip' };
  const ctx = typeof profile?.ctx === 'string' ? profile.ctx : '';
  return fillSenses({ ai, writer, path, ctx, nowMs });
}
