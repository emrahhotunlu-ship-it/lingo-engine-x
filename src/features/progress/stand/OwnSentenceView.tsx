import { dayKeyNoon } from '../../../domain/date';
import type { OwnSentence } from '../../../domain/progress/stand/sentences';
import { useT } from '../../../i18n';

// Paket O6: ein eigener, geprüfter Satz mit Datum. Wurde er verbessert, steht das dabei (nie als fehlerfrei ausgegeben).

export function OwnSentenceView({ s, testId = 'own-sentence' }: { s: OwnSentence; testId?: string }) {
  const { t, dateShort } = useT();
  return (
    <figure className="m-0 flex flex-col gap-0.5" data-testid={testId} data-quality={s.quality}>
      <blockquote className="m-0 text-sm text-fg" lang="en">{`“${s.text}”`}</blockquote>
      <figcaption className="text-xs text-muted">{t(s.quality === 'clean' ? 'moSProof' : 'moSProofFixed', { day: dateShort(dayKeyNoon(s.d)) })}</figcaption>
    </figure>
  );
}
