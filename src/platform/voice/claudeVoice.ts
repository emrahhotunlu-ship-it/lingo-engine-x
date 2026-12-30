import { create } from 'zustand';
import { isAppleTouch } from '../inputCore';
import { logInfo, logWarn } from '../diagnostics';
import { capability } from '../runtime';
import { KEY_PREFIX, local } from '../storage';
import type { Tts } from '../types';

// Claude-Stimme (Offensive O2, 23.12.2026): Fähigkeit `tts` (contract/tts.d.ts, ab Laufzeit 0.2.111). Der Ton kommt fertig von der Plattform – kein
// 200-MB-Paket, kein Rechnen auf dem Gerät. Laut Vertrag gibt es sie NICHT in Safari, Firefox und den Claude-Handy-Apps (`use('tts')` = null); dort
// und nach jedem Fehler spricht weiter Kokoro (neural.ts), zuletzt die Gerätestimme.
//
// Regeln:
//  - Nie doppelt: vor jedem Wechsel zu Kokoro wird die Claude-Stimme angehalten und ihr Ende abgewartet; Späteres zählt nicht mehr (`alive`).
//  - Nie Stille: kein erster Ton nach START_MS, Kontingent erschöpft, Störung → derselbe Satz kommt sofort von Kokoro.
//  - Der Wille des Nutzers gilt: hält er über Escape bzw. den Stopp-Knopf der Plattform an, spricht niemand anders weiter. Hat er das Vorlesen im
//    Berechtigungsmenü ausgeschaltet (`not_granted`), bleibt es still („do not say the text another way“). Schaltet er es dort wieder ein, erfährt
//    die Seite das nicht: Deshalb fragt genau der nächste eigene Tipp noch einmal nach, von allein nie.

/** `off` = hier nicht verfügbar oder ausgeschaltet · `on` = erster Weg · `denied` = im Berechtigungsmenü der Seite ausgeschaltet. */
export type ClaudeVoiceStatus = 'pending' | 'off' | 'on' | 'denied';
/** `rest` = macht gerade Pause (`until`), solange spricht die eigene Stimme: `limit` = Claude begrenzt das Vorlesen, `trouble` = Störung. */
export type ClaudeRest = { until: number; why: 'limit' | 'trouble' };
export const useClaudeVoice = create<{ status: ClaudeVoiceStatus; rest: ClaudeRest | null }>(() => ({ status: 'pending', rest: null }));

/** Schalter im Browser: `off` = nur die eigene Stimme (für Einstellungen › Stimme). */
export const CLAUDE_VOICE_KEY = `${KEY_PREFIX}voice-claude`;
/** So lange darf der erste Ton dauern, dann übernimmt Kokoro. */
export const START_MS = 3_500;
/**
 * Pause nach „gerade zu viel“ bzw. nach zwei Störungen in Folge. Nennt Claude eine Zeit, gilt genau die; sonst 15 Sekunden, jedes Mal doppelt so
 * lang, höchstens 10 Minuten, nach dem ersten Ton wieder von vorn. Vorher waren es immer mindestens 10 Minuten: Seit die App nach jeder Antwort
 * vorliest (29.12.2026), war die Claude-Stimme damit praktisch nie zu hören (Emrah 30.12.2026).
 */
export const PAUSE_MIN_MS = 15_000;
export const PAUSE_MAX_MS = 10 * 60_000;
/** So lange wird auf die Bestätigung des Stopps gewartet (sonst könnten bei langsamer Verbindung kurz beide Stimmen sprechen). */
const STOP_MS = 1_500;
/** Grenze je Aufruf laut Vertrag. */
const MAX_LINES = 100;

let ns: Tts | null = null;
let pausedUntil = 0;
let slips = 0;
/** Pausen in Folge ohne einen Ton dazwischen. */
let rests = 0;
let restTimer: ReturnType<typeof setTimeout> | null = null;
/** Der Nutzer hat über die Plattform angehalten; bis zu seinem nächsten Tipp lehnt sie automatisches Vorlesen ab. */
let heldByViewer = false;

/** Einmal beim Start: gibt es die Claude-Stimme hier? Fragt nichts und zeigt nichts. */
export async function initClaudeVoice(): Promise<void> {
  if (useClaudeVoice.getState().status !== 'pending') return;
  const set = (status: ClaudeVoiceStatus) => useClaudeVoice.setState({ status });
  // Am iPhone/iPad spricht nach Vertrag höchstens ein eigener Plattform-Knopf – dort bleibt Kokoro der Weg.
  if (isAppleTouch()) return set('off');
  const t = await capability('tts');
  if (!t) return set('off');
  try {
    // `true`: hier gehört der Ton-Schalter der Plattform (Safari, Firefox, Handy-Apps), Vorlesen wäre erst nach dessen Antippen erlaubt.
    if ((await t.soundButton?.(null)) === true) return set('off');
  } catch (err) {
    logWarn('voice:claude', err, 'soundButton');
  }
  ns = t;
  set(local.get(CLAUDE_VOICE_KEY) === 'off' ? 'off' : 'on');
  logInfo('voice:claude', 'Claude-Stimme verfügbar');
}

/** Gibt es sie hier überhaupt? (Für den Schalter in den Einstellungen.) */
export const claudeVoiceOffered = (): boolean => ns !== null;

export function setClaudeVoice(on: boolean): void {
  if (!ns) return;
  if (on) local.remove(CLAUDE_VOICE_KEY);
  else local.set(CLAUDE_VOICE_KEY, 'off');
  if (!on) stopClaudeVoice();
  useClaudeVoice.setState({ status: on ? 'on' : 'off' });
}

/** Soll die nächste Ausgabe zuerst zur Claude-Stimme? (`denied` auch: dann bleibt es bewusst still.) */
export function claudeVoiceWanted(now: number = Date.now()): boolean {
  const s = useClaudeVoice.getState().status;
  return s === 'denied' || (s === 'on' && ns !== null && now >= pausedUntil);
}

/** Spricht hier gerade wirklich die Claude-Stimme? Dann muss die eigene Stimme nicht auf Vorrat rechnen. */
export const claudeVoiceActive = (now: number = Date.now()): boolean => useClaudeVoice.getState().status === 'on' && claudeVoiceWanted(now);

export type ClaudeRun = {
  chunks: readonly string[];
  from: number;
  rate: number;
  alive: () => boolean;
  onWait: (waiting: boolean) => void;
  onChunk: (i: number) => void;
};
/** `next` = ab diesem Stück mit der eigenen Stimme weiter. */
export type ClaudeOutcome = { end: 'done' | 'stopped' } | { end: 'fallback'; next: number };

const codeOf = (err: unknown): string => (typeof err === 'object' && err !== null && typeof (err as { code?: unknown }).code === 'string' ? (err as { code: string }).code : 'unknown');

function pause(why: ClaudeRest['why'], hint?: unknown): void {
  const ms = typeof hint === 'number' && Number.isFinite(hint) && hint > 0 ? hint : Math.min(PAUSE_MAX_MS, PAUSE_MIN_MS * 2 ** rests);
  rests += 1;
  pausedUntil = Date.now() + ms;
  if (restTimer) clearTimeout(restTimer);
  // Anzeige und Verhalten enden zusammen („Bereit“ in den Einstellungen heißt: der nächste Satz geht an Claude).
  restTimer = setTimeout(() => {
    pausedUntil = 0;
    useClaudeVoice.setState({ rest: null });
  }, ms);
  useClaudeVoice.setState({ rest: { until: pausedUntil, why } });
  logInfo('voice:claude', `${why === 'limit' ? 'Claude begrenzt gerade das Vorlesen' : 'Störung'} – ${Math.ceil(ms / 1000)} s lang spricht die eigene Stimme`);
}

/** Es spricht: Störungen und Pausen zählen wieder von vorn (auch wenn „Weiter“ den Satz gleich abbricht). */
function sounded(): void {
  slips = 0;
  rests = 0;
}

/** Was nach einem Fehler gilt. */
function judge(err: unknown): 'stopped' | 'fallback' {
  const code = codeOf(err);
  const e = err as { reason?: string; retryAfterMs?: number };
  switch (code) {
    case 'stopped':
      if (e.reason === 'viewer_stopped') heldByViewer = true;
      return 'stopped';
    case 'busy':
      // Mikrofon oder Rückfrage der Plattform: jetzt nicht dazwischensprechen.
      return 'stopped';
    case 'no_gesture':
      return heldByViewer ? 'stopped' : 'fallback';
    case 'not_granted':
      useClaudeVoice.setState({ status: 'denied' });
      logWarn('voice:claude', err, 'Vorlesen ist für diese Seite ausgeschaltet');
      return 'stopped';
    case 'rate_limited':
      pause('limit', e.retryAfterMs);
      return 'fallback';
    case 'unavailable':
      // „just now“: nicht bis zum Neuladen aufgeben, später wieder versuchen.
      logWarn('voice:claude', err);
      pause('trouble');
      return 'fallback';
    case 'invalid_argument':
      // Nur dieser Text passt nicht: keine Störung der Stimme.
      logWarn('voice:claude', err);
      return 'fallback';
    default:
      logWarn('voice:claude', err);
      slips += 1;
      if (slips >= 2) pause('trouble');
      return 'fallback';
  }
}

/** Kommt diese Ausgabe aus einem frischen Tipp oder Tastendruck? */
const pressed = (): boolean => (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive === true;

/** Spricht die Stücke als eine Ausgabe. Löst immer auf, wirft nie. */
export async function speakClaude(run: ClaudeRun): Promise<ClaudeOutcome> {
  if (useClaudeVoice.getState().status === 'denied' && !pressed()) return { end: 'stopped' };
  const t = ns;
  const lines = run.chunks.slice(run.from);
  if (!t || lines.length > MAX_LINES) return { end: 'fallback', next: run.from };
  let said = run.from - 1;
  let late: () => void = () => undefined;
  const tooLate = new Promise<'late'>((res) => {
    late = () => res('late');
  });
  const timer = setTimeout(() => late(), START_MS);
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let off: () => void = () => undefined;
  run.onWait(true);
  try {
    off = t.onLine(({ id }) => {
      if (!run.alive() || !id?.startsWith(`${tag}:`)) return;
      const i = Number(id.slice(tag.length + 1));
      if (!Number.isInteger(i) || i <= said) return;
      if (said < run.from) run.onWait(false);
      clearTimeout(timer);
      sounded();
      // Es spricht wieder: im Berechtigungsmenü wurde das Vorlesen inzwischen eingeschaltet.
      if (useClaudeVoice.getState().status === 'denied') useClaudeVoice.setState({ status: 'on' });
      said = i;
      run.onChunk(i);
    });
    const reading = t.speak(
      lines.map((text, k) => ({ text, id: `${tag}:${run.from + k}` })),
      // Ohne `voice` spricht die Stimme, die in den Claude-Einstellungen gewählt ist.
      { rate: run.rate, language: 'en-US' },
    );
    const end = await Promise.race([reading, tooLate]);
    if (end !== 'late') {
      sounded();
      heldByViewer = false;
      return { end: run.alive() ? 'done' : 'stopped' };
    }
    // Kein Ton gekommen: erst sicher anhalten, dann die eigene Stimme – nie beide.
    reading.catch(() => undefined);
    await halt(t);
    // War das Vorlesen zuletzt ausgeschaltet und nichts belegt das Gegenteil: still bleiben statt mit anderer Stimme zu sprechen.
    if (!run.alive() || useClaudeVoice.getState().status === 'denied') return { end: 'stopped' };
    judge({ code: 'late', message: `kein Ton nach ${START_MS} ms` });
    return { end: 'fallback', next: run.from };
  } catch (err) {
    if (!run.alive()) return { end: 'stopped' };
    const muted = useClaudeVoice.getState().status === 'denied';
    if (judge(err) === 'stopped' || muted) return { end: 'stopped' };
    await halt(t);
    return run.alive() ? { end: 'fallback', next: said + 1 } : { end: 'stopped' };
  } finally {
    clearTimeout(timer);
    off();
    if (run.alive()) run.onWait(false);
  }
}

async function halt(t: Tts): Promise<void> {
  await Promise.race([t.stop().catch((err: unknown) => logWarn('voice:claude', err, 'stop')), new Promise((r) => setTimeout(r, STOP_MS))]);
}

/** Sofort anhalten (Bildschirmwechsel, neue Ausgabe der eigenen Stimme). Ohne laufende Ausgabe passiert nichts. */
export function stopClaudeVoice(): void {
  if (!ns) return;
  try {
    if (ns.active()) void halt(ns);
  } catch (err) {
    logWarn('voice:claude', err, 'active');
  }
}

/** Nur für Tests. */
export function resetClaudeVoice(): void {
  ns = null;
  pausedUntil = 0;
  sounded();
  if (restTimer) clearTimeout(restTimer);
  restTimer = null;
  heldByViewer = false;
  useClaudeVoice.setState({ status: 'pending', rest: null });
}
