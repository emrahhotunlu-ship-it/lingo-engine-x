import { dayKeyNoon } from '../../../domain/date';
import type { Moment } from '../../../domain/progress/stand/moment';
import { useT } from '../../../i18n';

// Paket O6: ein Moment als Satz. Text nur aus belegten Angaben (`domain/progress/stand/moment.ts`).

export function useMomentText(): (m: Moment) => string {
  const { t, dateShort } = useT();
  return (m) => {
    switch (m.kind) {
      case 'safe':
        if (m.tries !== null && m.tries > 1) return t('moSM_safeN', { w: m.word, n: m.tries });
        return m.since ? t('moSM_safeSince', { w: m.word, day: dateShort(dayKeyNoon(m.since)) }) : t('moSM_safe', { w: m.word });
      case 'gap':
        return t('moSM_gap', { w: m.word, n: m.days });
      case 'back':
        return t('moSM_back', { w: m.word, n: m.wrong });
      case 'almost':
        return t('moSM_almost', { w: m.word });
      case 'plain':
        return m.right * 2 > m.n && m.n > 1 ? t('moSM_plain', { n: m.n, r: m.right }) : t(`moSM_plainHard_${m.n === 1 ? 'one' : 'other'}`, { n: m.n });
    }
  };
}

export function MomentLine({ moment, className = '' }: { moment: Moment; className?: string }) {
  const text = useMomentText();
  return (
    <p className={`m-0 text-base ${className}`} data-testid="moment-line" data-kind={moment.kind}>
      {text(moment)}
    </p>
  );
}
