import { liveReady, local, logWarn } from '../sharedUi';
import { defineCheck, dismissCheck, saveLadder, useCheckText, useChecks, type CheckItem } from '../sharedStep';
import { applyBridge } from '../shared';
import type { BridgeOut, BridgeTarget, BridgeVars, LadderState } from '../shared';
import { bridgeVerdict } from '../domain/bridgeResult';
import { saveBridge, type BridgeSaved } from './bridgeSave';

// Brücken-Satz abgeben und weiterlernen (Offensive O4 Punkt 7, Technik O2 `ai/checks.ts`): die Prüfung hängt nicht am Bildschirm. Gebucht wird genau
// hier, wenn die ganze Antwort da ist – auch nach „Weiter“, Bildschirmwechsel oder Neuladen. Wiederholbar über `meta.now` (Kennung des Ergebnisses).

export const BRIDGE_CHECK = 'bridge';
export type BridgeMeta = {
  day: string;
  now: number;
  target: BridgeTarget;
  sentence: string;
  ms: number;
  help: { n: 1 | 2; text: string } | null;
  ctx: string | null;
  starterUsed: boolean;
  /** Stufe des Musters bei der Abgabe (nur Anzeige und Tests). */
  lad?: LadderState;
  /** Schlüssel der gemerkten Runde im Browser (`BridgeScreen`). */
  round?: string;
};

const isMeta = (m: Readonly<Record<string, unknown>>): boolean => typeof m.now === 'number' && typeof m.day === 'string' && typeof m.sentence === 'string' && !!m.target && typeof m.target === 'object';
export const metaOf = (it: CheckItem): BridgeMeta | null => (it.kind === BRIDGE_CHECK && isMeta(it.meta) ? (it.meta as unknown as BridgeMeta) : null);
export const outOf = (it: CheckItem): BridgeOut | null => (it.state === 'done' && it.data ? (it.data as BridgeOut) : null);

/** Was beim Buchen passiert ist (nur diese Ansicht; für die Hinweiszeilen). */
const saved = new Map<string, BridgeSaved>();
const waiting = new Map<string, (s: BridgeSaved) => void>();
export const savedOf = (id: string): BridgeSaved | null => saved.get(id) ?? null;
export function onSaved(id: string, fn: (s: BridgeSaved) => void): () => void {
  const have = saved.get(id);
  if (have) fn(have);
  else waiting.set(id, fn);
  return () => waiting.delete(id);
}

defineCheck<BridgeVars, BridgeOut>({
  kind: BRIDGE_CHECK,
  template: applyBridge,
  done: async ({ id, meta, data }) => {
    if (!isMeta(meta)) {
      logWarn('apply:bridge-check', { message: 'Abgabe ohne lesbare Angaben' }, id);
      return;
    }
    const m = meta as unknown as BridgeMeta;
    // Nachbuchen direkt nach dem App-Start: erst den Bestand abwarten, sonst fehlt das Wort scheinbar und sein Beleg ginge still verloren. Bei Ladefehler
    // wirft es: die Abgabe bleibt liegen und wird später nachgebucht.
    await liveReady();
    const s = await saveBridge({ day: m.day, now: m.now, target: m.target, sentence: m.sentence, out: data, ms: m.ms, help: m.help }, m.ctx, { starterUsed: m.starterUsed });
    saved.set(id, s);
    waiting.get(id)?.(s);
    waiting.delete(id);
    // Nicht gespeichert (kein Schreibweg, Fehler): nicht als gebucht merken, beim nächsten Start wird nachgebucht (jeder Schreibweg ist wiederholbar).
    if (!s.out) throw new Error('Ergebnis nicht gespeichert');
    // Stufe des Musters: richtig ohne Hilfe, falsch oder gar nicht benutzt; „unsicher“ bewegt nichts. Hier, damit es auch nach „Weiter“ zählt.
    const v = data.pat.v;
    await saveLadder(m.target.topic, m.target.pat, v === 'ok' ? (m.help || m.starterUsed ? 'helped' : 'clean') : v === 'unsure' ? 'helped' : 'wrong', m.day, m.now);
  },
});

/**
 * „Gesehen“ außerhalb der Runde: das Ergebnis ist gelesen und weg. Die gemerkte Runde behält das Urteil, sonst zählte ihre Schlussseite den Satz als
 * falsch. Ohne Urteil (fehlgeschlagen) zählt er dort nicht mit.
 */
export function seenCheck(it: CheckItem): void {
  const key = metaOf(it)?.round;
  const raw = key ? local.get(key) : null;
  const o = outOf(it);
  if (key && raw && o) {
    const ok = bridgeVerdict(o) === 'ok';
    local.set(key, raw.replace(`{"id":"${it.id}"}`, `{"ok":${ok}}`).replace(`"sent":"${it.id}"`, `"sent":${ok}`));
  }
  dismissCheck(it.id);
}

export const useBridgeCheck = (id: string | null): CheckItem | null => useChecks((s) => (id ? (s.items.find((x) => x.id === id) ?? null) : null));
export const usePartialText = (id: string | null): string => useCheckText((s) => (id ? (s[id] ?? '') : ''));
