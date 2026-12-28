import { useMemo } from 'react';
import { fehlersaetzeDue, fixToday, Row, RowList, TabTitle, useAiAvailable, useClock, useInputProfile, useLive, useNav, useT, useToday, useTodayPlan, type IconName, type MessageKey } from '../sharedUi';
import { BRIDGE_MIN, BRIDGE_STAT_MIN, bridgeMinutes, readBridgeStat } from '../shared';
import type { WriteKind } from '../domain/count';
import { LateResults } from './LateResults';

// Seite „Anwenden“ (F3, anwenden-plan.md „Seite Anwenden“; ersetzt unter Fokus 2.0 den Praxis-Hub). Seit 28.12.2026 (Emrah: „mach anwenden lieber
// optional“) ist hier alles freiwillig, nichts zählt zur Pflicht:
// 1. „Frei üben“: zwei eigene Sätze mit einem Wort und einem Grammatik-Muster, Mail beantworten, Mail schreiben, Artikel zusammenfassen in voller
//    Länge (ehrliche Zeitangabe) und der Text mit eigenen Wörtern.
// 2. „Fehler korrigieren“: fällige Fehlersätze.
// Test-Kennungen `apply-hub`, `hub-combo-own` und `hub-repair-round` bleiben wie im bisherigen Hub.

const KINDS: readonly WriteKind[] = ['reply', 'write', 'summary'];
const ICON: Record<WriteKind, IconName> = { reply: 'send', write: 'pen', summary: 'book' };
const TITLE: Record<WriteKind, MessageKey> = { reply: 'axKindReply', write: 'axKindWrite', summary: 'axKindSummary' };
const WHY: Record<WriteKind, MessageKey> = { reply: 'axWhyReply', write: 'axWhyWrite', summary: 'axWhySummary' };
const TEST_ID: Record<WriteKind, string> = { reply: 'ax-row-reply', write: 'ax-row-write', summary: 'ax-row-summary' };
/** Ehrliche Zeit der freien Schreibübungen in voller Länge: am Handy rund 6, am Laptop bis rund 9 Minuten. */
const FREE_MIN: readonly [number, number] = [6, 9];

export function ApplyPage() {
  const { t } = useT();
  // Wörter-App an: „Text mit deinen Wörtern“ (vorher am Ende der Wörter-Pflicht, Emrah 07.11.2026 „A“).
  const wordsOn = useLive((s) => (s.docs['app/profile']?.vcfg as { mod?: unknown } | undefined)?.mod === 1);
  const go = useNav((s) => s.go);
  const today = useClock((s) => s.today);
  const now = useClock((s) => s.now);
  const ai = useAiAvailable();
  const device = useInputProfile();
  const profile = useLive((s) => s.docs['app/profile']);
  const grammar = useLive((s) => s.collections.grammar);
  const repairDoc = useLive((s) => s.docs['app/repair']);
  const plan = useTodayPlan((s) => (s.plan && s.plan.d === today ? s.plan : null));
  const fixOpen = useToday((s) => s.duties.items.some((d) => d.id === 'ch:u-again' && d.state === 'open'));

  // „Fehler korrigieren“: nur, was nach dem Pflichtschritt von heute noch fällig ist (nie dieselben Sätze zweimal anbieten).
  const moreFix = useMemo(() => {
    const due = fehlersaetzeDue({ grammarDocs: grammar ?? new Map(), repairDoc, nowMs: now, today });
    return fixOpen ? Math.max(0, due - fixToday({ plan, fixDue: due })) : due;
  }, [grammar, repairDoc, now, today, plan, fixOpen]);

  // Zwei eigene Sätze: die gemessene Zeit, sobald genug eigene Sätze gemessen sind; sonst der Standard.
  const stat = readBridgeStat(profile);
  const freeMin = stat && stat.n >= BRIDGE_STAT_MIN ? bridgeMinutes(stat.ms) : BRIDGE_MIN;

  return (
    <div className="lx-ax mx-auto flex w-full max-w-[47.5rem] flex-col gap-6 pt-2 pb-6" data-testid="apply-hub" data-v="3" data-profile={device}>
      <TabTitle title={t('axTitle')} sub={<p className="lx-ax-hint m-0 text-muted">{t('axLead')}</p>} />

      <LateResults />

      <RowList title={t('axAll')} testId="ax-all">
        <Row
          icon="sparkle"
          channel="speak"
          title={t('axKindBridge')}
          sub={!ai ? t('axNeedsAi') : `${t('axMin', { n: freeMin })} · ${t('axWhyBridge')}`}
          chevron
          onClick={() => go({ name: 'applyBridge' })}
          disabled={!ai}
          testId="hub-combo-own"
          data={{ 'data-kind': 'bridge' }}
        />
        {KINDS.map((kind) => (
          <Row
            key={kind}
            icon={ICON[kind]}
            channel="speak"
            title={t(TITLE[kind])}
            sub={!ai ? t('axNeedsAi') : `${t('axMinRange', { a: FREE_MIN[0], b: FREE_MIN[1] })} · ${t(WHY[kind])}`}
            chevron
            onClick={() => go({ name: 'applyTask', kind })}
            disabled={!ai}
            testId={TEST_ID[kind]}
            data={{ 'data-kind': kind }}
          />
        ))}
        {wordsOn && <Row icon="sparkle" channel="speak" title={t('axUseTitle')} sub={`${t('axMin', { n: 5 })} · ${t('axUseSub')}`} chevron onClick={() => go({ name: 'vlearn', kind: 'use' })} testId="ax-row-use" />}
      </RowList>

      {moreFix > 0 && (
        <RowList label={t('axFixTitle')} testId="ax-fix">
          <Row icon="refresh" channel="speak" title={t('axFixTitle')} sub={t(moreFix === 1 ? 'axFixSub_one' : 'axFixSub_other', { n: moreFix })} onClick={() => go({ name: 'repairRound' })} testId="hub-repair-round" />
        </RowList>
      )}
    </div>
  );
}
