import { Icon } from '../Icon';

/** Zeile am Fuß der Übungskarte („Verstehe ich nicht“), Zwilling von „Mehr zum Wort“: feine Linie, ganze Breite, Pfeil rechts – kein loser Link. */
export function FootRow({ label, onClick, testId }: { label: string; onClick: () => void; testId: string }) {
  return (
    <div className="border-t border-line pt-0.5" data-slot="foot-row">
      <button type="button" className="lx-t-support flex min-h-11 w-full items-center justify-between gap-2 text-left font-semibold text-muted hover:text-fg" onClick={onClick} data-testid={testId}>
        {label}
        <Icon name="chevronRight" size={18} className="flex-none" />
      </button>
    </div>
  );
}
