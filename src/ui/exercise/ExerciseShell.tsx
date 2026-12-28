import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { closeContext, contextPortalTarget, openContext, useContextPresentation } from '../../app/shell/contextColumn';
import { useAiAvailable } from '../../ai/scope';
import { useLive } from '../../data/live';
import { useCompanionSee, type Seeing } from '../../features/companion/seeing';
import { openCompanion } from '../../features/companion/store';
import { useSharedTarget } from '../../engine/shared';
import type { ExplainDepth, ExplainLine, ExplanationModel, ResultVerdict } from '../../domain/explain/types';
import type { WordOp } from '../../domain/learn/types';
import type { UnitState } from '../../domain/metrics';
import { useT } from '../../i18n';
import { useInputProfile, useMediaQuery, useSplitLayout } from '../../platform/input';
import { ActionBar, PrimaryAction } from '../ActionBar';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { Skeleton } from '../Skeleton';
import { Comparison } from './Comparison';
import { ExerciseMenu } from './ExerciseMenu';
import { ExerciseStatus } from './ExerciseStatus';
import { Examples } from './Examples';
import { MoreItems, ResultBlocks } from './ResultBlocks';
import { planResult, type ResultPlan } from './resultPlan';
import { HintLine } from './HintLine';
import { shouldAutoAdvance } from './autoAdvance';
import { choiceKeyRange } from '../../engine/choiceKeys';
import { useAutoAdvance } from './useAutoAdvance';
import { useSettled } from './useSettled';
import { Verdict } from './Verdict';
import { inTextField, setBandMoreOpen, useBand } from './bandStore';

// Das eine Übungsgerüst (Lernplattform 2.0 §4.2). Es erzwingt Reihenfolge und Darstellung (`data-slot`):
// status · task · aid · prompt · answer · secondary · hint · verdict · comparison · explanation · examples · menu.
// Keine Übung baut Karte, Kopf, Urteil oder Erklärung selbst. Eine Glasebene je Übung; das Ergebnis ist ein
// Abschnitt DERSELBEN Karte (Linie oben), nie eine zweite Karte. Haptik, Ton und `role="status"` kommen
// nur aus `Verdict`.
//
// UX-Neuanfang B (02.11.2026, Vorschau `5Zwv5noCiNwzrzzfQsfzXy`, Emrah „Passt, so einbauen“): Die Rückmeldung steht IMMER ganz im Fluss
// unter der Aufgabe – Urteil, Lösung, Warum, Merke und „Erklär mir meine Antwort“ offen, ohne „Mehr“-Knopf zum Lesen; nur Zusätzliches
// (Typischer Fehler, Beispiele, „Zum Wort“) klappt unter „Mehr“ auf. Am Handy trägt die feste Leiste unten nur „Weiter“ (früher: Band).
// Am Laptop (Split) ist die Übung Vollbild (ohne Seitenleiste, `Shell.tsx`); rechts steht die Spalte „Erklärung“ (nach dem Prüfen: Warum,
// Merke, Mehr) bzw. „Wozu?“/„Regel“ (davor) und darunter immer „Frag Claude“ mit Schnellfragen und eigener Frage. Dockt der Begleiter an,
// wird er selbst die rechte Spalte, und die Erklärung rückt in die Mitte (nie zwei Spalten, nie eine gequetschte Bühne).
// Tasten: T = Tipp, W = „Weiß ich nicht“ (nie in einem Textfeld); Esc und „?“ regelt die Übungsebene (`Band.tsx`).

export type ExerciseArea = 'words' | 'grammar';
export type ShellStatus = {
  area: ExerciseArea;
  /** `null` = keine Punkte (nie ein falsches „Neu“). */
  state: UnitState | null;
  kindLabel: string;
  /** Wörter: der Beleg hinter dem Zustandswort („frei abgerufen an 1 von 3 Tagen · zuletzt falsch am 12. Okt.“), aus `features/vocab/statusText.ts`. */
  detail?: string | null;
  topic?: string | null;
  pattern?: string | null;
  badge?: string | null;
  /** Farbe des Zusatzes: `near` (Bernstein, Standard: „deine Fehler“, „noch einmal“) oder `hint` (Cyan, neutral, z. B. „Themen-Test“). */
  badgeTone?: 'near' | 'hint' | 'neutral';
  /** Kennung der Plakette (Standard `again-badge`). */
  badgeTestId?: string;
  /** Ohne Hilfe (Themen-Test, Vortest, Messung): kein ⓘ mit Zweck und Muster – die Aufgabe selbst nennt den Hinweis. */
  noInfo?: boolean;
};
export type ShellAction = {
  /** Pfeil auch ohne Ergebnis (z. B. „Weiter“ mitten in der Aufgabe). */ arrow?: boolean;
  label: string;
  onClick: () => void;
  testId: string;
  disabled?: boolean;
  /** Gesperrt, aber antippbar (Wörter: „Weiter“ erst nach dem Nachtippen): der Tipp führt zum fehlenden Schritt statt ins Leere. */
  onLocked?: () => void;
  busy?: boolean;
  busyLabel?: string;
};
export type ShellSecondary = {
  id: 'hint' | 'dontKnow' | 'unclear' | 'noError' | 'skip' | 'replay' | 'reset' | 'noSound' | 'phone';
  label: string;
  onClick: () => void;
  testId: string;
  disabled?: boolean;
  /** Standard `quiet` (leise Knopfform, U3); umrandeter Glasknopf für die Einführungskarte „Kenne ich“. */ variant?: 'quiet' | 'ghost' | 'secondary';
};
export type ShellMenuId = 'override' | 'copyOnce' | 'showMe' | 'translate' | 'moreInfo' | 'askClaude' | 'wholeTopic' | 'report';
export type ShellFeedback = {
  verdict: ResultVerdict;
  /** Eigene Überschrift statt des Urteilsworts (Fehler finden: „Richtig erkannt“ / „Nicht ganz“, Rückmeldung 7). Ton und Zeichen bleiben beim Urteil. */
  title?: string | null;
  sub?: string | null;
  /** Zusätzlich unter „Mehr“ (z. B. 'pattern') bzw. immer offen (z. B. 'contrast'); `unfold` gewinnt. */
  fold?: ReadonlyArray<ExplainLine['k']>;
  unfold?: ReadonlyArray<ExplainLine['k']>;
  /** Der erste Beispielsatz steht nicht offen im Merke-Block, sondern mit den übrigen unter „Mehr“ (Umformung am Touch-Gerät, UX-Nachprüfung W1a). */
  exampleInMore?: boolean;
  /** `bandOnly`: nur im Band (Handy) – am Laptop zeigen Lücke und Optionen die Lösung schon. */
  comparison?: { given: string; ops: WordOp[]; compact?: boolean; label?: string; correct?: string; hideCorrect?: boolean; bandOnly?: boolean } | null;
  /** Auswahl (Punkt 1b, LS6): Lösungszeile „Du: B · Richtig: C …“ im Band. `you` = Buchstabe der Wahl (`null` = nichts gewählt). */
  choice?: { you: string | null; right: string; text?: string } | null;
  /** Mit Hilfe geschafft (Hinweisrunde, Anfangsbuchstaben): die Combo wächst nicht (Punkt 9). */
  helped?: boolean;
  explanation?: ExplanationModel | null;
  depth: ExplainDepth;
  menu?: Partial<Record<ShellMenuId, () => void>>;
  /** KI-Tutor: sichtbarer Knopf „Erklär mir meine Antwort“ unter der Erklär-Karte (nur auf Tipp). */
  tutor?: ReactNode;
  /** Teilpunkte (c1x, `PartBar`): steht im Platz `verdict` unter dem Urteil. */
  parts?: ReactNode;
  /** Zusatz unter der Erklär-Karte (c1x: „Warum nicht …?“ je Option): steht im Platz `explanation`. */
  after?: ReactNode;
  /** „Richtig: …“ als erste Inhaltszeile der Karte (c1x: kwt-Lösung, err-Korrektur), UX-Prüfung W2. */
  right?: ReactNode;
  /** Warum zur Form direkt unter „Deine Antwort / Richtig“ (Wörter: „overcame = Vergangenheit von overcome“), UX-Prüfung W8. */
  why?: ReactNode;
  /**
   * Steht `side` (Wortkarte) sichtbar daneben und sagt das Warum nur dasselbe (Bedeutung), ersetzt dies das Warum (z. B. der Satz auf Deutsch; `null` =
   * nichts). Ohne Seitenspalte bleibt `why` stehen (Design-Befund 3, 23.12.2026: nie dreimal dieselbe Erklärung).
   */
  whySide?: ReactNode;
  /** Kopf der Rückmeldung (Wörter: Wort, Vorlesen, Lautschrift, „Zum Wort“): steht direkt unter dem Urteil, vor der Erklärung (Design-Lead). */
  head?: ReactNode;
  /** Fuß der Rückmeldung (Wörter: „Zum Wort“), ganz unten in der Ergebnis-Karte. */
  foot?: ReactNode;
  /**
   * Handlung der Rückmeldung (Tutor-Engine: „Claude fragen“, „Als richtig werten“, Zielform, „Sicher?“): steht ÜBER „Mehr“, direkt unter dem
   * sichtbaren Inhalt – nie ganz unten, wo sie am Handy unter dem Weiter-Balken verschwindet (UX-Prüfung 19.10.2026).
   */
  act?: ReactNode;
  /**
   * Im Ergebnis ist noch etwas zu tun (Wörter: Nachtippen). Auf dem sehr kurzen Bildschirm (Duo außen, unter 600 px Höhe) stehen Nachtippen und
   * „Weiter“ dann direkt unter der Lösung und das Warum danach – sonst lag „Weiter“ unter dem Bildrand (Design-Prüfung 23.12.2026).
   */
  mustDo?: boolean;
  /** Zeilen nach dem Warum (Wörter: Wortpartner, „Kommt wieder“): im Band unter dem Warum, am Laptop unter der Erklärung; nie abgeschnitten. */
  tail?: ReactNode;
  /** G8 (UX M3): leise Zeile nach der Handlung und Claude, vor „Mehr“ (Grammatik: „Aufgabe war unfair?“). */
  late?: ReactNode;
  nextIn?: string | null;
  /** Kern: eigene Überschrift des Warum-Blocks (Grammatik bei Fehler: „1 · Was war falsch“, Vorschau 9pdpfT8E). */
  whyTitle?: string | null;
  /** Warum die Stufe noch nicht steigt (Wörter: so viele freie Antworten an anderen Tagen fehlen noch), eigene ruhige Zeile unter „Wieder in …“. */
  stageNote?: string | null;
  /**
   * Die Übung meldet: keine Hilfe genutzt. Zusammen mit Urteil `ok`, Tiefe `min` und `app/profile.autoNext`
   * ≠ false (`shouldAutoAdvance`) läuft dann der 4-s-Zeitgeber; ein Menü oder Aufklappbereich hält ihn an.
   */
  auto?: boolean;
  /** „Mehr“ aufklappen (Menü „Mehr Infos“ der Wörter: der Inhalt von „Zum Wort“ steht dort). */
  moreOpen?: boolean;
};
export type ShellState = 'loading' | 'answering' | 'busy' | 'retry' | 'result' | 'aiError';
export type ExerciseShellProps = {
  meta: { ex: string; id: string; stage?: number; kind?: string };
  status: ShellStatus;
  /** `open`: das Wozu steht immer als ruhige Zeile über der Aufgabe (Aktivierung), nicht hinter dem ⓘ (Kap. 2.4: an fester Stelle). */
  task: {
    text: string;
    purpose: string;
    open?: boolean;
    /**
     * „Warum diese Aufgabe?“ (Tutor-Engine): der Grund steht im ⓘ unter dem Zweck – EIN Warum-Zugang an fester Stelle, ohne Sprung nach dem
     * Prüfen (UX-Prüfung 19.10.2026). Wird erst beim Öffnen gerechnet, nie beim Zeichnen.
     */
    reason?: (() => { text: string; code: string } | null) | null;
  };
  aid?: ReactNode | null;
  prompt: ReactNode;
  answer: ReactNode;
  hint?: { text: string; tone: 'hint' | 'near' } | null;
  secondary?: ShellSecondary[];
  primary: ShellAction;
  barOverride?: ReactNode;
  feedback?: ShellFeedback | null;
  side?: ReactNode | null;
  /** Letzte Zeile der Karte vor und nach dem Prüfen (`FootRow`, z. B. „Verstehe ich nicht“). */
  foot?: ReactNode;
  /**
   * Großpaket T (Emrah 07.11.2026, Wahl „A“: Rückmeldung kurz + Aufklappen): Ohne Seitenspalte (Handy, Tablet) steht `side` (Wörter: die
   * Wortkarte) nicht offen, sondern unter „Mehr zum Wort“. Grammatik lässt die Regel offen (sie IST dort das Warum).
   */
  sideFold?: boolean;
  /** Was Claude gerade sieht (Begleiter, „Claude erklärt“) – für Übungen, die es nicht selbst anmelden (Wörter-App). Vor dem Prüfen ohne Lösung. */
  see?: Seeing | null;
  /** Text der ruhigen Seitenkarte am Laptop vor dem Prüfen (Standard: „Die Regel kommt nach dem Prüfen“ – passt nur, wo es eine Regel gibt; UX-Prüfung S9). */
  sideNote?: string;
  layout?: 'auto' | 'stack' | 'split';
  /** Hülle nur um Vorlage und Antwort (Anki: die wischbare Karte, UX-Prüfung W6 – Kopf und Aufgabe bleiben beim Wischen stehen). */
  wrapCard?: (card: ReactNode) => ReactNode;
  /** Tastaturhinweis am Laptop je Übungsart (UX-Prüfung W5/W9): eigener Text, `null` = keiner; sonst nach Art (Auswahl oder Tippen). */
  keysHint?: string | null;
  /** Zahl der Optionen einer Auswahl: der Standardhinweis nennt dann genau so viele Tasten („A–B oder 1–2“) statt immer „A–D oder 1–4“. */
  choiceCount?: number;
  /** Skelett in Kartengröße statt Inhalt (nie ein Leerbild). */
  loading?: boolean;
  /** Optional: `retry` (Hinweis mit Leitfrage, Eingabe bleibt) und `aiError`; sonst aus `feedback`/`primary.busy` abgeleitet. */
  state?: ShellState;
};

export function deriveShellState(p: Pick<ExerciseShellProps, 'loading' | 'state' | 'feedback' | 'primary'>): ShellState {
  if (p.loading) return 'loading';
  if (p.state === 'aiError' || p.state === 'retry') return p.state;
  if (p.feedback) return 'result';
  if (p.primary.busy) return 'busy';
  return p.state ?? 'answering';
}

/**
 * Die zuletzt gezeichnete Karte (Politur P1): Wechselt die Karte – am selben Gerüst oder mit einem neu eingehängten –, beginnt die neue
 * oben. Vorher blieb der Bildlauf der Rückmeldung stehen, und die nächste Karte startete mitten im Inhalt (Aufgabe hinter der Leiste).
 */
let LAST_CARD: string | null = null;

/** Die neue Karte an den Anfang rollen, wenn ihr Anfang über dem sichtbaren Bereich (bzw. hinter der Übungsleiste) liegt. */
export function scrollCardToTop(card: HTMLElement | null): void {
  if (typeof window === 'undefined' || !card) return;
  const barBottom = document.querySelector<HTMLElement>('[data-testid="exercise-bar"]')?.getBoundingClientRect().bottom ?? 0;
  const top = card.getBoundingClientRect().top;
  if (top >= barBottom) return;
  // Steht die Karte am Seitenanfang (Übungsebene), ganz nach oben; eine Karte weiter unten auf einer Seite rückt direkt unter die Leiste.
  const y = window.scrollY + top - barBottom - 16;
  window.scrollTo({ top: y < 200 ? 0 : y, behavior: 'auto' });
}

/** Übungsarten, deren Zweck in dieser Sitzung schon offen stand (Großpaket T, B6). */
const PURPOSE_SEEN = new Set<string>();
const noop = (): void => undefined;

export function ExerciseShell(props: ExerciseShellProps) {
  const { meta, status, task, aid = null, prompt, answer, hint = null, secondary = [], primary, barOverride, feedback = null, side = null, layout = 'auto', keysHint, choiceCount, wrapCard, sideFold = false, foot = null } = props;
  const { t } = useT();
  const ai = useAiAvailable();
  useCompanionSee(props.see ?? null);
  const state = deriveShellState(props);
  const keyRange = typeof choiceCount === 'number' ? choiceKeyRange(choiceCount) : null;
  const profileSplit = useSplitLayout();
  // Emrah 05.11.2026: Tastenzeichen T/W/⏎ nur mit Tastatur; am Touch-Gerät (auch Tablet mit feinem Zeiger) nie.
  const keys = useInputProfile() === 'keys';
  const split = layout === 'split' || (layout === 'auto' && profileSplit);
  const band = !split;
  const tablet = useMediaQuery('(min-width: 768px)');
  const fine = useMediaQuery('(pointer: fine)');
  // Politur P1 (13.11.2026): kurzer Touch-Bildschirm (Außendisplay 375 × 700). Dort steht die Knopfleiste im Inhalt (`ActionBar`), und nach
  // dem Prüfen lag „Weiter“ außerhalb des Bilds. `tight`: „Weiter“ steht direkt unter Lösung, Warum und Pflicht-Nachtippen – vor allem
  // Zusätzlichen (Regel, „Das wusste ich“, „Mehr“); bei einer Auswahl schiebt das Urteil den Inhalt nicht (siehe `compactChoice`).
  const coarse = useMediaQuery('(pointer: coarse)');
  const short = useMediaQuery('(max-height: 759.98px)');
  const tight = short && !split && (coarse || !keys);
  const tiny = useMediaQuery('(max-height: 599.98px)') && tight;
  // O3b: ist Platz (ab 760 px Höhe) und die Antwort richtig, steht „Mehr zum Wort“ offen da statt einer halbleeren Karte.
  const roomy = !short && sideFold && feedback?.verdict === 'ok';
  const presentation = useContextPresentation();
  // Kern (Vorschau 9pdpf…, 03.11.2026): keine eigene Seitenspalte mehr. Die Rückmeldung ist EINE Karte – oben der Urteilsstreifen,
  // darunter links Satz, Vergleich und Warum, rechts (Monitor) bzw. darunter (Handy) die Wortkarte/Regel (`side`); „Frag Claude“ steht oben.
  const [info, setInfo] = useState(false);
  const [reason, setReason] = useState<{ text: string; code: string } | null>(null);
  const infoId = useId();
  // Ab 1024 px mit Kontextspalte des Rahmens steht „Wozu?“ in der Spalte statt über der Aufgabe (Hauptsitzung 28.10.2026, Vorschau L2/L3);
  // ohne Spalte (Handy, Tablet, Rahmen ohne `#lx-context`) klappt es wie bisher über der Aufgabe auf.
  const [infoCtx, setInfoCtx] = useState(false);
  const purposeBody = (r: { text: string; code: string } | null, testId = 'purpose'): ReactNode => (
    <p className="lx-t-support m-0 text-muted" data-testid={testId}>
      {[status.topic, status.pattern].filter(Boolean).length > 0 && <span className="block text-fg">{[status.topic, status.pattern].filter(Boolean).join(' · ')}</span>}
      {status.state && status.detail && (
        <span className="block" data-testid="status-detail">
          {status.detail}
        </span>
      )}
      {!r && task.purpose}
      {r && (
        <span className="block" data-testid="why-line" data-code={r.code}>
          {r.text}
        </span>
      )}
    </p>
  );
  /** „Wozu?“ öffnen (`toggle`: ⓘ schließt es auch wieder; der Menüpunkt öffnet nur). */
  const showWhy = (toggle: boolean): void => {
    // Laptop (Split): das Wozu klappt oben in der Seitenspalte auf – nie eine zweite Spalte (Punkt 2).
    if (!split && presentation === 'column' && contextPortalTarget()) {
      if (toggle && closeContext('explain')) return;
      const r = task.reason ? task.reason() : null;
      openContext({ kind: 'explain', title: t('exInfo'), node: purposeBody(r), onClose: () => setInfoCtx(false) });
      setInfoCtx(true);
      return;
    }
    if (toggle && info) {
      setInfo(false);
      return;
    }
    if (task.reason) setReason(task.reason());
    setInfo(true);
    if (!toggle) window.requestAnimationFrame(() => taskRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' }));
  };
  const showWhyRef = useRef(showWhy);
  useEffect(() => {
    showWhyRef.current = showWhy;
  });
  useEffect(() => () => void closeContext('explain'), [meta.id]);
  const [menuOpen, setMenuOpen] = useState(false);
  // Kap. 4.4: Die Heldenkarte von Heute gleitet in die erste Übung (nur direkt nach dem Start; Grammatik und Drills nehmen sie vorher selbst).
  const { ref: sharedRef, shared } = useSharedTarget<HTMLElement>('lx-hero');
  const autoPref = useLive((s) => s.docs['app/profile']?.autoNext);
  const topMenuOpen = useBand((s) => s.menuOpen);
  const moreOpen = useBand((s) => s.moreOpen);
  const keysOpen = useBand((s) => s.keysOpen);
  const hosts = useBand((s) => s.hosts);
  // „Claude erklärt“ (UX-Neuanfang 02.11.2026): in jeder Übung vor und nach dem Prüfen sichtbar. Vor dem Prüfen sieht Claude die Aufgabe ohne
  // Lösung (Begleiter-Kontext `question`), danach mit Lösung und eigener Antwort. Ohne KI unsichtbar; in Tests ohne Hilfe (Themen-Test, Vortest,
  // Einstufung) erst nach dem Prüfen, damit die Messung gilt. Am Handy (Band mit Übungsleiste) steht er oben rechts in der Leiste, sonst in der Aufgabenzeile.
  const claudeQuestion = ai && (!status.noInfo || !!feedback) ? t(feedback ? 'vuClaudeAskAfter' : 'vuClaudeAskBefore', { task: task.text }) : null;
  const claudeAsk = useMemo(() => (claudeQuestion ? () => openCompanion({ tab: 'chat', send: claudeQuestion }) : null), [claudeQuestion]);
  // Kern (Vorschau 9pdpf…): „Frag Claude“ steht auf jeder Breite oben rechts in der Übungsleiste, sobald es eine gibt.
  const claudeInBar = hosts > 0;
  useEffect(() => {
    useBand.setState({ explain: claudeAsk });
    return () => {
      if (useBand.getState().explain === claudeAsk) useBand.setState({ explain: null });
    };
  }, [claudeAsk]);
  // Strg+E (Vorschau-Tastenzeile): „Claude erklärt“ – auch im Textfeld, weil es eine Steuerungstaste ist.
  useEffect(() => {
    if (!claudeAsk) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.repeat || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'e') return;
      e.preventDefault();
      claudeAsk();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [claudeAsk]);

  // Schlüssel = der Zwecktext selbst (learning-scientist 07.11.2026: dieselbe Form kann verschiedene Zwecke haben). Im Zeichnen nur lesen,
  // gemerkt wird nach dem Zeichnen; je Karte (meta.id) einmal entschieden.
  const purposeKey = `${meta.ex}|${task.purpose}`;
  const [firstOfKind] = useState(() => !PURPOSE_SEEN.has(purposeKey));
  const [firstFor, setFirstFor] = useState({ id: meta.id, first: firstOfKind });
  if (firstFor.id !== meta.id) setFirstFor({ id: meta.id, first: !PURPOSE_SEEN.has(purposeKey) });
  useEffect(() => {
    PURPOSE_SEEN.add(purposeKey);
  }, [purposeKey, meta.id]);
  // Politur P1: jede neue Karte startet oben (nicht beim ersten Einhängen – das regelt die Ebene – und nicht beim Wiedereinblenden).
  const seenCard = useRef<string | null>(null);
  useLayoutEffect(() => {
    const prev = seenCard.current ?? LAST_CARD;
    seenCard.current = meta.id;
    LAST_CARD = meta.id;
    if (prev === null || prev === meta.id) return;
    const sel = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(meta.id) : meta.id.replace(/["\\]/g, '\\$&');
    scrollCardToTop(document.querySelector<HTMLElement>(`[data-testid="exercise"][data-card="${sel}"]`));
  }, [meta.id]);
  const resultKey = feedback ? `${meta.id}:${feedback.verdict}:${feedback.title ?? ''}:${feedback.sub ?? ''}` : `${meta.id}:answering`;
  const auto = feedback
    ? shouldAutoAdvance({
        verdict: feedback.verdict,
        hintLevel: feedback.auto ? 0 : 1,
        depth: feedback.depth,
        autoNextPref: autoPref as boolean | null | undefined,
        menuOpen: menuOpen || topMenuOpen,
        foldOpen: moreOpen || keysOpen,
      })
    : false;
  // Ein zweites Enter oder ein Doppeltipp darf das Ergebnis nie überspringen (`useSettled`, 400 ms).
  const settled = useSettled(feedback ? meta.id : null);
  const { running, fire } = useAutoAdvance({ active: auto, onNext: primary.onClick, nextTestId: primary.testId, resetKey: resultKey });

  // Übungsebene: ein Gerüst steht (Esc-Schutz und „?“ in `ExerciseKeys`).
  useEffect(() => {
    useBand.setState((s) => ({ shells: s.shells + 1 }));
    return () => useBand.setState((s) => ({ shells: Math.max(0, s.shells - 1), moreOpen: false, items: {}, why: null }));
  }, []);
  // Menü „…“ oben in der Leiste: Punkte der Aufgabe und „Warum diese Aufgabe?“ (öffnet die Zweckzeile unter dem Status).
  const menuItems = feedback?.menu;
  useEffect(() => {
    useBand.setState({ items: menuItems ?? {} });
  }, [menuItems]);
  const taskRefLive = useRef(task);
  useEffect(() => {
    taskRefLive.current = task;
  });
  const hasWhy = !status.noInfo;
  useEffect(() => {
    if (!hasWhy) return;
    useBand.setState({
      why: () => showWhyRef.current(false),
    });
    return () => useBand.setState({ why: null });
  }, [hasWhy]);
  // Neues Ergebnis: das Mehr-Blatt ist zu; „Mehr Infos“ aus dem Menü öffnet es (bzw. „Mehr“ in der Seitenspalte).
  useEffect(() => {
    setBandMoreOpen(false);
  }, [resultKey]);
  const moreSignal = !!feedback?.moreOpen;
  useEffect(() => {
    if (moreSignal) setBandMoreOpen(true);
  }, [moreSignal]);
  // „Weniger“, Esc oder ✕ klappen „Mehr“ zu – das Urteil steht danach wieder im Bild (Punkt 2).
  const wasMore = useRef(false);
  useEffect(() => {
    if (wasMore.current && !moreOpen) {
      const v = document.querySelector<HTMLElement>('[data-testid="result"] [data-slot="verdict"]');
      v?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
      // C: nie hinter der festen Übungsleiste – liegt das Urteil darunter, rollt die Seite um den Rest (Leistenunterkante + 16 px).
      const barBottom = document.querySelector<HTMLElement>('[data-testid="exercise-bar"]')?.getBoundingClientRect().bottom ?? 0;
      const top = v?.getBoundingClientRect().top;
      if (top !== undefined && top < barBottom + 8) window.scrollBy({ top: top - barBottom - 16, behavior: 'auto' });
    }
    wasMore.current = moreOpen;
  }, [moreOpen]);

  // T = Tipp, W = „Weiß ich nicht“ (Vorschau desk.js). Nie in einem Textfeld, nie unter einem Dialog, nur vor dem Prüfen.
  const secRef = useRef(secondary);
  useEffect(() => {
    secRef.current = secondary;
  });
  const answering = !feedback && state !== 'loading';
  useEffect(() => {
    if (!answering) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k !== 't' && k !== 'w') return;
      if (inTextField(e.target) || document.querySelector('[role="dialog"]')) return;
      const s = secRef.current.find((x) => x.id === (k === 't' ? 'hint' : 'dontKnow'));
      if (!s || s.disabled) return;
      e.preventDefault();
      s.onClick();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answering]);

  // Das Ergebnis messen: nur die Verweise für das Einrollen (UX-Neuanfang B: kein Band mehr).
  const resultRef = useRef<HTMLDivElement>(null);
  const taskRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const hasResult = feedback !== null;
  // Neues Ergebnis: das Urteil rückt ins Bild – über die feste Leiste unten (Handy) bzw. den Bildrand, nie hinter die Übungsleiste oben;
  // höchstens so weit, dass die Statuszeile oben stehen bleibt (Aufgabe und eigene Antwort bleiben sichtbar, UX-Prüfung W8).
  // Kern: Status und Aufgabe treten im Ergebnis zurück – die Karte beginnt mit dem Urteilsstreifen direkt unter der Übungsleiste.
  useEffect(() => {
    if (!hasResult) return;
    const id = window.requestAnimationFrame(() => {
      const el = resultRef.current;
      if (!el) return;
      const topBar = document.querySelector<HTMLElement>('[data-testid="exercise-bar"]')?.getBoundingClientRect().bottom ?? 0;
      const by = el.getBoundingClientRect().top - topBar - 12;
      if (Math.abs(by) > 4) window.scrollBy({ top: by, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [hasResult, resultKey]);

  // Politur P1 „Auswahl-Urteil schiebt keinen Inhalt“: Beim Tipp (vor dem Prüfen) merkt sich das Gerüst, wo die Vorlage steht; erscheint
  // das Urteil einer Auswahl auf dem kurzen Bildschirm, wird der Streifen genau so hoch wie Status und Aufgabe davor waren.
  const promptRef = useRef<HTMLDivElement>(null);
  const promptY = useRef<number | null>(null);
  const notePromptY = (): void => {
    if (!tight || hasResult || !promptRef.current) return;
    promptY.current = promptRef.current.getBoundingClientRect().top + window.scrollY;
  };
  const keepChoice = tight && !!feedback?.choice;
  useLayoutEffect(() => {
    const before = promptY.current;
    promptY.current = null;
    const el = promptRef.current;
    const strip = resultRef.current?.querySelector<HTMLElement>('[data-slot="verdict"]');
    if (!keepChoice || before === null || !el || !strip) return;
    const delta = before - (el.getBoundingClientRect().top + window.scrollY);
    if (delta > 0.5) strip.style.minHeight = `${strip.offsetHeight + delta}px`;
  }, [keepChoice, resultKey]);

  // Hauptknopf in der Bereichsfarbe (Design LP2): Wörter violett, Grammatik blau; nur solange die Übung steht.
  const area = status.area;
  useEffect(() => {
    const root = document.documentElement;
    if (area) root.setAttribute('data-lx-area', area);
    return () => root.removeAttribute('data-lx-area');
  }, [area]);

  if (state === 'loading') {
    return (
      <article
        className="lx-glass lx-exercise flex flex-col gap-4"
        data-testid="exercise"
        data-area={status.area}
        data-state="loading"
        aria-busy="true"
        aria-label={t('exLoading')}
        data-ex={meta.ex}
        data-card={meta.id}
      >
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-14 w-full" />
      </article>
    );
  }

  // Großpaket T (B6, Emrah 07.11.2026 „man sieht nicht mehr alles“): Ohne Seitenspalte steht der offene Zweck („Selbst abrufen statt
  // wiedererkennen …“) nur bei der ERSTEN Karte einer Übungsart in dieser Sitzung; danach liegt er hinter „Wozu?“ an derselben Stelle
  // (Kap. 2 Nr. 4: an fester Stelle erreichbar). Am Laptop (Seitenspalte) unverändert.
  const openPurpose = !!task.open && (split || firstFor.first);
  const learning = status.state === 'new' || status.state === 'learning' || status.state === 'wobbly';
  // Drei: Hör-Karte mit Tipp, „Weiß ich nicht“ und „Kann gerade nicht hören“ (Emrah 28.12.2026: jede Wortkarte mit denselben Knöpfen).
  const showSecondary = secondary.slice(0, 3);
  const KBD: Partial<Record<ShellSecondary['id'], string>> = { hint: 'T', dontKnow: 'W' };
  const secondaryNode =
    showSecondary.length > 0 && !feedback ? (
      <div className="flex flex-wrap items-center gap-2" data-slot="secondary" role="group" aria-label={t('exSecondaryLabel')}>
        {showSecondary.map((s) => (
          <Button key={s.id} variant={s.variant ?? 'quiet'} onClick={s.onClick} disabled={s.disabled} data-testid={s.testId} data-secondary={s.id} data-kbd={keys ? KBD[s.id] : undefined} aria-keyshortcuts={keys ? KBD[s.id] : undefined}>
            {s.label}
          </Button>
        ))}
      </div>
    ) : null;
  // D3 V-UEBUNG (Vorschau `ex-foot abovekb`, desk.js `dKeys`): Tipp und „Weiß ich nicht“ stehen immer in der Knopfzeile neben „Prüfen“ –
  // am Handy über der Tastatur, am Laptop in der Tastenzeile unter der Bühne. Nie mehr als eigene Pillenreihe im Inhalt.
  const asideSecondary = secondaryNode;
  void tablet;

  // Bauplan der Ergebnis-Karte (UX-Audit U3, 27.10.2026) – für alle Übungsarten gleich, höchstens drei Blöcke in fester Reihenfolge:
  // 1. Urteil + Lösung (Urteil, Kopf, „Richtig: …“, Vergleich) · 2. „Warum“ · 3. „Merke“. Alles Weitere hinter EINEM „Mehr“
  // (Typischer Fehler, Nicht verwechseln, Hinweise, „Warum nicht …?“, Beispiele, „Zum Wort“). Handlungen (`act`, Tutor) stehen über „Mehr“.
  // R5: Im Kontrast-Schritt („Welches Wort passt?“) IST „Nicht verwechseln“ der Inhalt – die Zeile steht dort offen, nie unter „Mehr“.
  const contrastStep = meta.ex === 'contrast';
  // Rückmeldung 7: Eine Übung kann Zeilen zusätzlich einklappen (`feedback.fold`, z. B. die Muster-Fachsprache bei „Fehler finden“) oder öffnen (`feedback.unfold`, das Kontrastbeispiel).
  const unfoldExtra = feedback?.unfold ?? [];
  const FOLD: ReadonlyArray<ExplainLine['k']> = [...(contrastStep ? ['mistake', 'note'] : ['mistake', 'contrast', 'note']), ...(feedback?.fold ?? [])].filter(
    (k): k is ExplainLine['k'] => !unfoldExtra.includes(k as ExplainLine['k']),
  );
  const UNFOLD: ReadonlyArray<ExplainLine['k']> | undefined = contrastStep || unfoldExtra.length ? [...(contrastStep ? (['contrast'] as const) : []), ...unfoldExtra] : undefined;
  const plan0: ResultPlan = feedback?.explanation ? planResult(feedback.explanation, feedback.depth, { learning, fold: FOLD, unfold: UNFOLD }) : { why: [], remember: [], more: [], example: null };
  const plan: ResultPlan = feedback?.exampleInMore ? { ...plan0, example: null } : plan0;
  // Der offene Beispielsatz (Merke-Block) steht nicht noch einmal unter „Mehr“.
  const examples = (feedback?.explanation?.examples ?? []).slice(plan.example ? 1 : 0);
  // Großpaket T (Wahl „A“): ohne Seitenspalte stehen Claudes Erklärung (startet erst beim Aufklappen, weil sie erst dann eingehängt wird) und
  // – wo die Übung es will – die Wortkarte unter „Mehr“. Sofort sichtbar bleiben Urteil, Lösung, Warum, Nachtippen und der Hauptknopf.
  const tutorInMore = !split && !!feedback?.tutor;
  // Laptop, Wörter: Claudes Erklärung steht unter der Wortkarte in derselben Tafel (rechts), nicht als dritter Kasten links.
  const tutorInSide = split && sideFold && !!side && !!feedback?.tutor;
  const sideInMore = !split && sideFold && !!feedback && !!side && !roomy;
  // Ohne Seitenspalte steht eine offene Seite (Grammatik: die Regel) IN der Rückmeldung direkt nach dem Warum – vor Handlungen und „Mehr“
  // (Großpaket T: feste Reihenfolge Urteil → Lösung → Warum → Regel → Handlung → Mehr; vorher stand sie unter „Mehr“).
  const sideInline = !split && (!sideFold || roomy) && !!feedback && !!side;
  const hasMore = !!feedback && (plan.more.length > 0 || examples.length > 0 || !!feedback.after || !!feedback.foot || tutorInMore || sideInMore);
  const blocksSource = feedback?.explanation ? { source: feedback.explanation.source } : {};
  const sideShown = !!feedback && !!side && !sideInMore && !sideInline;
  const whySwap = (sideShown || (roomy && sideInline)) && feedback?.whySide !== undefined;
  const whyBefore = feedback?.why && !whySwap ? { before: <div data-slot="why">{feedback.why}</div> } : {};
  // Auswahl auf dem kurzen Bildschirm: der Urteilsstreifen nimmt genau den Platz von Status und Aufgabe ein (die nach dem Prüfen zurücktreten),
  // der Zusatztext steht UNTER den Optionen – Wort, Satz und Optionen bleiben, wo sie beim Antippen waren (`keepPromptInPlace`).
  const compactChoice = tight && !!feedback?.choice;
  const verdictNode = feedback ? <Verdict verdict={feedback.verdict} sub={compactChoice ? null : (feedback.sub ?? null)} title={feedback.title ?? null} help={!!feedback.helped} /> : null;
  // Im Band ersetzt die Auswahl-Zeile („Du: B · Richtig: C“) den Wortvergleich – EINE Lösungszeile (Punkt 1b).
  const cmp = feedback?.comparison && (band ? !feedback.choice : !feedback.comparison.bandOnly) ? feedback.comparison : null;
  const comparisonNode = cmp ? (
    <div data-slot="comparison">
      <Comparison
        given={cmp.given}
        ops={cmp.ops}
        compact={!!cmp.compact}
        {...(cmp.label ? { label: cmp.label } : {})}
        {...(cmp.correct ? { correct: cmp.correct } : {})}
        hideCorrect={!!cmp.hideCorrect}
        inline={band}
      />
    </div>
  ) : null;
  // Auswahl (LS6): „Du: B · Richtig: C …“ – nur im Band; am Laptop stehen Wahl und Lösung mit ✕/✓ an den Optionen.
  const choiceNode =
    band && feedback?.choice ? (
      <p className="lx-t-support m-0" data-testid="band-choice">
        {feedback.choice.you && (
          <>
            <span className="text-muted">{t('bandYou')}: </span>
            <span className="font-semibold">{feedback.choice.you}</span>
            <span aria-hidden="true" className="text-muted">
              {' · '}
            </span>
          </>
        )}
        <span className="text-muted">{t('exCmpExpected')}: </span>
        <span className="font-semibold">{feedback.choice.right}</span>
        {feedback.choice.text && (
          <>
            {' '}
            <span lang="en" className="font-semibold">
              {feedback.choice.text}
            </span>
          </>
        )}
      </p>
    ) : null;
  const taskMenu = feedback?.menu && Object.keys(feedback.menu).length > 0 && hosts === 0 ? <ExerciseMenu items={feedback.menu} onOpenChange={setMenuOpen} /> : null;
  // Inhalt hinter „Mehr“ (Seitenspalte: Aufklappbereich bzw. Kontextspalte).
  const foldContent = feedback ? (
    <div className="flex flex-col gap-4 pb-2">
      {sideInMore && (
        <section className="lx-kside" data-testid="ex-rule" data-in-more="" aria-label={t('vuSideRule')}>
          {side}
        </section>
      )}
      {tutorInMore && feedback.tutor ? <div data-slot="tutor">{feedback.tutor}</div> : null}
      <MoreItems items={plan.more} />
      {feedback.after && <div data-slot="after">{feedback.after}</div>}
      {examples.length > 0 && (
        <div data-slot="examples">
          <Examples items={examples} open={examples.length} />
        </div>
      )}
      {feedback.foot && <div data-slot="foot">{feedback.foot}</div>}
    </div>
  ) : null;

  // ux-reviewer 05.11.2026 Nr. 11: nach dem Prüfen kein zweites „Frag Claude dazu“ neben „Weiter“ – Claude bleibt EINMAL oben in der Übungsleiste
  // („Frag Claude“, fragt nach dem Prüfen mit Lösung und eigener Antwort) und als „Nachfragen“ an Claudes Erklärung. Unten steht nur „Weiter“.
  const bar = (
    // Emrah 04.11.2026 (iPhone aufgeklappt ≈ iPad mini): Die feste Leiste am unteren Rand lag hinter der Bildschirmtastatur – im Claude-Rahmen
    // meldet der Browser die Tastatur nicht zuverlässig, und dazwischen klaffte leere Fläche. Auf Touch-Geräten stehen die Knöpfe deshalb direkt
    // unter der Aufgabe in der Karte (wie am Monitor); die Tastatur liegt darunter und verdeckt sie nicht.
    <ActionBar stateKey={feedback ? 'next' : 'main'} placement={split ? 'column' : 'fixed'} aside={(feedback ? null : asideSecondary) || undefined}>
      {barOverride ?? (
        <PrimaryAction
          onClick={primary.disabled ? primary.onLocked ?? noop : !feedback ? primary.onClick : settled ? fire : noop}
          disabled={!!primary.disabled && !primary.onLocked}
          locked={!!primary.disabled && !!primary.onLocked}
          held={!!feedback && !settled}
          busy={primary.busy}
          busyLabel={primary.busyLabel}
          iconAfter={feedback || primary.arrow ? 'arrowRight' : undefined}
          testId={primary.testId}
          data-auto={running ? '' : undefined}
          data-kbd={keys ? '⏎' : undefined}
          className="overflow-hidden"
        >
          {primary.label}
          {running && <span className="lx-autonext" aria-hidden="true" data-testid="autonext" />}
        </PrimaryAction>
      )}
    </ActionBar>
  );

  // Design-Befund 4 (23.12.2026): „Weiter“ steht direkt unter Lösung, Warum und Nachtippen – an derselben Kante wie „Prüfen“ – statt am fernen
  // Kartenrand: in jeder Übung auf jedem Gerät (O3b: am Handy stand der Knopf der Grammatik noch außerhalb der Karte).
  const barInResult = !!feedback;
  // Auswahl, kurzer Bildschirm: bei richtig steht „Weiter“ zuerst (am alten Platz), bei falsch nach der Erklärung (erst lesen, dann weiter).
  const whyLate = tiny && !!feedback?.mustDo;
  const nextFirst = compactChoice && feedback?.verdict === 'ok';
  // Die Zeile „Du: D · Richtig: A …“ entfällt dort, wenn ein Zusatztext dasselbe sagt (die Optionen tragen ✓ und ✕).
  const choiceLine = compactChoice && feedback?.sub ? null : choiceNode;
  let result: ReactNode = null;
  // UX-Neuanfang B: EINE Rückmeldung im Fluss (Handy und Laptop). Am Laptop mit eigener Spalte stehen Warum, Merke, Tutor und „Mehr“ rechts
  // in „Erklärung“ (Vorschau `.aside`); sonst (Handy, angedockter Begleiter) hier unter dem Urteil.
  const moreId = `${infoId}-more`;
  const explainNode = feedback ? (
    <ResultBlocks plan={plan} area="trainer" ai={!!feedback.explanation?.ai} {...blocksSource} depth={feedback.depth} {...whyBefore} {...(feedback.whyTitle ? { whyTitle: feedback.whyTitle } : {})} />
  ) : null;
  const moreNode =
    feedback && hasMore ? (
      <div data-slot="more" className="lx-vu-dmore">
        <button
          type="button"
          className="lx-t-support flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--radius-inline)] font-semibold text-muted hover:text-fg"
          aria-expanded={moreOpen}
          aria-controls={moreId}
          data-testid="explanation-more"
          onClick={() => setBandMoreOpen(!moreOpen)}
        >
          {/* learning-scientist 07.11.2026: die Beschriftung sagt, dass Claudes Erklärung zur eigenen Antwort dahinter liegt. */}
          <span>{moreOpen ? t('exLess') : t(status.area === 'words' && !roomy ? (tutorInMore ? 'exMoreWordTutor' : 'exMoreWord') : tutorInMore ? 'exMoreTutor' : 'exMore')}</span>
          <Icon name="chevronRight" size={18} className="flex-none transition-transform" style={{ transform: moreOpen ? 'rotate(90deg)' : undefined }} />
        </button>
        <div id={moreId} hidden={!moreOpen} data-testid="more-body">
          {moreOpen ? foldContent : null}
        </div>
      </div>
    ) : null;
  const tutorNode = feedback?.tutor && !tutorInMore && !tutorInSide ? <div data-slot="tutor">{feedback.tutor}</div> : null;
  // Kern: der Urteilsstreifen oben auf der Karte (Vorschau `Handy-Falsch`, `Monitor-Falsch`) – Zeichen, Urteil, rechts das Menü „…“.
  const stripNode = feedback ? (
    <div key={resultKey} data-slot="verdict" className="lx-kstrip" data-verdict={feedback.verdict}>
      <div className="min-w-0 flex-1">
        {verdictNode}
        {feedback.parts}
        {feedback.nextIn && (
          <p className="lx-knext" data-testid="next-in">
            {feedback.nextIn}
          </p>
        )}
        {feedback.stageNote && (
          <p className="lx-t-meta mt-1 text-muted" data-testid="stage-hold">
            {feedback.stageNote}
          </p>
        )}
      </div>
      {taskMenu && <div className="flex-none">{taskMenu}</div>}
    </div>
  ) : null;
  if (feedback) {
    result = (
      <>
        {/* Richtige Auswahl auf dem kurzen Bildschirm: „Weiter“ bleibt genau dort, wo der Knopf vor dem Antippen stand (nichts bewegt sich). */}
        {barInResult && nextFirst && <div data-slot="next">{bar}</div>}
        {/* ux-reviewer W7 Nr. 6: leere Hülle nicht zeichnen (sie kostete einen Abstand ohne Inhalt). */}
        {(feedback.head || feedback.right || (whySwap && feedback.whySide) || comparisonNode || choiceLine || (compactChoice && feedback.sub)) && (
          <div data-block="verdict" className="flex flex-col gap-3">
            {feedback.head && <div data-slot="head">{feedback.head}</div>}
            {feedback.right && <div data-slot="right">{feedback.right}</div>}
            {whySwap && feedback.whySide}
            {comparisonNode}
            {choiceLine}
            {compactChoice && feedback.sub && (
              <p className="lx-t-support m-0 text-muted" data-testid="verdict-sub" data-below="">
                {feedback.sub}
              </p>
            )}
          </div>
        )}
        {!whyLate && explainNode}
        {feedback.tail && (
          <div className="flex flex-col gap-1.5 empty:hidden" data-slot="tail">
            {feedback.tail}
          </div>
        )}
        {/* Kurzer Touch-Bildschirm: „Weiter“ hier – nach dem, was man lesen bzw. tun MUSS, vor allem Zusätzlichen. */}
        {barInResult && !nextFirst && <div data-slot="next">{bar}</div>}
        {whyLate && explainNode}
        {sideInline && (
          <section className="lx-kside" data-testid="ex-rule" data-inline="" aria-label={t('vuSideRule')}>
            {side}
          </section>
        )}
        {(feedback.act || tutorNode) && (
          <div className="flex flex-col gap-2" data-block="act">
            {feedback.act && (
              <div data-slot="act" className="empty:hidden">
                {feedback.act}
              </div>
            )}
            {tutorNode}
          </div>
        )}
        {feedback.late && <div data-slot="late">{feedback.late}</div>}
        {moreNode}
        {foot}
      </>
    );
  }

  const errorNode =
    state === 'aiError' ? (
      <p className="lx-t-support rounded-[var(--radius-control)] bg-surface p-3 text-muted" role="alert" data-testid="ai-error" data-slot="hint">
        {t('exAiError')}
      </p>
    ) : null;

  const main = (
    <>
      {/* D3 V-UEBUNG: Blockzeile (Vorschau `blockline`); „Wozu?“ steht rechts neben der Aufgabe (Vorschau `instr`). */}
      <div ref={statusRef} data-slot="status" className="flex scroll-mt-2 items-center gap-3">
        <ExerciseStatus {...status} />
      </div>
      <div ref={taskRef} data-slot="task" className="flex scroll-mt-4 flex-col gap-1">
        {openPurpose && (
          // UX-Prüfung WL2 K1: offener Zweck mit etwas Abstand zum Titel.
          <p className="lx-t-meta m-0 pb-1.5 text-muted" data-testid="purpose" data-open="">
            {task.purpose}
            {/* Offener Zweck: „Warum diese Aufgabe?“ (Menü „…“) hängt den Grund für genau diese Karte an, statt ins Leere zu laufen. */}
            {info && reason && (
              <span className="mt-0.5 block text-fg" data-testid="why-line" data-code={reason.code}>
                {reason.text}
              </span>
            )}
            {status.state && status.detail && (
              <span className="mt-0.5 block text-subtle" data-testid="status-detail">
                {status.detail}
              </span>
            )}
          </p>
        )}
        {info && !openPurpose && (
          <p id={infoId} className="lx-t-support m-0 text-muted" data-testid="purpose">
            {[status.topic, status.pattern].filter(Boolean).length > 0 && <span className="block text-fg">{[status.topic, status.pattern].filter(Boolean).join(' · ')}</span>}
            {status.state && status.detail && (
              <span className="block" data-testid="status-detail">
                {status.detail}
              </span>
            )}
            {/* Nachprüfung N3: am Handy höchstens drei Zeilen – gibt es einen Grund für genau diese Aufgabe, ersetzt er den allgemeinen Zweck. */}
            {!reason && task.purpose}
            {reason && (
              <span className="block" data-testid="why-line" data-code={reason.code}>
                {reason.text}
              </span>
            )}
          </p>
        )}
        <div className="lx-vu-instr">
          <h2 className="lx-vu-task" data-testid="task">
            {task.text}
          </h2>
          {claudeAsk && !claudeInBar && <ClaudeExplain onClick={claudeAsk} />}
          {!status.noInfo && !openPurpose && (
            <button type="button" className="lx-vu-why" aria-expanded={info || infoCtx} aria-controls={info ? infoId : undefined} onClick={() => showWhy(true)} data-testid="purpose-info">
              <span className="lx-vu-why-face">{t('vuWhy')}</span>
            </button>
          )}
        </div>
      </div>
      {aid && <div data-slot="aid">{aid}</div>}
      {/* Kern: EIN fester Aufbau vor und nach dem Prüfen (die Lücke wird nie neu eingehängt). Vor dem Prüfen sind Karte, Rumpf und linke
          Spalte unsichtbare Hüllen (`display: contents`); danach Streifen oben, links Satz + Vergleich + Warum, rechts `side` (kern.css). */}
      <div
        ref={resultRef}
        className={`lx-kcard${feedback ? ' lx-result' : ''}`}
        data-testid={feedback ? 'result' : undefined}
        data-verdict={feedback?.verdict}
        role={feedback ? 'region' : undefined}
        aria-label={feedback ? t('exExplanationLabel') : undefined}
      >
        {stripNode}
        <div className="lx-kbody" data-side={sideShown ? '' : undefined}>
          <div className="lx-kleft">
            {(wrapCard ?? ((c: ReactNode) => c))(
              <>
                <div ref={promptRef} data-slot="prompt" className="lx-t-prompt">
                  {prompt}
                </div>
                <div ref={answerRef} data-slot="answer" className="empty:hidden">
                  {answer}
                </div>
              </>,
            )}
            {!asideSecondary && secondaryNode}
            {hint && state !== 'aiError' && (
              // Tipp-Runde (Vorschau `hintband`): EINE ruhige Zeile mit Glühbirne, nie Rot.
              <div data-slot="hint" className="lx-hintband" data-state={state === 'retry' ? 'retry' : undefined} data-tone={hint.tone}>
                <Icon name="lightbulb" size={18} aria-hidden="true" className="lx-hintband-icon" />
                <HintLine text={hint.text} tone={hint.tone} />
              </div>
            )}
            {errorNode}
            {result}
          </div>
          {sideShown && (
            <section className="lx-kside" data-testid="ex-rule" aria-label={t('vuSideRule')}>
              {side}
              {tutorInSide && <div data-slot="tutor">{feedback.tutor}</div>}
            </section>
          )}
        </div>
      </div>
    </>
  );

  // Tastenzeile (Punkt 3): ohne „? Regel“; T nur vor dem Prüfen, danach „Enter geht weiter“; „? alle Kürzel“ öffnet die Übersicht.
  const keysText = keysHint ?? (feedback ? t('exKeysHintNext') : null);
  const keysLine =
    fine && keysHint !== null && (split || keysHint) ? (
      <div className="lx-keys-line flex items-center justify-between gap-3" data-testid="keys-line">
        <p className="lx-t-meta m-0 text-subtle" data-testid="keys-hint">
          {/* Hinweis je Art: nur wo Optionen stehen, nennt er „1–4 / A–D wählen“ (Auswahl per CSS `:has`, v-uebung.css). */}
          {keysText ?? (
            <>
              <span className="lx-vu-kh-choice">{keyRange ? t('exKeysHintN', keyRange) : t('exKeysHint')}</span>
              <span className="lx-vu-kh-typed">{t('exKeysHintTyped')}</span>
            </>
          )}
        </p>
        <button type="button" className="lx-keys-open lx-t-meta" aria-keyshortcuts="?" data-testid="keys-open" onClick={() => useBand.setState((s) => ({ keysOpen: !s.keysOpen }))}>
          {t('bandKeysAll')}
        </button>
      </div>
    ) : null;

  return (
    <article
      ref={sharedRef}
      className="lx-glass lx-exercise flex flex-col gap-4 outline-none"
      tabIndex={-1}
      data-shared={shared ? '' : undefined}
      data-testid="exercise"
      data-area={status.area}
      data-state={state}
      data-ex={meta.ex}
      data-card={meta.id}
      data-stage={meta.stage}
      data-kind={meta.kind}
      data-kern=""
      data-kres={feedback ? '' : undefined}
      data-tight={tight ? '' : undefined}
      onPointerDownCapture={notePromptY}
    >
      <div className="lx-split" data-split={split || undefined} data-noside={split ? '' : undefined}>
        <div data-col="main" className="flex min-w-0 flex-col gap-4">
          {main}
          {split && !barInResult && bar}
          {split && !feedback && foot}
          {split && keysLine}
        </div>
      </div>
      {!split && keysLine}
      {!split && !barInResult && bar}
      {!split && !feedback && foot}
    </article>
  );
}

/** „Claude erklärt“: ruhige, beschriftete Knopfform wie „Wozu?“, mit Funken; Trefferfläche 44 px. Auch in der Übungsleiste (`ExerciseActions`). */
export function ClaudeExplain({ onClick, testId = 'claude-explain' }: { onClick: () => void; testId?: string }) {
  const { t } = useT();
  return (
    <button type="button" className="lx-vu-why lx-vu-claude" onClick={onClick} data-testid={testId} data-ai="">
      <span className="lx-vu-why-face">
        <Icon name="sparkle" size={14} />
        {t('vuClaude')}
      </span>
    </button>
  );
}
