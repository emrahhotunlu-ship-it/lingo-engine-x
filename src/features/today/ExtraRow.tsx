import { FOCUS2 } from '../../app/focus';
import { useEffect, useMemo, useState } from 'react';
import { useClock } from '../../app/clock';
import { useNav } from '../../app/nav';
import { useAiAvailable } from '../../ai/scope';
import { useLive } from '../../data/live';
import { BRIDGE_MIN, bridgeMinutesOf } from '../../domain/apply/bridgeTime';
import { addDays } from '../../domain/date';
import { counts, wrongToday } from '../../domain/metrics';
import { useHiddenInput } from '../../engine/HiddenInput';
import { useT } from '../../i18n';
import type { IconName } from '../../ui/Icon';
import { unlockSpeech } from '../../platform/speech';
import { toast } from '../../ui/Toast';
import { VRow, VSheet } from '../../ui/v';
import { checkAvailable, startCheck } from '../check/session';
import { startExtra } from '../vocab/start';
import { useVocabCards } from '../vocab/hub/data';
import { dowOf } from '../../domain/unit/planFor';
import { countMistakes, vocabModuleOn } from '../../modules/vocab/api';
import { logError } from '../../platform/diagnostics';

// „Wenn du mehr willst“ (Relaunch Teil 1c, D2 V-HEUTE; Vorschau H1/L1 `moreRows`, screens.js:91–104): Trennzeile, höchstens DREI Zeilen,
// dann „Alles anzeigen“ (Blatt mit allen Angeboten). Nichts davon zählt für Ring oder Serie (Kap. 2 Nr. 6, Kap. 15); die Unterzeilen sagen es.
// Angebote: „Fehlwörter“ bzw. „Heute falsch – noch einmal“, sonntags der Wochen-Check (montags nachholen) und „Anwenden“ (zwei eigene Sätze). Beide
// waren bis 28.12.2026 Schritt 3 der Pflicht (Emrah: „mach anwenden lieber optional“).
// Neu nach der Pflicht und an erster Stelle (Vorschau, Vokabeltrainer §1): „Wörter üben“ mit der Zahl der fälligen Karten.

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Größe der Extra-Runde „Wörter üben“ (wie „Noch eine Runde“ im Trainer). */
const PRACTICE_SIZE = 10;
/** Sichtbare Zeilen auf Heute (Vorschau: höchstens drei). */
export const MORE_MAX = 3;

/** `tile` = kurze Beschriftung für die Kacheln auf Heute (Kern e, Vorschau „Sprechen · Rollenspiel“). */
export type ExtraLine = { id: string; icon: IconName; label: string; sub: string; tile: [string, string]; run: () => void };

/** Die Angebote von heute in fester Reihenfolge. `done`: Pflicht erledigt („Wörter üben“ steht dann vorn). */
export function useExtraLines(today: string, done: boolean, before: () => void = () => undefined): ExtraLine[] {
  const { t, tn } = useT();
  const api = useHiddenInput();
  const go = useNav((s) => s.go);
  const appProfile = useLive((s) => s.docs['app/profile']);
  const now = useClock((s) => s.now);
  const ai = useAiAvailable();
  // Großpaket B2 (alte Wege abklemmen): mit der neuen Wörter-App führen „Wörter üben“ und „Fehlwörter“ in ihre Runden `free` und `mistakes`,
  // nie mehr in den alten Trainer. Die Zahl der Fehlwörter rechnet wie der Wörter-Reiter (einmal je Lerntag gelesen).
  const vmod = vocabModuleOn(appProfile);
  const cards = useVocabCards(vmod);
  const [mistakes, setMistakes] = useState(0);
  useEffect(() => {
    if (!vmod) return;
    let live = true;
    countMistakes(useClock.getState().now)
      .then((n) => live && setMistakes(n))
      .catch((e: unknown) => logError('today:mistakes', e));
    return () => {
      live = false;
    };
  }, [vmod, today]);

  return useMemo((): ExtraLine[] => {
    const out: ExtraLine[] = [];
    if (done && vmod) {
      out.push({
        id: 'words',
        icon: 'cards',
        label: t('vmWhFree'),
        sub: t('vmWhFreeSub'),
        tile: [t('kernTileWords'), t('kernTileFreeSub')],
        run: () => {
          before();
          go({ name: 'vlearn', kind: 'free' });
        },
      });
    } else if (done) {
      const due = counts(cards, now).due;
      if (due > 0) {
        out.push({
          id: 'words',
          icon: 'cards',
          label: t('vhWordsPractice'),
          sub: t('vhWordsPracticeSub', { n: due }),
          tile: [t('kernTileWords'), t('kernTileWordsSub', { n: due })],
          run: () => {
            before();
            startExtra(api, { deck: 'all', size: PRACTICE_SIZE, label: t('vhWordsPractice') });
          },
        });
      }
    }
    // Auf jedem Gerät „Heute falsch“ (falls es heute falsche Antworten gab).
    const wrong = vmod ? [] : wrongToday(cards, today);
    if (vmod && mistakes > 0) {
      out.push({
        id: 'wrong',
        icon: 'refresh',
        label: t('vmWhMistakes'),
        sub: tn('vmWhMistakesSub', mistakes),
        tile: [t('kernTileMistakes'), tn('kernTileWrongSub', mistakes)],
        run: () => {
          before();
          go({ name: 'vlearn', kind: 'mistakes' });
        },
      });
    }
    if (wrong.length > 0) {
      const keys = new Set(wrong.map((c) => c.key));
      out.push({
        id: 'wrong',
        icon: 'refresh',
        label: t('hxExtraWrong'),
        sub: t('hxExtraWrongSub', { n: wrong.length }),
        tile: [t('kernTileWrong'), tn('kernTileWrongSub', wrong.length)],
        run: () => {
          before();
          startExtra(api, { deck: 'all', pick: (c) => keys.has(c.key), allowNew: false, size: Math.min(10, keys.size), label: t('hxExtraWrong') });
        },
      });
    }
    if (!FOCUS2) out.push({
      id: 'speak',
      icon: 'mic',
      label: t('hxExtraSpeak'),
      sub: t('hxExtraSpeakSub'),
      tile: [t('kernTileSpeak'), t('kernTileSpeakSub')],
      run: () => {
        before();
        go({ name: 'speak' });
      },
    });
    // Kern e (Vorschau „Lesen · Artikel des Tages“): Lesen steht wie Sprechen als freiwilliges Angebot auf Heute.
    if (!FOCUS2) out.push({
      id: 'read',
      icon: 'book',
      label: t('shRead'),
      sub: t('shReadSub'),
      tile: [t('shRead'), t('kernTileReadSub')],
      run: () => {
        before();
        go({ name: 'read' });
      },
    });
    // Wochen-Check: sonntags für diese Woche, montags zum Nachholen; nie mehr Pflicht (Emrah 28.12.2026).
    const dow = dowOf(today);
    const sunday = dow === 7;
    if ((sunday || dow === 1) && checkAvailable(appProfile, sunday ? today : addDays(today, -1)) && Number(obj(appProfile).answers ?? 0) >= 40) {
      out.push({
        id: 'check',
        icon: 'target',
        label: t(sunday ? 'kernTileCheck' : 'hxExtraCheck'),
        sub: t(sunday ? 'hxExtraCheckSunSub' : 'hxExtraCheckSub'),
        tile: [t('kernTileCheck'), t(sunday ? 'kernTileCheckSunSub' : 'kernTileCheckSub')],
        run: () => {
          unlockSpeech();
          before();
          const first = startCheck();
          if (first === 'empty') {
            toast(t('ckEmpty'));
            return;
          }
          if (first === 'typed') api.focusNow();
          go({ name: 'check' });
        },
      });
    }
    // „Anwenden“: zwei eigene Sätze mit einem Wort und einem Grammatik-Muster (Claude prüft sie; ohne Claude keine Kachel).
    if (FOCUS2 && ai) {
      const min = bridgeMinutesOf(obj(appProfile)) ?? BRIDGE_MIN;
      out.push({
        id: 'apply',
        icon: 'sparkle',
        label: t('axKindBridge'),
        sub: t('axMin', { n: min }),
        tile: [t('axTitle'), t('kernTileApplySub', { n: min })],
        run: () => {
          before();
          go({ name: 'applyBridge' });
        },
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, cards, today, appProfile, now, t, vmod, mistakes, ai]);
}

/** Blatt „Alles anzeigen“: alle Angebote von heute (Kennungen wie das frühere Blatt „Extra“). */
function ExtraSheet({ today, done, onClose }: { today: string; done: boolean; onClose: () => void }) {
  const { t } = useT();
  const lines = useExtraLines(today, done, onClose);
  return (
    <VSheet open onClose={onClose} title={t('vhMore')} closeLabel={t('close')}>
      <div className="lx-vh-sheet" data-testid="today-extra-sheet">
        <div>
          {lines.map((l) => (
            <VRow key={l.id} icon={l.icon} title={l.label} sub={l.sub} onClick={l.run} data-testid="extra-line" id={`extra-${l.id}`} />
          ))}
        </div>
        <p className="lx-vh-note">{t('hxExtraNote')}</p>
      </div>
    </VSheet>
  );
}

/** Zeilen und „Alles anzeigen“ (ohne Trennzeile; die setzt der Aufrufer: Handy Trennzeile, Laptop Abschnitt in der Kontextspalte). */
export function MoreRows({ today, done, idp = '', tiles = false }: { today: string; done: boolean; idp?: string; tiles?: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const go = useNav((s) => s.go);
  const lines = useExtraLines(today, done);
  return (
    <div className="lx-vh-more" data-testid={`${idp}more-rows`} data-tiles={tiles ? '' : undefined}>
      {tiles ? (
        // Kern e (Vorschau): ruhige Kacheln „Sprechen · Rollenspiel“ – am Handy zwei nebeneinander, am Monitor untereinander.
        <div className="lx-kh-tiles">
          {lines.slice(0, MORE_MAX).map((l) => (
            <button key={l.id} type="button" className="lx-kh-tile" onClick={l.run} data-testid="more-row" id={`${idp}more-${l.id}`}>
              <b>{l.tile[0]}</b>
              <span>{l.tile[1]}</span>
            </button>
          ))}
        </div>
      ) : (
        <div>
          {lines.slice(0, MORE_MAX).map((l) => (
            <VRow key={l.id} icon={l.icon} title={l.label} sub={l.sub} onClick={l.run} data-testid="more-row" id={`${idp}more-${l.id}`} />
          ))}
        </div>
      )}
      {/* „Alles anzeigen“ nur, wenn das Blatt wirklich mehr zeigt als die Zeilen hier (sonst stünde dasselbe zweimal da, Kap. 15). */}
      {/* Praxis (Lesen, Sprechen, Satzbau, Schreiben, Kurse) ist seit UX-Neuanfang B kein Reiter mehr, sondern hier erreichbar. */}
      <div className="lx-vh-more-all">
        {lines.length > MORE_MAX && (
          <button type="button" className="lx-vh-link" onClick={() => setOpen(true)} data-testid="today-extra">
            {t('vhMoreAll')}
          </button>
        )}
        {/* „Mehr schreiben üben“ ohne „Anwenden –“ davor: die Kachel heißt schon „Anwenden“ (sonst zweimal auf Heute). */}
        <button type="button" className="lx-vh-link" onClick={() => go({ name: 'apply' })} data-testid={`${idp}today-practice`}>
          {t(FOCUS2 ? 'vhApplyAll' : 'vhPracticeAll')}
        </button>
      </div>
      {open && <ExtraSheet today={today} done={done} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Handy und schmale Laptops: Kopf „Freiwillig – nur wenn du Zeit hast“ (Kern e, Vorschau) und die Kacheln. */
export function ExtraRow({ today, done }: { today: string; done: boolean }) {
  const { t } = useT();
  return (
    <section className="lx-vh-moresec lx-kh-free" aria-labelledby="td-more-title">
      <h2 id="td-more-title" className="lx-kh-lbl">
        {t('kernFreeHead')}
      </h2>
      <MoreRows today={today} done={done} tiles />
    </section>
  );
}
