import { create } from 'zustand';
import { getWriter } from '../../data';
import { readOnce } from '../../data/snapshot';
import { cacheEntry, cachePatch, lookupKey } from '../../domain/lookup/cache';
import { mayCreateDoc, mayCreateDocs } from '../../domain/capacity/docGuard';
import { cardUnitVerdict, isReadGroup } from '../../domain/lexicon/unitHeld';
import { newVocabDoc, saveCardOp, type NewVocabInput } from '../../domain/srs/newCard';
import type { WordLookupOut } from '../../prompts/wordLookup';
import { getDb } from '../../platform/capabilities';
import { logError, logWarn } from '../../platform/diagnostics';
import { addWordSenses } from '../../modules/vocab/api';
import { vocabAi } from '../vocab/vocabAi';

// Daten des Nachschlagens: `app/lookup` wird einmal je Seitenaufruf gelesen (kein Abo) und
// nach eigenen Schreibvorgängen lokal nachgeführt. Geschrieben wird nur über den Writer.

type Doc = Record<string, unknown>;
type State = { status: 'idle' | 'loading' | 'ready' | 'error'; doc: Doc | undefined; saved: Record<string, true> };

export const useLookupData = create<State>(() => ({ status: 'idle', doc: undefined, saved: {} }));

/** `app/lookup` einmal laden (weitere Aufrufe tun nichts). */
export function ensureLookupLoaded(): void {
  const s = useLookupData.getState();
  if (s.status !== 'idle') return;
  const db = getDb();
  if (!db) return;
  useLookupData.setState({ status: 'loading' });
  readOnce('app/lookup', () => db.doc('app/lookup').get())
    .then((snap) => useLookupData.setState({ status: 'ready', doc: snap.exists ? snap.data() : undefined }))
    .catch((err: unknown) => {
      logWarn('lookup:load', err);
      useLookupData.setState({ status: 'error' });
    });
}

/** KI-Ergebnis im Zwischenspeicher ablegen (frischer Stand, nur ergänzen, ≤ 400). */
export async function storeLookup(word: string, out: WordLookupOut, uiLang: 'de' | 'en'): Promise<void> {
  const writer = getWriter();
  const key = lookupKey(out.lemma) ?? lookupKey(word);
  if (!writer || !key) return;
  const entry = cacheEntry(out, uiLang, Date.now());
  try {
    let next: Doc | undefined;
    await writer.transform('app/lookup', (cur) => {
      const op = cachePatch(cur, key, entry);
      if (!op) return null;
      if ('set' in op) next = op.set;
      else if ('replace' in op) next = op.replace;
      else {
        const items = { ...((cur?.items as Doc | undefined) ?? {}) };
        for (const [k, v] of Object.entries(op.update.items as Doc)) items[k] = v && typeof v === 'object' && items[k] && typeof items[k] === 'object' ? { ...(items[k] as Doc), ...(v as Doc) } : v;
        next = { ...(cur ?? {}), items };
      }
      return op;
    });
    if (next) useLookupData.setState({ doc: next });
  } catch (err) {
    logError('lookup:store', err, key);
  }
}

/** saved = neu angelegt · added = Satz an bestehender Karte ergänzt · exists = nichts geändert · not_unit = keine feste Einheit, nicht gespeichert. */
export type SaveResult = 'saved' | 'added' | 'exists' | 'invalid' | 'failed' | 'not_unit';

// Prüfung „feste Einheit?“ vor dem Speichern (auch für das Lesen-Modul, das nur diese Datei erreicht).
export { checkCardUnit, type SingleOption, type UnitDecision } from './unitCheck';

/**
 * „Als Karte speichern": anlegen, falls es die Karte nicht gibt; sonst höchstens Satz ergänzen.
 * Sperre (Kartenqualität 26.10.2026): Eine Wortgruppe aus Artikel/Leser (`src:'read'`), die die reine Prüfung als freie Gruppe einstuft,
 * wird nur mit Bestätigung (`lu.ok`, von Claude über `checkCardUnit`) gespeichert, sonst `not_unit` (nichts geschrieben).
 */
export async function saveLookupCard(input: NewVocabInput): Promise<SaveResult> {
  if (isReadGroup(input.src, input.word) && !input.lu?.ok && cardUnitVerdict(input.word).verdict === 'check') return 'not_unit';
  const writer = getWriter();
  const made = newVocabDoc(input);
  if (!made) return 'invalid';
  if (!writer) return 'failed';
  try {
    let blocked = false;
    const r = await writer.transform(`vocab/${made.id}`, (cur) => {
      // Datenbank fast voll (Gesamtzahl): keine neue Karte, laut gemeldet (Prüfbefund S8).
      if (!cur && !mayCreateDoc(`vocab/${made.id}`)) {
        blocked = true;
        return null;
      }
      return saveCardOp(cur, made);
    });
    if (blocked) return 'failed';
    useLookupData.setState((s) => ({ saved: { ...s.saved, [made.id]: true } }));
    // Mehrere Bedeutungen (Emrah 30.11.2026, S3 „automatisch alle“): nur für ein NEU angelegtes Wort, im Hintergrund, ohne zu warten.
    // Ohne Claude oder bei Fehlern passiert nichts Sichtbares (Protokoll `vocab:senses`); `addWordSenses` wirft nie.
    if (r === 'created') void addWordSenses(`vocab/${made.id}`, vocabAi, (n) => mayCreateDocs(n, 'vocab:senses'));
    return r === 'created' ? 'saved' : r === 'updated' ? 'added' : 'exists';
  } catch (err) {
    logError('lookup:save', err, made.id);
    return 'failed';
  }
}
