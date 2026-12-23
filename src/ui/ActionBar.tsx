import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import type { IconName } from './Icon';
import { useKeyboardInset } from './chat/keyboard';
import { useInputProfile, useMediaQuery } from '../platform/input';

// Feste Aktionsleiste unten (Gesamtkonzept 3.6, R1/R2): ein Hauptknopf, Zustand gedimmt statt ausgeblendet
// (Prüfen), danach Weiter; Beschriftung blendet in 150 ms um (CSS `lx-bar-in`, bei reduzierter Bewegung abgeschaltet).
// Die Leiste wird in den Anker `#lx-actionbar-host` der Shell gezeichnet (nicht in die Übung): Dort wirken
// weder `transform` der Seitenübergänge noch `backdrop-filter` der Karten auf `position: fixed`.
// Solange sie steht, setzt sie `html[data-actionbar]`; die Seite bekommt Polster in Leistenhöhe (index.css).
// Folgt der Bildschirmtastatur per `visualViewport` (Merkmalserkennung: ohne ihn bleibt sie am unteren Rand).

export const ACTIONBAR_HOST = 'lx-actionbar-host';
let open = 0;
const subscribeNever = () => () => undefined;
const findHost = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.getElementById(ACTIONBAR_HOST));

type Props = {
  children: ReactNode;
  /** Wechselt der Wert, blendet der Inhalt in 150 ms neu ein (Prüfen → Weiter). */
  stateKey?: string;
  /** Kleinere Zusatzknöpfe links vom Hauptknopf (Tipp, Zurücksetzen): nie gefüllt. */
  aside?: ReactNode;
  testId?: string;
  /**
   * `fixed` (Standard): feste Leiste am unteren Rand, in den Anker der Shell gezeichnet.
   * `column`: Split-Layout am Laptop (§4.5) – die Leiste steht unter der linken Spalte (`sticky; bottom: 1rem`)
   * an ihrem Platz im Inhalt, ohne feste Leiste und ohne Polster der Seite.
   */
  placement?: 'fixed' | 'column';
};

export function ActionBar({ children, stateKey = 'main', aside, testId = 'actionbar', placement = 'fixed' }: Props) {
  // Anker der Shell: beim ersten Zeichnen kann er noch fehlen, React fragt nach dem Einhängen erneut.
  const host = useSyncExternalStore(subscribeNever, findHost, () => null);
  const inset = useKeyboardInset();
  // Emrah 04.11.2026 (iPhone aufgeklappt ≈ iPad mini, Handy): Eine feste Leiste am unteren Rand liegt hinter der Bildschirmtastatur – im
  // Claude-Rahmen meldet `visualViewport` die Tastatur nicht verlässlich – und lässt dazwischen leere Fläche. Auf Touch-Geräten steht die
  // Leiste deshalb immer direkt unter dem Inhalt (wie `column`).
  // Großpaket T: auch das Eingabeprofil zählt (Einstellung „Touch“ bzw. erkanntes Touch-Gerät) – die Leiste wechselt nie mitten in der Übung.
  const touchProfile = useInputProfile() === 'touch';
  const coarse = useMediaQuery('(pointer: coarse)') || touchProfile;
  const fixed = placement === 'fixed' && !coarse;
  // Leiste im Inhalt auf Touch-Geräten: die Reiterleiste bleibt trotzdem verborgen, solange eine Übung läuft (wie bei der festen Leiste).
  const inlineOnTouch = placement === 'fixed' && coarse;
  useEffect(() => {
    if (!inlineOnTouch) return;
    const root = document.documentElement;
    root.setAttribute('data-actionbar-inline', '');
    return () => root.removeAttribute('data-actionbar-inline');
  }, [inlineOnTouch]);
  useEffect(() => {
    if (!fixed) return;
    open += 1;
    document.documentElement.setAttribute('data-actionbar', '');
    return () => {
      open = Math.max(0, open - 1);
      if (open === 0) document.documentElement.removeAttribute('data-actionbar');
    };
  }, [fixed]);
  // Mit offener Bildschirmtastatur gilt `padding-bottom: 8px` statt Safe-Area (index.css `[data-kb]`).
  useEffect(() => {
    if (!fixed) return;
    const root = document.documentElement;
    if (inset > 0) root.setAttribute('data-kb', '');
    else root.removeAttribute('data-kb');
    // D3 V-UEBUNG: der Hinweis der Tipp-Runde liegt fest über der Leiste und folgt ihr über die Tastatur (`v-uebung.css`).
    root.style.setProperty('--lx-kb-inset', `${inset}px`);
    return () => {
      root.removeAttribute('data-kb');
      root.style.removeProperty('--lx-kb-inset');
    };
  }, [fixed, inset]);
  if (!fixed) {
    return (
      <div className="lx-actionbar-column" data-testid={testId} data-placement="column">
        <div className="lx-actionbar-inner" key={stateKey}>
          {aside}
          {children}
        </div>
      </div>
    );
  }
  const bar = (
    <div className="lx-actionbar" data-testid={testId} style={inset > 0 ? { bottom: inset } : undefined}>
      <div className="lx-actionbar-inner" key={stateKey}>
        {aside}
        {children}
      </div>
    </div>
  );
  return host ? createPortal(bar, host) : bar;
}

type PrimaryProps = {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Sieht gesperrt aus und meldet sich so, nimmt den Tipp aber an (führt zum fehlenden Schritt). */
  locked?: boolean;
  /** Kurz nach dem Ergebnis: nimmt noch keinen Tipp an (`aria-disabled`), sieht aber schon bereit aus. */
  held?: boolean;
  busy?: boolean;
  busyLabel?: string;
  icon?: IconName;
  iconAfter?: IconName;
  testId: string;
  className?: string;
  [key: `data-${string}`]: string | undefined;
};

/**
 * Gesperrt bleibt der Hauptknopf der größte Knopf am selben Platz, aber flach: dieselbe Form als ruhige Platte mit lesbarer Schrift, ohne Glanz und
 * Schatten (Design-Befund 4, 23.12.2026: der blass gefärbte Knopf sah kaputt aus). Als Stil am Knopf, damit er vor jeder Regel gilt.
 */
const LOCKED = { background: 'var(--act-soft)', color: 'var(--fg-2)', boxShadow: 'inset 0 0 0 1px var(--line-2)', opacity: 1 } as const;

/** Der Hauptknopf der Leiste: gefüllt, 56 px hoch, füllt die Breite (neben einem Zusatzknopf den Rest). */
export function PrimaryAction({ children, onClick, disabled, locked, held, busy, busyLabel, icon, iconAfter, testId, className, ...data }: PrimaryProps) {
  return (
    <Button
      variant="primary"
      size="lg"
      onClick={onClick}
      disabled={disabled}
      {...(locked || held ? { 'aria-disabled': true } : {})}
      data-held={held ? '' : undefined}
      {...(disabled || locked || busy ? { style: LOCKED } : {})}
      busy={busy}
      busyLabel={busyLabel}
      icon={icon}
      iconAfter={iconAfter}
      data-testid={testId}
      className={`lx-actionbar-main sm:w-full ${className ?? ''}`}
      {...data}
    >
      {children}
    </Button>
  );
}
