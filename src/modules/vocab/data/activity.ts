// Offensive O1 (Befund B5): Leerlauf erkennen. Zeit, in der die App im Hintergrund liegt oder lange niemand tippt, zählt weder für den Zeitdeckel
// der Wörter noch für die Minuten im Abschluss. Die Aufzeichnung läuft nebenbei (nur Zeitpunkte, nichts wird gespeichert).

/** So lange ohne Tippen, Wischen oder Taste gilt noch als Lesen oder Nachdenken; was darüber liegt, ist Pause. */
export const IDLE_AFTER_MS = 45_000;
/** Ältere Zeitpunkte braucht keine Karte mehr. */
const KEEP_MS = 60 * 60_000;
/** Dichtere Ereignisse (Wischen) werden zusammengefasst. */
const STEP_MS = 1_000;

export class Activity {
  private marks: { t: number; on: boolean }[] = [];
  /** Lebenszeichen (`on`) bzw. App im Hintergrund (`on = false`). */
  mark(t: number, on = true): void {
    const last = this.marks.at(-1);
    if (last && last.on === on && t - last.t < STEP_MS) return;
    this.marks.push({ t, on });
    if (this.marks.length > 4000) this.marks = this.marks.filter((m) => m.t > t - KEEP_MS).slice(-4000);
  }
  /** Leerlauf (ms) zwischen zwei Zeitpunkten: Hintergrund ganz, stille Strecken über {@link IDLE_AFTER_MS} hinaus. */
  idle(from: number, to: number): number {
    if (to <= from) return 0;
    let on = true;
    for (const m of this.marks) if (m.t <= from) on = m.on;
    let at = from;
    let sum = 0;
    const step = (t: number) => {
      const d = t - at;
      sum += on ? Math.max(0, d - IDLE_AFTER_MS) : d;
      at = t;
    };
    for (const m of this.marks) {
      if (m.t <= from || m.t >= to) continue;
      step(m.t);
      on = m.on;
    }
    step(to);
    return sum;
  }
}

let shared: Activity | null = null;

/** Die Aufzeichnung dieses Fensters (einmal angelegt, passive Beobachter); ohne Fenster (Tests, Rechnen) `null`. */
export function windowActivity(): Activity | null {
  if (shared || typeof window === 'undefined' || typeof document === 'undefined') return shared;
  const a = new Activity();
  const seen = () => {
    if (document.visibilityState !== 'hidden') a.mark(Date.now());
  };
  for (const ev of ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove'] as const) window.addEventListener(ev, seen, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => a.mark(Date.now(), document.visibilityState !== 'hidden'));
  shared = a;
  return a;
}
