import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AiMark, AiRunPanel, Button, ExerciseShell, ExerciseTop, FootRow, Icon, isBusy, KEY_PREFIX, local, saveBridgeStat, SentenceInput, SessionEnd, Skeleton, stepNextLabel, takeTutorCall, unitDone, useAiAvailable, useAsk, useClock, useLive, useNav, useSettled, useT, type IconName, type MessageKey, type ScreenProps, type ShellFeedback } from '../sharedUi';
import { dismissCheck, KeyboardRoom, readPartial, recordFlag, retryCheck, submitCheck, useCapabilities, useChecks, useTouchTyping } from '../sharedStep';
import { alignWords, applyBridgeGoal, applyBridgeHelp, BRIDGE_N, bridgeNeedsFix, bridgeWordInText, ladderNext, ladderOf, ladderStep, patternById, spanOf, termExplainer, tutorCtx } from '../shared';
import type { BridgeHelpOut, BridgeOut, BridgeTarget, LadderEvent, LadderState, PatVerdict, PatWhy, WordWhy } from '../shared';
import { bridgeExample } from '../domain/bridgeExample';
import { bridgeAskVars, bridgeHelpVars, bridgeVerdict, evaded, frameTask, hasFix, patMark, starterUsed, unfinished, wordMark, type BridgeTask, type Mark } from '../domain/bridgeResult';
import { BRIDGE_CHECK, onSaved, outOf, useBridgeCheck, usePartialText, type BridgeMeta } from './bridgeCheck';
import { useBridgeTargets } from './bridgeData';
import type { BridgeSaved } from './bridgeSave';
import { bookLadder, LookCard, StepCard, type StepResult } from './BridgeSteps';
import { LateResults } from './LateResults';
import { Marked } from './Marked';
import { startOrderRound } from './route';

// Brücken-Sätze (Großpaket P „Politur“, P4; Entscheidung E2 vom 13.11.2026): Pflicht-Schritt 3 „Anwenden“ und freie Zusatzrunde.
// Je Satz EIN Wort aus der Wörter-App und EIN Grammatik-Muster, beide sichtbar und verbindlich („Benutze: …“), dazu Situation und Satzanfang.
// Claude prüft Wort und Muster getrennt (`apply-bridge@1`); die Rückmeldung hat drei Zeilen: Wort, Muster, „Merk dir“.
// Die vier Pflichtfragen stehen an fester Stelle (Kap. 2 Nr. 4): Was soll ich tun (Aufgabe) · Wozu (Zweck unter der Aufgabe) · Was hatte ich, was
// ist richtig (Vergleich „Du → besser“, nur bei Fehler) · Warum (je Element ein Satz, auch bei richtig).
// Bei Fehler erst „Nochmal selbst schreiben“, dann die bessere Fassung; die Profi-Fassung ist aufklappbar.
// Live-Kommentar 07.12.2026 (`cp.pp`: „viel zu komplex und ohne Hilfe“): unter dem Musternamen steht immer, was das Muster bedeutet (`use`), darunter
// IMMER ein Musterbeispiel mit Übersetzung (auch mit Satzanfang), und der ruhige Knopf „Hilfe – Beispiel mit meinem Wort“ (`apply-bridge-help@1`,
// ein Claude-Aufruf, nur mit Claude sichtbar). Der Hilfe-Satz wird nur gezeigt, nie ins Feld übernommen; nach der Hilfe zählt das Muster nicht als
// „frei verwendet“ (wie beim übernommenen Satzanfang), die Urteile bleiben gleich.
// Offensive O4 (Emrah 23.12.2026: „Passiv Partizip als Anwende-Übung … keine Ahnung was das ist“):
//  - Aufgabe vom Sinn her: erst Situation und Aussage („Sag ihm, dass …“), dann das Wort, dann „So geht es“ mit Beispiel. Situation und Aussage passen
//    zu Wort UND Muster (`apply-bridge-goal@1`, ein Aufruf beim Öffnen); ohne Claude der geprüfte Rahmen des Musters.
//  - Stufen statt Sprung (`domain/apply/ladder.ts`): ansehen → ergänzen → umbauen → eigener Satz; „Verstehe ich nicht“ geht eine leichtere Stufe zurück.
//  - Nicht auf Claude warten: der Satz wird abgegeben (`bridgeCheck.ts`), das Urteil steht vor der Erklärung, „Weiter“ geht immer.
// Ziele, Position und Ergebnisse dieses Lerntags stehen im Browser-Speicher (Fortsetzen nach Verlassen; Kap. 15: nichts würfelt sich neu);
// Ergebnis, Fehlersatz und Belege stehen in der Datenbank (`bridgeSave.ts`).

/** Ergebnis eines Satzes bzw. einer Karte; `id` = abgegeben, Ergebnis kommt noch (`useChecks`). */
type Done = { ok: boolean } | { id: string };
type Goal = { sit: string; say: string };
type Target = BridgeTarget & { goal?: Goal };
/** `steps` = Karten zum laufenden Muster (Stufen 1 bis 3), `lad` = seine Stufe, `used` = schon gestellte Aufgaben. `pos` = Zahl der Sätze: Schlussseite. */
type Step = { lad: LadderState; steps: number; used: string[]; /** Abgegebener eigener Satz (`ai/checks.ts`), bevor „Weiter“ kam; `true`/`false` = Urteil schon gesehen (`seenCheck`). */ sent?: string | boolean };
type Stored = { targets: Target[]; pos: number; results: Done[]; step?: Step | null };
type Unit = 1 | 2 | 3 | 4 | 5;

const WORD_WHY: Record<WordWhy, MessageKey> = {
  today: 'axBWordWhy_today',
  yesterday: 'axBWordWhy_yesterday',
  learning: 'axBWordWhy_learning',
  sits: 'axBWordWhy_sits',
  known: 'axBWordWhy_known',
  legacy: 'axBWordWhy_legacy',
};
const PAT_WHY: Record<PatWhy, MessageKey> = { today: 'axBPatWhy_today', safe: 'axBPatWhy_safe', firm: 'axBPatWhy_firm', known: 'axBPatWhy_known' };
const WORD_LABEL: Record<BridgeOut['word']['v'], MessageKey> = { ok: 'axBWord_ok', odd: 'axBWord_odd', wrong: 'axBWord_wrong', thin: 'axBWord_thin', unused: 'axBWord_unused' };
const PAT_LABEL: Record<PatVerdict, MessageKey> = { ok: 'axBPat_ok', wrong: 'axBPat_wrong', avoided: 'axBPat_avoided', unsure: 'axBPat_unsure' };
const WORD_FALLBACK: Record<BridgeOut['word']['v'], MessageKey> = { ok: 'axBWordWhyOk', odd: 'axBWordWhyErr', wrong: 'axBWordWhyErr', thin: 'axBWordWhyThin', unused: 'axBWordWhyUnused' };
const PAT_FALLBACK: Record<PatVerdict, MessageKey> = { ok: 'axBPatWhyOk', wrong: 'axBPatWhyErr', avoided: 'axBPatWhyAvoided', unsure: 'axBPatWhyUnsure' };
// Falsch ist rot, richtig grün (Emrah 27.12.2026); offen bleibt neutral.
const TONE: Record<Mark, string> = { ok: 'bg-ok-soft text-ok-text', bad: 'bg-wrong-soft text-wrong-text', open: 'bg-surface-strong text-muted' };
const ICON: Record<Mark, IconName> = { ok: 'check', bad: 'close', open: 'minus' };

const unitOf = (v: unknown): Unit | null => (v === 1 || v === 2 || v === 3 || v === 4 || v === 5 ? v : null);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Gespeicherter Stand einer Runde (nur dieser Lerntag); Ungültiges und unbekannte Muster werden verworfen. */
function readStored(key: string, unit: boolean): Stored | null {
  const v = local.getJson<{ targets?: unknown; pos?: unknown; results?: unknown; step?: unknown }>(key);
  if (!v || !Array.isArray(v.targets) || !v.targets.length || typeof v.pos !== 'number' || v.pos < 0 || v.pos > v.targets.length || !Array.isArray(v.results)) return null;
  const ok = v.targets.every((x) => {
    const tg = x as Partial<BridgeTarget> | null;
    return !!tg && !!tg.word && isStr(tg.word.key) && isStr(tg.word.word) && isStr(tg.pat) && isStr(tg.topic) && !!patternById(tg.pat);
  });
  if (!ok) return null;
  const st = v.step as Partial<Step> | null | undefined;
  const step = st && st.lad && [1, 2, 3, 4].includes(st.lad.s) && typeof st.steps === 'number' && Array.isArray(st.used) ? (st as Step) : null;
  // Nach dem Abgeben oder nach dem Ergebnis verlassen: weiter mit dem nächsten Satz, nie derselbe noch einmal; das Ergebnis steht am Ende (O4 Punkt 8).
  const sent = v.pos < v.targets.length ? step?.sent : undefined;
  const results = sent === undefined ? (v.results as Done[]) : [...(v.results as Done[]), typeof sent === 'string' ? { id: sent } : { ok: sent }];
  const pos = sent === undefined ? v.pos : v.pos + 1;
  // Alles abgegeben, aber kein Ergebnis mehr da (nie geprüft und weggelegt): eine neue Runde statt einer leeren Schlussseite.
  if (pos >= v.targets.length && results.length && !results.some(hasResult)) return null;
  // Freie Runde ganz fertig und kein spätes Ergebnis mehr ungelesen: „Frei üben“ beginnt mit neuen Sätzen statt mit der alten Schlussseite.
  if (!unit && pos >= v.targets.length && !results.some((r) => 'id' in r && hasResult(r))) return null;
  return { targets: v.targets as Target[], pos, results, step: sent === undefined ? step : null };
}

/** Kennt die Schlussseite das Ergebnis (oder steht es noch aus)? */
const hasResult = (r: Done): boolean => !('id' in r) || useChecks.getState().items.some((c) => c.id === r.id);

/** Musterbeispiel (Live-Kommentar 07.12.2026), fest je Wort und Muster, Musterform hervorgehoben, Übersetzung darunter. */
function PatternExample({ pat, seed }: { pat: Parameters<typeof bridgeExample>[0]; seed: string }) {
  const example = bridgeExample(pat, seed);
  if (!example) return null;
  return (
    <div className="flex flex-col gap-0.5" data-testid="bx-example" data-mark={example.mark ? 'true' : 'false'}>
      <Marked text={example.en} marks={example.mark} testId="bx-example-en" />
      {example.de && (
        <span lang="de" className="lx-t-meta text-muted" data-testid="bx-example-de">
          {example.de}
        </span>
      )}
    </div>
  );
}

/** Aufklapper der Profi-Fassung (wie `Fold` der Schreibübungen; eigene Abschrift, damit beide Bildschirme getrennte Stücke bleiben). */
function Fold({ label, testId, children, open: given, onToggle }: { label: string; testId: string; children: ReactNode; open?: boolean; onToggle?: (open: boolean) => void }) {
  const [own, setOwn] = useState(false);
  const open = given ?? own;
  const id = useId();
  const toggle = (): void => {
    if (onToggle) onToggle(!open);
    else setOwn((o) => !o);
  };
  return (
    <div className="flex flex-col gap-2" data-open={String(open)}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={toggle} data-testid={testId} className="lx-leise">
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={18} />
        {label}
      </button>
      {open && (
        <div id={id} className="flex flex-col gap-3">
          {children}
        </div>
      )}
    </div>
  );
}

const helpMarks = (h: BridgeHelpOut): Array<[number, number]> | null => {
  const sp = spanOf(h.sentence, h.at);
  return sp ? [sp] : null;
};

const blur = (): void => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

/** Zeit seit `t0` (ms, nie negativ) und eine Zeitmarke nach `last` – außerhalb der Komponente (Ereignis-Handler, nicht beim Zeichnen). */
const elapsedMs = (t0: number): number => Math.max(0, Math.round(performance.now() - t0));
const stampAfter = (last: number): number => Math.max(Date.now(), last + 1);

export function ApplyBridgeScreen({ route }: ScreenProps<'applyBridge'>) {
  const { t } = useT();
  const back = useNav((s) => s.back);
  const go = useNav((s) => s.go);
  const today = useClock((s) => s.today);
  const [day] = useState(today);
  const [unit] = useState(() => unitOf(route.unit));
  const [n] = useState(() => (route.n === 1 ? 1 : BRIDGE_N));
  const ai = useAiAvailable();
  const saveKey = `${KEY_PREFIX}bridge:${day}:${unit ?? 'free'}:${n}`;
  const [stored] = useState(() => readStored(saveKey, !!unit));
  const load = useBridgeTargets({ day, n, free: !unit, frozen: !!stored });
  // Ziele einfrieren, sobald sie erstmals da sind (die Daten können nach dem Öffnen eintreffen).
  const [targets, setTargets] = useState<Target[] | null>(() => stored?.targets ?? null);
  if (!targets && load.state === 'ready') setTargets(load.targets);

  const close = (): void => {
    blur();
    back();
  };
  // Ohne Claude oder ohne passende Ziele: im Tagesweg geht es mit Satzbau weiter (ohne KI erfüllbar, der alte Weg).
  const orderInstead = (): void => {
    if (!unit) return;
    blur();
    if (startOrderRound(day, unit)) go({ name: 'drill', kind: 'order', ctx: 'duty' });
  };
  const frame = (body: ReactNode, state: string): ReactNode => (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 py-4 sm:py-8" data-testid="bridge" data-state={state} data-mode={unit ? 'duty' : 'free'}>
      {body}
    </div>
  );
  const unavailable = (text: string, testId: string): ReactNode =>
    frame(
      <>
        <ExerciseTop onClose={close} ctx={unit ? 'duty' : 'xtra'} />
        <div className="lx-glass flex flex-col gap-3 rounded-[var(--radius-card)] p-5" data-testid={testId}>
          <p className="lx-t-support m-0 text-muted">{text}</p>
          {unit ? (
            <Button variant="primary" className="self-start" onClick={orderInstead} data-testid="bx-order-instead">
              {t('axBOrderInstead')}
            </Button>
          ) : (
            <Button variant="secondary" className="self-start" onClick={close} data-testid="bx-back">
              {t('axBBack')}
            </Button>
          )}
        </div>
      </>,
      'unavailable',
    );

  if (!ai && !stored) return unavailable(t('axBUnavailable'), 'bx-unavailable');
  if (!targets)
    return frame(
      <>
        <ExerciseTop onClose={close} ctx={unit ? 'duty' : 'xtra'} />
        <Skeleton className="h-64 w-full" />
      </>,
      'loading',
    );
  if (!targets.length) return unavailable(t('axBNone'), 'bx-none');
  return frame(<Round targets={targets} unit={unit} saveKey={saveKey} stored={stored} onClose={close} />, 'open');
}

type RoundProps = { targets: Target[]; unit: Unit | null; saveKey: string; stored: Stored | null; onClose: () => void };
/** So lange wartet die Karte höchstens auf Claudes Situation, dann gilt der geprüfte Rahmen (Emrah wartet nie auf Claude). */
const GOAL_WAIT_MS = 4000;

function Round({ targets: given, unit, saveKey, stored, onClose }: RoundProps) {
  const { t, lang } = useT();
  const day = useClock((s) => s.today);
  const [targets, setTargets] = useState<Target[]>(given);
  const [pos, setPos] = useState(() => stored?.pos ?? 0);
  const [results, setResults] = useState<Done[]>(() => stored?.results ?? []);
  const ladderAt = (at: number): Step => {
    const x = targets[at];
    return { lad: x ? ladderOf(useLive.getState().collections.grammar?.get(x.topic), x.pat, day) : { s: 4, k: 0, w: 0, d: null }, steps: 0, used: [] };
  };
  const [step, setStep] = useState<Step>(() => stored?.step ?? ladderAt(stored?.pos ?? 0));
  const durations = useRef<number[]>([]);
  const shownAt = useRef(0);
  const worked = useRef(false);
  const [startedAt] = useState(() => performance.now());
  /** Marke dieser Runde für `app/profile.abm` (dieselbe Runde zählt höchstens einmal, auch bei doppeltem „Fertig“). */
  const [round] = useState(() => `${saveKey.slice(KEY_PREFIX.length)}:${Date.now().toString(36)}`.slice(-40));
  const [endedAt, setEndedAt] = useState(0);
  const checks = useChecks((s) => s.items);

  // Situation und Aussage je Satz: EIN Aufruf beim Öffnen, nur wenn Claude in dieser Ansicht schon geantwortet hat (nie ein Zustimmungsdialog ungefragt).
  // Ob gefragt wird, steht schon beim ersten Zeichnen fest: sonst nähme der erste Satz sofort den Rahmen und Claudes Situation käme nie an.
  const { run: goalRun } = useAsk(applyBridgeGoal);
  const asked = useRef(false);
  const [goalItems] = useState(() =>
    !useCapabilities.getState().sampleConfirmed
      ? []
      : targets.flatMap((x, i) => {
          const p = i >= pos && !x.goal ? patternById(x.pat) : null;
          return p ? [{ id: `s${i}`, word: x.word.word, meaning: x.word.de, pat: { say: p.say?.en ?? p.use.en, form: p.form.en, example: p.ex[0]?.en ?? '' } }] : [];
        }),
  );
  const [goalBusy, setGoalBusy] = useState(goalItems.length > 0);
  useEffect(() => {
    if (asked.current || !goalItems.length) return;
    asked.current = true;
    void goalRun({ items: goalItems, uiLang: lang, ctx: tutorCtx(useLive.getState().docs['app/profile']) }).then((out) => {
      setGoalBusy(false);
      if (out) setTargets((l) => l.map((x, i) => { const g = out.goals.find((y) => y.id === `s${i}`); return g && !x.goal ? { ...x, goal: { sit: g.sit, say: g.say } } : x; }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    shownAt.current = performance.now();
    worked.current = false;
  }, [pos]);
  const ids = results.flatMap((r) => ('id' in r ? [r.id] : []));
  const over = pos >= targets.length;
  useEffect(() => {
    if (over && !ids.length) local.remove(saveKey);
    else local.set(saveKey, JSON.stringify({ targets, pos, results, step }));
  }, [saveKey, targets, pos, results, step, over, ids.length]);

  const cur = targets[pos] ?? null;
  const pat = cur ? patternById(cur.pat) : null;

  /** Tagesweg: nach dem letzten Satz ist Schritt 3 erledigt; als Anwenden-Tag zählt er nur, wenn etwas bearbeitet wurde. `stay`: die Schlussseite bleibt. */
  const finishUnit = (list: readonly Done[], stay: boolean): void => {
    if (unit) unitDone(unit, undefined, { apDone: list.length > 0, stay });
  };
  // Nach dem letzten Abgeben verlassen oder die App geschlossen: die Runde öffnet auf der Schlussseite, und der Schritt zählt.
  useEffect(() => {
    if (over) finishUnit(results, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Mit dem Knopf der Schlussseite sind die Ergebnisse gesehen; weggelegt werden sie, wenn die Seite zu ist (nach ✕ bleiben sie auf „Anwenden“). */
  const seen = useRef<readonly string[]>([]);
  useEffect(
    () => () => {
      for (const c of useChecks.getState().items) if (c.state === 'done' && seen.current.includes(c.id)) dismissCheck(c.id);
    },
    [],
  );
  /** Weiter zum nächsten Muster. `add` = Ergebnis dieses Satzes, falls es eines gibt. */
  const advance = (add: Done | null): void => {
    const list = add ? [...results, add] : results;
    // Nur Bearbeitetes ist eine Messung; die Zeit läuft vom Zeigen des Musters bis „Weiter“ (alle Stufen, Schreiben, Rückmeldung lesen).
    if (add || worked.current) durations.current.push(Math.round(performance.now() - shownAt.current));
    const last = pos + 1 >= targets.length;
    setResults(list);
    setPos(pos + 1);
    setStep(ladderAt(pos + 1));
    setEndedAt(performance.now());
    blur();
    if (!last) return;
    if (durations.current.length) void saveBridgeStat(durations.current, round);
    // Gezählt wird jetzt. Steht noch ein Ergebnis aus, zeigt erst die Schlussseite alle Sätze; sonst geht es wie bisher sofort weiter.
    finishUnit(list, list.some((r) => 'id' in r));
  };

  /** Stufe weiterschalten (gespeichert ist sie schon: `StepCard`, `bridgeCheck.ts` bzw. hier für „angesehen“ und „Verstehe ich nicht“). */
  const onStep = (ev: LadderEvent, task: StepResult | null): void => {
    if (!cur) return;
    worked.current = true;
    const lad = ladderStep(step.lad, ev, day);
    if (!task) bookLadder(cur, ev, day);
    const ok = task?.ok ?? null;
    if (ok !== null) setResults((l) => [...l, { ok }]);
    setStep({ lad, steps: step.steps + (task ? 1 : 0), used: task ? [...step.used, task.key] : step.used });
    blur();
  };

  /** Karte der Stufe 2 oder 3 nach dem Prüfen verlassen: buchen und den Stand für das Fortsetzen festhalten (die Runde selbst wird gerade abgebaut). */
  const onStepLeave = (ev: LadderEvent, task: StepResult): void => {
    if (!cur) return;
    local.set(saveKey, JSON.stringify({ targets, pos, results: task.ok === null ? results : [...results, { ok: task.ok }], step: { lad: ladderStep(step.lad, ev, day), steps: step.steps + 1, used: [...step.used, task.key] } }));
  };

  if (over || !cur || !pat) {
    const here = results.filter(hasResult);
    // Ohne laufenden Tagesweg (gestartet auf „Anwenden“) führt der Knopf dorthin zurück; gezählt ist der Schritt schon.
    const step3 = unit && ids.length ? stepNextLabel(t) : null;
    // Solange Claude noch prüft, steht keine Zahl da (sonst „0 von 2 richtig“, das gleich darauf umspringt); „Claude prüft …“ steht beim Satz.
    const waits = here.some((r) => 'id' in r && checks.some((c) => c.id === r.id && c.state !== 'done'));
    const ok = here.filter((r) => ('id' in r ? ((o) => !!o && bridgeVerdict(o) === 'ok')(checks.filter((c) => c.id === r.id).map(outOf)[0]) : r.ok)).length;
    return (
      <>
        <ExerciseTop onClose={onClose} ctx={unit ? 'duty' : 'xtra'} />
        <SessionEnd
          mode="growth"
          right={ok}
          total={here.length}
          hideScore={waits}
          ms={Math.max(1, endedAt - startedAt)}
          title={t('axBEndTitle')}
          {...(ids.length ? { lead: <LateResults ids={ids} /> } : {})}
          next={{
            label: step3 ?? t('axBBack'),
            run: () => {
              local.remove(saveKey);
              seen.current = ids;
              if (step3) finishUnit(results, false);
              else onClose();
            },
          }}
        />
      </>
    );
  }

  const top = <ExerciseTop onClose={onClose} progress={{ n: pos + 1, total: targets.length }} ctx={unit ? 'duty' : 'xtra'} area="words" areaLabel={t('axBBarTitle')} />;
  const s = step.lad.s;
  const then = ladderNext(pat.id, s, { day, steps: step.steps, used: new Set(step.used) });
  if (then === 'look')
    return (
      <>
        {top}
        <LookCard pat={pat} onDone={() => onStep('seen', null)} />
      </>
    );
  // Stufe 2 und 3: höchstens `LADDER_CARDS` Karten oder so viele, wie der Vorrat hergibt, dann reicht es für heute (ruhiger Satz, dann weiter).
  if (then === 'enough')
    return (
      <>
        {top}
        <div className="lx-glass flex flex-col gap-4 rounded-[var(--radius-card)] p-5" data-testid="bx-steps-done" data-stage={s}>
          <strong className="lx-t-task">{pat.name[lang]}</strong>
          <p className="lx-t-body m-0">{t('axStepsDone', { n: s })}</p>
          <Button variant="primary" className="self-start" onClick={() => advance(null)} data-testid="bx-steps-next">
            {pos + 1 >= targets.length ? ((unit ? stepNextLabel(t) : null) ?? t('axDone')) : t('rxNext')}
          </Button>
        </div>
      </>
    );
  if (then === 'card')
    return (
      <>
        {top}
        <StepCard key={`${pos}|${step.steps}`} target={cur} pat={pat} lad={step.lad} n={step.steps} avoid={step.used} day={day} onStep={onStep} onLeave={onStepLeave} />
      </>
    );
  return (
    <>
      {top}
      <Own
        key={`${pos}|own|${step.lad.s}`}
        cur={cur}
        pat={pat}
        lad={step.lad}
        no={{ n: pos + 1, total: targets.length }}
        unit={unit}
        goalBusy={goalBusy}
        round={saveKey}
        onSent={(id) => setStep((x) => ({ ...x, sent: id }))}
        onUnclear={() => onStep('unclear', null)}
        onNext={advance}
      />
    </>
  );
}

type Res = { out: BridgeOut; given: string };
type OwnProps = {
  cur: Target;
  pat: NonNullable<ReturnType<typeof patternById>>;
  lad: LadderState;
  no: { n: number; total: number };
  unit: Unit | null;
  goalBusy: boolean;
  /** Schlüssel der gemerkten Runde (`BridgeMeta.round`). */
  round: string;
  onSent: (id: string) => void;
  onUnclear: () => void;
  onNext: (add: Done | null) => void;
};

/** Stufe 4: der eigene Satz. */
function Own({ cur, pat, lad, no, unit, goalBusy, round, onSent, onUnclear, onNext }: OwnProps) {
  const { t, lang } = useT();
  const help = useAsk(applyBridgeHelp);
  const ai = useAiAvailable();
  /** `open`: Hilfesatz sichtbar (klappt beim ersten Tippen ins Feld ein); `again`: danach noch einmal aufgeklappt (`fb.h = 2`). */
  const [helpOut, setHelpOut] = useState<{ out: BridgeHelpOut; open: boolean; again: boolean } | null>(null);
  const [helpLimited, setHelpLimited] = useState(false);
  const [text, setText] = useState('');
  const [warn, setWarn] = useState<null | 'miss' | 'cut'>(null);
  const [limited, setLimited] = useState(false);
  /** Abgegebene Prüfung (`ai/checks.ts`) und der Satz dazu. */
  const [sent, setSent] = useState<{ id: string; given: string } | null>(null);
  const [saved, setSaved] = useState<BridgeSaved | null>(null);
  /** „Nochmal selbst schreiben“: `null` = zu, sonst der Text im Feld; `redoDone` = der abgeschlossene zweite Versuch. */
  const [redo, setRedo] = useState<string | null>(null);
  const [redoDone, setRedoDone] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [hilfeOpen, setHilfeOpen] = useState(false);
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  // Die Aufgabe steht fest, sobald sie einmal gezeigt wurde: Claudes Situation, sonst (nach kurzer Wartezeit) der geprüfte Rahmen – nie ein Wechsel unter dem Lesen.
  const goalTask = (): BridgeTask | null => (cur.goal ? { ...cur.goal, starter: null, src: 'claude' } : null);
  const [task, setTask] = useState<BridgeTask | null>(() => goalTask() ?? (goalBusy ? null : frameTask(cur, pat, lang)));
  if (!task && cur.goal) setTask(goalTask());
  if (!task && !cur.goal && !goalBusy) setTask(frameTask(cur, pat, lang));
  const waitGoal = !task;
  useEffect(() => {
    if (!waitGoal) return;
    const id = window.setTimeout(() => setTask((x) => x ?? frameTask(cur, pat, lang)), GOAL_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [waitGoal, cur, pat, lang]);

  const item = useBridgeCheck(sent?.id ?? null);
  const partial = readPartial(usePartialText(sent?.id ?? null));
  const busy = item?.state === 'open';
  const outNow = item ? outOf(item) : null;
  const res: Res | null = outNow && sent ? { out: outNow, given: sent.given } : null;
  const sentId = sent?.id ?? null;
  useEffect(() => (sentId ? onSaved(sentId, setSaved) : undefined), [sentId]);
  // Bildschirmtastatur offen: Situation, Beispiel und Hilfe klappen ein, Aussage, Wort, Feld und „Prüfen“ bleiben.
  const typing = useTouchTyping();
  const helpBusy = isBusy(help.phase);
  const helpShown = helpOut?.out ?? null;
  const helpOpen = !!helpShown && !!helpOut?.open;
  const inText = bridgeWordInText(text, { word: cur.word.word, kind: cur.word.kind });
  // Satzanfang zum Übernehmen: nur, wenn er als Ganzes vorne steht (ein „…“ mitten im Satzanfang lässt sich nicht einsetzen).
  const starter = task?.starter ?? null;
  const starterHead = starter && starter.indexOf('…') === starter.length - 1 ? starter.replace(/\s*…$/, '') : null;

  const check = (): void => {
    const given = text.trim();
    if (!given || sent) return;
    blur();
    // Zuerst lokal, ohne KI und ohne Verbrauch: Wort fehlt oder der Satz bricht ab. Ein zweiter Druck prüft trotzdem.
    const w = !bridgeWordInText(given, { word: cur.word.word, kind: cur.word.kind }) ? 'miss' : unfinished(given) ? 'cut' : null;
    if (w && !warn) {
      setWarn(w);
      return;
    }
    if (!takeTutorCall()) {
      setLimited(true);
      return;
    }
    setLimited(false);
    setWarn(null);
    const shown = task ?? frameTask(cur, pat, lang);
    // Kennung des Ergebnisses und Schlüssel des Rückflusses: je Satz eine eigene, auch wenn die Uhr steht oder zurückspringt.
    lastNow = stampAfter(lastNow);
    const meta: BridgeMeta = {
      day: useClock.getState().today,
      now: lastNow,
      target: cur,
      sentence: given,
      ms: elapsedMs(shownAt.current),
      help: helpShown ? { n: helpOut?.again ? 2 : 1, text: helpShown.sentence } : null,
      ctx: `${shown.sit} ${shown.say}`.trim() || pat.name[lang],
      // Übernommener Satzanfang: das Muster stand schon im vorgegebenen Teil – kein Beleg „frei verwendet“ (Prüfbefund 13.11.2026).
      starterUsed: starterUsed(given, starterHead),
      lad,
      round,
    };
    const id = submitCheck(BRIDGE_CHECK, bridgeAskVars(cur, pat, given, lang, tutorCtx(useLive.getState().docs['app/profile']), shown), meta);
    setSent({ id, given });
    onSent(id);
  };

  // „Hilfe – Beispiel mit meinem Wort“: genau ein Aufruf auf Antippen (Stufe quick); ein Fehler zeigt „Erneut versuchen“, nie automatisch wiederholt.
  const runHelp = async (): Promise<void> => {
    if (sent || helpBusy || helpShown) return;
    if (!takeTutorCall()) {
      setHelpLimited(true);
      return;
    }
    setHelpLimited(false);
    const out = await help.run(bridgeHelpVars(cur, pat, lang));
    if (out) setHelpOut({ out, open: true, again: false });
  };

  // Erstes Tippen ins Feld klappt den Hilfesatz ein (Lernwissenschaft 07.12.2026: selbst schreiben, nicht abschreiben).
  const type = (v: string): void => {
    setText(v);
    setWarn(null);
    if (v.trim()) setHelpOut((h) => (h && h.open ? { ...h, open: false } : h));
  };

  const next = (): void => {
    help.stop();
    if (!sent) onNext(null);
    // Ergebnis gesehen: gelesen und weg. Noch offen: läuft weiter und steht am Ende der Runde.
    else if (res) {
      dismissCheck(sent.id);
      onNext({ ok: bridgeVerdict(res.out) === 'ok' });
    } else if (item?.state === 'failed') {
      dismissCheck(sent.id);
      onNext(null);
    } else onNext({ id: sent.id });
  };
  const unclear = (): void => {
    blur();
    help.stop();
    void recordFlag(useClock.getState().today, { t: Date.now(), id: `nu:bridge:${cur.word.key}|${cur.pat}`, topic: cur.topic, q: `${task?.sit ?? ''} ${task?.say ?? ''}`.trim(), given: text.trim(), ans: cur.word.word, r: 'unclear' });
    onUnclear();
  };
  const finishRedo = (): void => {
    if (redo === null || !redo.trim()) return;
    blur();
    setRedoDone(redo.trim());
    setRedo(null);
    setRevealed(true);
  };

  const o = res?.out ?? null;
  const fix = !!res && !!o && hasFix(o, res.given);
  // Kein Fachwort ohne Erklärung, auch nicht in Claudes Sätzen (Klammer beim ersten Vorkommen je Karte).
  const ex = termExplainer(lang);

  const row = (mark: Mark, title: ReactNode, label: string, why: string, testId: string, v: string): ReactNode => (
    <li className="flex items-start gap-3" data-testid={testId} data-mark={mark} data-v={v}>
      <span className={`lx-zk mt-0.5 flex size-6 flex-none items-center justify-center rounded-full ${TONE[mark]}`} aria-hidden="true">
        <Icon name={ICON[mark]} size={14} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="lx-t-body">
          {/* Polierrunde 2 (ux-reviewer): „·“ hängt fest am Namen (geschützte Leerzeichen) – nie mehr „· richtig angewendet“ allein am Zeilenanfang. */}
          {title}
          <span className="lx-t-meta text-muted">{`\u00a0·\u00a0${label}`}</span>
        </span>
        {why && (
          <span className="lx-t-support text-muted" lang={lang} data-testid={`${testId}-why`}>
            {why}
          </span>
        )}
      </span>
    </li>
  );
  const wordTitle = <strong lang="en">{cur.word.word}</strong>;
  const patTitle = <strong>{pat.name[lang]}</strong>;

  // Urteil zuerst: sobald Claude Wort bzw. Muster fertig geschrieben hat, steht das Urteil da; die Begründung folgt. Nur Anzeige, nie gebucht.
  const early = busy ? ([earlyOf(partial.word, WORD_LABEL), earlyOf(partial.pat, PAT_LABEL)] as const) : ([null, null] as const);
  const earlyRows = (early[0] || early[1]) && (
    <ul className="m-0 flex list-none flex-col gap-3 p-0" data-testid="bx-early">
      {early[0] && row(wordMark(early[0].v as BridgeOut['word']['v']), wordTitle, t(WORD_LABEL[early[0].v as BridgeOut['word']['v']]), '', 'bx-early-word', early[0].v)}
      {early[1] && row(patMark(early[1].v as PatVerdict), patTitle, t(PAT_LABEL[early[1].v as PatVerdict]), '', 'bx-early-pat', early[1].v)}
    </ul>
  );

  const head = o && (
    <div className="flex flex-col gap-3" data-testid="bx-result">
      <ul className="m-0 flex list-none flex-col gap-3 p-0" aria-label={t('axBResult')}>
        {row(wordMark(o.word.v), wordTitle, t(WORD_LABEL[o.word.v]), ex(evaded(o) ? `${t('vmUseWhy_evade', { at: o.word.at, w: cur.word.word })} ${o.word.why}`.trim() : o.word.why || t(WORD_FALLBACK[o.word.v])), 'bx-row-word', o.word.v)}
        {row(patMark(o.pat.v), patTitle, t(PAT_LABEL[o.pat.v]), ex(o.pat.why || t(PAT_FALLBACK[o.pat.v])), 'bx-row-pat', o.pat.v)}
      </ul>
      {o.extra && (
        <p className="lx-t-support m-0" data-testid="bx-extra">
          <span className="text-muted">{t('axBExtra')} </span>
          <span lang="en" className="text-wrong-text line-through decoration-wrong">
            {o.extra.from}
          </span>{' '}
          → <strong lang="en" className="text-ok-text">{o.extra.to}</strong>. {ex(o.extra.why)}
        </p>
      )}
      <p className="lx-t-body m-0" data-testid="bx-keep">
        <strong>{t('axBKeep')}</strong> <span lang={lang}>{ex(o.keep || pat.form[lang])}</span>
      </p>
    </div>
  );

  const act = res && o && (
    <div className="flex flex-col gap-3">
      {fix && !revealed && redo === null && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="quiet" onClick={() => setRedo(res.given)} data-testid="bx-redo">
            {t('axBRedo')}
          </Button>
          <Button variant="quiet" onClick={() => setRevealed(true)} data-testid="bx-reveal">
            {t('axBReveal')}
          </Button>
        </div>
      )}
      {fix && !revealed && redo !== null && (
        <div className="flex flex-col gap-2" data-testid="bx-redo-box">
          <p className="lx-t-support m-0 text-muted">{t('axBRedoHint')}</p>
          <SentenceInput mode="free" value={redo} onChange={setRedo} onSubmit={finishRedo} testId="bx-redo-input" />
          <Button variant="secondary" className="self-start" onClick={finishRedo} disabled={!redo.trim()} data-testid="bx-redo-done">
            {t('axBRedoDone')}
          </Button>
        </div>
      )}
      {revealed && redoDone && (
        <p className="lx-t-body m-0" data-testid="bx-redo-text">
          <span className="lx-t-label block text-muted">{t('axBRedoYours')}</span>
          <span lang="en">{redoDone}</span>
        </p>
      )}
      {bridgeNeedsFix(o) && !fix && (
        <p className="lx-t-support m-0 text-muted" data-testid="bx-fixed-unsure">
          {t('axBFixedUnsure')}
        </p>
      )}
      {(revealed || !fix) && o.better && (
        <Fold label={t('axBBetter')} testId="bx-better">
          <p className="lx-t-body m-0" lang="en" data-testid="bx-better-text">
            {o.better}
          </p>
        </Fold>
      )}
    </div>
  );

  const ev = saved?.word?.ev ? saved.word.own : null;
  const tail = saved && (saved.repair || ev !== null || saved.pat || saved.patHelp || saved.copied || !saved.out) && (
    <div className="flex flex-col gap-1" aria-live="polite" data-testid="bx-notes">
      {ev !== null && (
        <p className="lx-t-meta m-0 text-muted" data-testid="bx-ev" data-own={ev}>
          {t(ev >= 2 ? 'axBEvDone' : 'axBEv', { word: cur.word.word, n: ev })}
        </p>
      )}
      {saved.pat && (
        <p className="lx-t-meta m-0 text-muted" data-testid="bx-pat-counted">
          {t('axBPatCounted')}
        </p>
      )}
      {saved.patHelp && (
        <p className="lx-t-meta m-0 text-muted" data-testid="bx-pat-helped">
          {t('axBPatHelped')}
        </p>
      )}
      {saved.copied && (
        <p className="lx-t-meta m-0 text-muted" data-testid="bx-help-copied">
          {t('axBHelpCopied', { word: cur.word.word })}
        </p>
      )}
      {saved.repair && (
        <p className="lx-t-meta m-0 text-muted" data-testid="bx-repair-note">
          {t('axBRepairNote')}
        </p>
      )}
      {!saved.out && (
        <p className="lx-t-meta m-0 text-muted" role="alert" data-testid="bx-savefail">
          {t('axSaveFail')}
        </p>
      )}
    </div>
  );

  const fb: ShellFeedback | null =
    res && o
      ? {
          verdict: bridgeVerdict(o),
          head,
          comparison: fix && revealed ? { given: res.given, ops: alignWords(res.given, o.fixed.trim()), correct: o.fixed.trim() } : null,
          explanation: null,
          act,
          tail,
          depth: 'full',
          auto: false,
        }
      : null;

  // Reihenfolge (Emrah 23.12.2026): Situation, Aussage, dann das Wort, dann „So geht es“ (Alltagsname und ein Beispiel). Alles Weitere hinter „Hilfe“.
  const example = <PatternExample pat={pat} seed={`${cur.word.key}|${pat.id}`} />;
  const prompt = (
    <div className="lx-t-support flex flex-col gap-3 empty:hidden" data-testid="bx-task" data-word={cur.word.word} data-pat={cur.pat} data-slot-no={cur.slot} data-starter={starter ?? ''} data-src={task?.src ?? 'wait'} data-why-word={cur.whyWord} data-why-pat={cur.whyPat} data-lad={lad.s}>
      {!res && (
        <>
          {task ? (
            <div className="flex flex-col gap-1" lang={lang} data-testid="bx-goal">
              {task.sit && !typing && (
                <p className="lx-t-body m-0" data-testid="bx-situation">
                  {task.sit}
                </p>
              )}
              {task.say && (
                <p className="lx-t-body m-0 font-semibold" data-testid="bx-say">
                  {task.say}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2" role="status" data-testid="bx-goal-wait">
              <span className="text-muted">{t('axBGoalBusy')}</span>
              <Skeleton className="h-5 w-11/12" />
            </div>
          )}
          <p className="m-0" data-testid="bx-word" data-in={inText ? 'true' : 'false'}>
            <span className="text-muted">{t('axBUse')}: </span>
            <strong lang="en" className="lx-t-body font-semibold">
              {cur.word.word}
            </strong>
            {cur.word.de && (
              <span lang="de" className="text-muted" data-testid="bx-meaning">
                {' '}
                ({cur.word.de})
              </span>
            )}{' '}
            <span className={`ml-1 inline-flex items-center gap-1 whitespace-nowrap lx-t-meta ${inText ? 'text-ok-text' : 'text-subtle'}`} role="status" data-testid="bx-word-dot">
              <span className={`inline-block size-2 rounded-full ${inText ? 'bg-ok' : 'bg-line-strong'}`} aria-hidden="true" />
              {t(inText ? 'axBInText' : 'axBNotInText')}
            </span>
          </p>
          <div className="flex flex-col gap-0.5" data-testid="bx-pat">
            <p className="m-0">
              <span className="text-muted">{t('axBLike')}: </span>
              <strong className="lx-t-body font-semibold">{pat.name[lang]}</strong>
            </p>
            {!typing && example}
          </div>
        </>
      )}
    </div>
  );

  // Hilfe unter dem Feld: Bauweise, Satzanfang, „Beispiel mit meinem Wort“ (Claude). Daneben „Verstehe ich nicht“. Alles bleibt freiwillig.
  const helpArea = !sent && !typing && (
    <div className="lx-t-support flex flex-col gap-1" data-testid="bx-hilfe-area">
      <Fold label={t('axBHilfe')} testId="bx-hilfe" open={hilfeOpen} onToggle={setHilfeOpen}>
        <div className="flex flex-col gap-3" data-testid="bx-hilfe-panel">
          <p className="m-0 text-muted" lang={lang} data-testid="bx-form">
            {t('axBForm')}: <span className="text-fg">{ex(pat.form[lang])}</span>
          </p>
          <p className="m-0" lang={lang} data-testid="bx-pat-use">
            {ex(pat.use[lang])}
          </p>
          {task?.src === 'frame' && task.sit && <p className="m-0 text-muted">{t('axBGoalIdea')}</p>}
          {starter && (
            <div className="flex flex-col gap-1" data-testid="bx-starter">
              <span className="text-muted">{t(starterHead ? 'axBStarterTap' : 'axBStarter')}</span>
              {starterHead ? (
                <Button variant="quiet" className="self-start text-left" onClick={() => setText((cur0) => (cur0.trim() ? cur0 : `${starterHead} `))} disabled={!!text.trim()} data-testid="bx-starter-use">
                  <span lang="en">{starter}</span>
                </Button>
              ) : (
                <span lang="en">{starter}</span>
              )}
            </div>
          )}
          {ai && (
            <div className="flex flex-col gap-2" data-testid="bx-help" data-state={helpShown ? 'shown' : helpBusy ? 'busy' : 'idle'}>
              {!helpShown && !helpBusy && !help.error && (
                <Button variant="quiet" className="self-start" icon="lightbulb" onClick={() => void runHelp()} data-testid="bx-help-ask">
                  {t('axBHelp')}
                </Button>
              )}
              {helpBusy && <AiRunPanel phase={help.phase} error={null} onStop={help.stop} skeleton={false} label={t('axBHelpBusy')} />}
              {!helpBusy && !helpShown && help.error && <AiRunPanel phase="error" error={help.error} onRetry={() => void runHelp()} skeleton={false} />}
              {!helpShown && helpLimited && (
                <p className="m-0 text-muted" role="status" data-testid="bx-help-limit">
                  {t('axLimit')}
                </p>
              )}
              {helpShown && !helpOpen && (
                <Button variant="quiet" className="self-start" icon="lightbulb" onClick={() => setHelpOut((h) => (h ? { ...h, open: true, again: true } : h))} data-testid="bx-help-reopen">
                  {t('axBHelpAgain')}
                </Button>
              )}
              {helpOpen && helpShown && (
                <div className="flex flex-col gap-1 rounded-[var(--radius-control)] border border-line p-3" data-testid="bx-help-out">
                  <span className="text-muted">{t('axBHelpTitle', { word: cur.word.word })}</span>
                  <Marked text={helpShown.sentence} marks={helpMarks(helpShown)} testId="bx-help-en" />
                  {helpShown.de && (
                    <span lang="de" className="lx-t-meta text-muted" data-testid="bx-help-de">
                      {helpShown.de}
                    </span>
                  )}
                  {helpShown.why && (
                    <span lang={lang} data-testid="bx-help-why">
                      {ex(helpShown.why)}
                    </span>
                  )}
                  <strong className="font-semibold" data-testid="bx-help-own">
                    {t('axBHelpOwn')}
                  </strong>
                  <AiMark variant="explain" tpl={`${applyBridgeHelp.id}@${applyBridgeHelp.version}`} />
                </div>
              )}
            </div>
          )}
        </div>
      </Fold>
    </div>
  );

  // „Warum diese Aufgabe?“ (ⓘ neben der Aufgabe): warum dieses Wort und dieses Muster – früher zwei eigene Zeilen über dem Feld.
  // Der Grund ersetzt im ⓘ den allgemeinen Zweck (ExerciseShell, N3): deshalb steht der Zweck vorn mit drin (Kap. 2 Nr. 4 „Wozu?“).
  const reason = (): { text: string; code: string } => ({
    text: `${t('axBPurpose')} ${cur.word.word}: ${t(WORD_WHY[cur.whyWord], { n: Math.min(2, cur.word.own + 1) })} · ${pat.name[lang]}: ${t(PAT_WHY[cur.whyPat])}`,
    code: `${cur.whyWord}|${cur.whyPat}`,
  });

  const last = no.n >= no.total;
  // Politur P1: der letzte Knopf eines Tagesschritts nennt das Ziel („Weiter: Grammatik“ / „Fertig für heute“), wie jeder Abschluss.
  const goOn = last ? ((unit ? stepNextLabel(t) : null) ?? t('axDone')) : t('rxNext');
  const failed = item?.state === 'failed';
  // Aus „Prüfen“ wird derselbe Knopf „Weiter, ohne zu warten“ bzw. „Trotzdem prüfen“: ein Doppeltipp darf ihn nicht treffen (400 ms).
  const calm = useSettled(sent ? (res ? null : sent.id) : warn ? `warn:${warn}` : null);
  return (
    <div data-testid="bx-item" data-pos={no.n - 1}>
      <ExerciseShell
        meta={{ ex: 'bridge', id: `${cur.word.key}|${cur.pat}`, kind: 'produce' }}
        status={{ area: 'words', state: null, kindLabel: t('axBKind'), badge: t('axBSentenceOf', { n: no.n, total: no.total }), badgeTone: 'neutral' }}
        task={{ text: t('axBTask'), purpose: t('axBPurpose'), reason }}
        prompt={prompt}
        answer={
          <div className="flex flex-col gap-3">
            <SentenceInput mode="free" value={text} onChange={type} onSubmit={() => (calm ? (sent ? next() : check()) : undefined)} disabled={!!sent} placeholder={t('axBInput')} testId="bx-input" />
            {busy && (
              <div className="flex flex-col gap-3" data-testid="bx-wait">
                <AiRunPanel phase="thinking" error={null} skeleton={false} label={t('axBChecking')} note={t('axBWaitNote')} />
                {earlyRows}
              </div>
            )}
            {failed && sent && <AiRunPanel phase="error" error={item.error ?? 'aiFailed'} onRetry={() => retryCheck(sent.id)} skeleton={false} />}
            {helpArea}
          </div>
        }
        foot={!sent && !typing && !text.trim() ? <FootRow label={t('axBUnclear')} onClick={unclear} testId="bx-unclear" /> : null}
        hint={!sent && limited ? { text: t('axLimit'), tone: 'near' } : !sent && warn ? { text: warn === 'cut' ? t('axBUnfinished') : t('axBWordMissing', { word: cur.word.word }), tone: 'near' } : null}
        state={!sent && (warn || limited) ? 'retry' : undefined}
        secondary={sent ? [] : [{ id: 'skip', label: t('rxSkip'), onClick: next, testId: 'bx-skip' }]}
        primary={
          res
            ? { label: goOn, onClick: next, testId: 'bx-next' }
            : sent
              ? { label: failed ? goOn : t('axBWaitNext'), onClick: () => (calm ? next() : undefined), testId: 'bx-next-wait', arrow: true }
              : { label: warn ? t('axBCheckAnyway') : t('rxCheck'), onClick: () => (calm ? check() : undefined), testId: 'bx-check', disabled: !text.trim() }
        }
        feedback={fb}
      />
      {typing && <KeyboardRoom />}
    </div>
  );
}

/** Zeitmarke der letzten Abgabe (je Ansicht, nie gleich). */
let lastNow = 0;

/** Fertiges Urteil aus der noch laufenden Antwort: nur bekannte Werte. */
function earlyOf(x: unknown, labels: Readonly<Record<string, MessageKey>>): { v: string } | null {
  const v = x && typeof x === 'object' ? (x as { v?: unknown }).v : null;
  return typeof v === 'string' && v in labels ? { v } : null;
}
