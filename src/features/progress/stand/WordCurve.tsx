import { useId } from 'react';
import { dayKeyNoon } from '../../../domain/date';
import { useT } from '../../../i18n';

// Fein gezeichnete Wortschatz-Kurve (Paket O6): eine Linie, ein Endpunkt, der Anfangswert als Text (der Endwert ist die Hauptzahl darüber). Keine Achsen, kein Raster. Die Kurve beginnt
// nicht bei null; deshalb steht der Anfangswert immer dabei. Farben nur aus vorhandenen Variablen (`--kurve` in farbe.css, sonst `--act`, `--flieder`).

export type CurvePoint = { d: string; n: number };

const W = 100;
const H = 32;

export function WordCurve({ points, height = 72 }: { points: readonly CurvePoint[]; height?: number }) {
  const { t, num, dateShort } = useT();
  const id = useId();
  const a = points[0];
  const b = points[points.length - 1];
  if (!a || !b || points.length < 7) return null;
  const lo = Math.min(...points.map((p) => p.n));
  const span = Math.max(4, Math.max(...points.map((p) => p.n)) - lo);
  const xy = points.map((p, i) => [(i / (points.length - 1)) * W, H - 2 - ((p.n - lo) / span) * (H - 6)] as const);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
  const end = xy[xy.length - 1]!;
  const from = dateShort(dayKeyNoon(a.d));
  return (
    <figure className="m-0 flex flex-col gap-1.5" data-testid="word-curve" data-from={a.n} data-to={b.n}>
      <div className="relative mr-1" style={{ height }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 block h-full w-full overflow-visible" role="img" aria-label={t('moSCurve', { from, a: a.n, b: b.n })}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--kurve, var(--act))" stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--kurve, var(--act))" stopOpacity="0" />
            </linearGradient>
            {/* Linie: ein zarter Verlauf nach Flieder (`--flieder` in index.css); bei „Graphit“ einfarbig in der Handlungsfarbe. */}
            <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2="0">
              <stop offset="0" stopColor="var(--kurve, var(--act))" />
              <stop offset="1" stopColor="var(--kurve, var(--flieder, var(--act)))" />
            </linearGradient>
          </defs>
          <path d={`${line}L${W} ${H}L0 ${H}Z`} fill={`url(#${id})`} />
          <path d={line} fill="none" stroke={`url(#${id}l)`} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: 'var(--kurve, var(--flieder, var(--act)))', left: '100%', top: `${(end[1] / H) * 100}%` }} aria-hidden="true" />
      </div>
      <figcaption className="lx-tnum flex justify-between text-xs text-muted" aria-hidden="true">
        <span>{`${from} · ${num(a.n)}`}</span>
        <span>{t('moSToday')}</span>
      </figcaption>
    </figure>
  );
}
