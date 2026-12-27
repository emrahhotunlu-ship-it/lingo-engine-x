import { isEvade, type WordJudgement } from '../prompts/judge';
import type { useT } from '../sharedUi';
import type { UseVerdict } from '../prompts/common';

/** Farbe und Zeichen je Urteil (Anwenden-Karte und nachgekommene Ergebnisse). `z`: gefüllter Zeichen-Kreis (`data-z`, farbe.css). */
export const TONE: Record<UseVerdict, { text: string; line: string; dot: string; z?: 'ok' | 'near' | 'wrong'; icon: 'check' | 'minus' | 'close' | 'info' }> = {
  ok: { text: 'text-ok-text', line: 'decoration-ok', dot: 'bg-ok-soft', z: 'ok', icon: 'check' },
  odd: { text: 'text-near-text', line: 'decoration-near', dot: 'bg-near-soft', z: 'near', icon: 'minus' },
  wrong: { text: 'text-wrong-text', line: 'decoration-wrong', dot: 'bg-wrong-soft', z: 'wrong', icon: 'close' },
  thin: { text: 'text-muted', line: 'decoration-line-strong', dot: 'bg-surface', icon: 'info' },
  unused: { text: 'text-muted', line: 'decoration-line-strong', dot: 'bg-surface', icon: 'info' },
};

/** Ein Satz warum. Ausgewichen: erst, was dastand – sonst wirkt „nicht benutzt“ neben der Begründung widersprüchlich (Offensive O8). */
export function whyOf(t: ReturnType<typeof useT>['t'], r: Pick<WordJudgement, 'v' | 'at' | 'why'>, w: string): string {
  if (isEvade(r)) return `${t('vmUseWhy_evade', { at: r.at, w })} ${r.why}`.trim();
  return r.why || t(r.v === 'thin' ? 'vmUseWhy_thin' : r.v === 'unused' ? 'vmUseWhy_unused' : r.v === 'ok' ? 'vmUseWhy_ok' : 'vmUseWhy_err', { w });
}
