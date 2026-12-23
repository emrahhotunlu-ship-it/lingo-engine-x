import { useMemo } from 'react';
import { dayKeyNoon, weekdayShort } from '../../../domain/date';
import type { LearnDay, LearnDayState } from '../../../domain/progress/stand/week';
import { useT, type MessageKey } from '../../../i18n';

// Wochenreihe (Paket O6): sieben feine Punkte Mo bis So. Gelernt = gefüllt, heute = Ring, frei/kommt noch = leer, Pause = Strich. Nie nur Farbe: jeder
// Punkt hat eine Beschriftung, und ein freier Tag sieht aus wie ein kommender (kein Vorwurf).

const SHAPE: Record<LearnDayState, string> = {
  learned: 'size-3 rounded-full bg-fg',
  today: 'size-3 rounded-full border-[1.5px] border-fg',
  free: 'size-3 rounded-full border border-subtle opacity-60',
  ahead: 'size-3 rounded-full border border-subtle opacity-60',
  pause: 'h-0.5 w-3 rounded-full bg-subtle',
};

export function LearnDots({ days }: { days: readonly LearnDay[] }) {
  const { t, lang } = useT();
  const long = useMemo(() => new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' }), [lang]);
  return (
    <ol className="m-0 grid list-none grid-cols-7 p-0" data-testid="learn-dots">
      {days.map((d) => (
        <li key={d.day} className="flex flex-col items-center gap-1.5" data-testid="learn-day" data-day={d.day} data-state={d.state}>
          <span className="flex h-3 items-center" aria-hidden="true">
            <span className={SHAPE[d.state]} />
          </span>
          <span className={`text-xs ${d.today ? 'font-semibold text-fg' : 'text-muted'}`} aria-hidden="true">
            {weekdayShort(d.day, lang)}
          </span>
          <span className="sr-only">{`${long.format(dayKeyNoon(d.day))}: ${t(`moSDay_${d.state}` as MessageKey)}`}</span>
        </li>
      ))}
    </ol>
  );
}
