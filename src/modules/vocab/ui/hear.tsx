import { useEffect, useRef, useState } from 'react';
import { Icon, local, setBandSay, speak, stopSpeech, usePrefetchSpeech, useSpeakWaiting, useSpeech, useT } from '../sharedUi';

// Politur P2 (Emrah 13.11.2026, E3 „Hören“): Ton der Wörter-Karten. Die Einführung und die Vorkarte „Kennst du es schon?“ lesen von selbst
// vor, die Hör-Karten („Hören → Bedeutung“, „Satz hören → Wort“) stellen ihre Frage als Ton. Vorlesen startet erst, wenn die Karte steht,
// Seit 29.12.2026 liest jede Karte nach der Antwort den ganzen Satz vor (`useSayAfter`). Vorgelesen wird
// höchstens einmal je Karte (nie doppelt bei Rücksprung, Neuzeichnen oder StrictMode), und hört beim Kartenwechsel auf.

/** Kann das Gerät gerade vorlesen? (`LearnEnv.audio`; „lädt“ zählt mit – die Stimme kommt dann meist sofort, sonst springt die Karte auf Text.) */
export function audioReady(): boolean {
  const s = useSpeech.getState().status;
  return s === 'ready' || s === 'loading';
}

/** Einstellung „Neue Wörter vorlesen“ (Einstellungen › Stimme, Browser-Bequemlichkeit, Standard an; `app/voice/autoplay.ts` `SPEAK_NEW_KEY`). */
export const speakNewOn = (): boolean => local.get('lx:speak-new') !== '0';

/** Einstellung „Nach der Antwort vorlesen“ (Einstellungen › Stimme und Menü „…“ in der Runde; `app/voice/autoplay.ts` `SPEAK_AFTER_KEY`). */
const AFTER_KEY = 'lx:speak-after';
export const speakAfterOn = (): boolean => local.get(AFTER_KEY) !== '0';
/** Umschalten im Menü „…“; aus = auch das laufende Vorlesen hört auf. */
export function setSpeakAfter(on: boolean): void {
  local.set(AFTER_KEY, on ? '1' : '0');
  if (!on) stopSpeech();
}

/** Meldet den Schalter im Menü „…“ der Runde an, solange das Gerät vorlesen kann. */
export function useSayMenu(): void {
  const [on, setOn] = useState(speakAfterOn);
  const can = useSpeech((s) => s.status !== 'unsupported' && s.status !== 'novoice');
  useEffect(() => {
    if (!can) return;
    setBandSay({
      on,
      toggle: () => {
        setSpeakAfter(!on);
        setOn(!on);
      },
    });
    return () => setBandSay(null);
  }, [on, can]);
}

/** Schon von selbst vorgelesen (Schlüssel je Karte). Lebt, solange die Seite offen ist – auch über das Verlassen der Runde hinweg. */
const said = new Set<string>();

/** Nur für Tests: vergessen, was schon vorgelesen wurde. */
export function resetAutoSpeak(): void {
  said.clear();
}

/**
 * Liest `text` einmal von selbst vor, sobald die Karte steht (`on`). `key` merkt sich die Karte: zeigt die Runde dieselbe Karte noch einmal
 * (Rücksprung, Fortsetzen), bleibt sie still. Wird die Karte verlassen, bevor der Text zu Ende ist, hört das Vorlesen auf und die Karte gilt
 * als nicht vorgelesen. `onSpent` bekommt die Vorlesezeit (sie zählt nicht als Antwortzeit).
 */
export function useAutoSpeak(text: string | null, on: boolean, key: string, onSpent?: (ms: number) => void): void {
  usePrefetchSpeech(text ?? '');
  const spent = useRef(onSpent);
  useEffect(() => {
    spent.current = onSpent;
  });
  useEffect(() => {
    if (!on || !text || said.has(key)) return;
    said.add(key);
    let open = true;
    const start = performance.now();
    void speak(text).then((r) => {
      open = false;
      if (r !== 'done' && r !== 'stopped') said.delete(key);
      spent.current?.(performance.now() - start);
    });
    return () => {
      if (!open) return;
      said.delete(key);
      stopSpeech();
    };
  }, [on, text, key]);
}

/**
 * Nach der Antwort (Emrah 29.12.2026): sobald die Rückmeldung steht (`done`), liest die App den ganzen Satz einmal vor, ohne Satz das Wort –
 * auf jeder Kartenart gleich. „Weiter“ bricht es ab, warten muss man nie.
 */
export function useSayAfter(run: { readonly id: number; sayAfter(): boolean }, text: string, done: boolean, key: string): void {
  useAutoSpeak(text.trim() || null, done && run.sayAfter() && speakAfterOn(), `after|${run.id}|${key}`);
}

/**
 * Großer Anhören-Knopf der Hör-Karten (und kleiner auf der Vorkarte). Nach dem ersten Abspielen heißt er „Noch einmal anhören“. Ohne Stimme
 * unsichtbar – dann zeigt die Karte ohnehin die Textform.
 */
export function HearButton({ text, testId, label, big = false, heard = false, onSpent }: { text: string; testId: string; label: string; big?: boolean; heard?: boolean; onSpent?: (ms: number) => void }) {
  const { t } = useT();
  const status = useSpeech((x) => x.status);
  const speaking = useSpeech((x) => x.speaking);
  const waiting = useSpeakWaiting(text);
  const [played, setPlayed] = useState(heard);
  usePrefetchSpeech(text);
  if (status === 'unsupported' || status === 'novoice' || !text.trim()) return null;
  const play = async () => {
    setPlayed(true);
    const start = performance.now();
    await speak(text);
    onSpent?.(performance.now() - start);
  };
  return (
    <button
      type="button"
      className="lx-kspeak"
      style={big ? { minHeight: 64, padding: '0 24px', fontSize: 18, gap: 10 } : undefined}
      onClick={() => void play()}
      aria-label={label}
      data-testid={testId}
      data-speaking={speaking ? '' : undefined}
      aria-busy={waiting || undefined}
      data-voice-wait={waiting ? '' : undefined}
    >
      <Icon name="speaker" size={big ? 24 : 18} aria-hidden="true" />
      <span>{t(played ? 'vmHearAgain' : 'vmHearPlay')}</span>
    </button>
  );
}
