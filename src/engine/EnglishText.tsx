import { useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { tokenize } from '../domain/text/tokenize';
import type { Token } from '../domain/text/types';
import { dragEnd, dragOver, dragStart, inDrag, tapWord, useLookup, type WordTapArea, type WordTapRequest } from './wordTap';

// Englischer Text mit antippbaren Wörtern (Kap. 6.11, Plan §5.6). Jedes Wort ist ein Knopf
// `button.lx-word`; ein Tippen öffnet das Nachschlage-Fenster. `exclude` (die Lösung während
// der Frage) und `slot` (die Lücke) sind nicht antippbar. Genau ein Wort je Text ist per Tab
// erreichbar, ←/→ wandern weiter. Mehrere Wörter (21.10.2026): Umschalt-Klick oder Ziehen mit der Maus markiert eine Wortgruppe,
// am Handy „Mehrere Wörter markieren“ im Fenster und dann das letzte Wort (wordTap.ts).

type Span = readonly [number, number];

export type EnglishTextProps = {
  text: string;
  area: WordTapArea;
  source?: string | null;
  title?: string | null;
  exclude?: Span | null;
  highlight?: Span | null;
  /** Mehrere hervorgehobene Stellen (z. B. zweiteilige Musterform „If … would have“); ersetzt `highlight`, wenn gesetzt. */
  highlights?: ReadonlyArray<Span> | null;
  slot?: { start: number; end: number; node: ReactNode } | null;
  as?: 'p' | 'span' | 'div';
  className?: string;
  testId?: string;
  /**
   * Fängt das Antippen eines Worts ab (z. B. „Wendung markieren“ im Leser, N57). Liefert der
   * Aufruf `true`, öffnet sich kein Nachschlagen; sonst wie bisher.
   */
  onWord?: ((req: WordTapRequest) => boolean) | null;
};

type Piece = ({ kind: 'tokens'; from: number; to: number; plain?: boolean; mark?: boolean } | { kind: 'slot'; node: ReactNode }) & { tail?: string };

/** Satzzeichen direkt hinter einer Stelle („.", „)," …) – sie bleiben mit dem Wort in einer Zeile (H6). */
const TAIL = /^[^\s\p{L}\p{N}]+/u;

export function EnglishText({ text, area, source = null, title = null, exclude = null, highlight = null, highlights = null, slot = null, as = 'p', className, testId, onWord = null }: EnglishTextProps) {
  const tokens = useMemo(() => tokenize(text), [text]);
  const active = useLookup((s) => s.req);
  const pick = useLookup((s) => s.pick);
  const drag = useLookup((s) => s.drag);
  // Nicht antippbare Stellen (Lücke, Lösung während der Frage): eine Wortgruppe reicht nie darüber.
  const gaps = useMemo(() => {
    const g: Array<readonly [number, number]> = [];
    if (slot) g.push([slot.start, slot.end]);
    if (exclude) g.push([exclude[0], exclude[1]]);
    return g;
  }, [slot, exclude]);
  const root = useRef<HTMLElement>(null);
  // Fokus VOR dem Antippen (pointerdown kommt vor dem Fokuswechsel auf den Knopf).
  const focusBefore = useRef<HTMLElement | null>(null);

  const pieces: Piece[] = [];
  const cuts: Array<{ start: number; end: number; piece: Piece }> = [];
  if (slot) cuts.push({ start: slot.start, end: slot.end, piece: { kind: 'slot', node: slot.node } });
  if (exclude) cuts.push({ start: exclude[0], end: exclude[1], piece: { kind: 'tokens', from: exclude[0], to: exclude[1], plain: true, mark: !!highlight && highlight[0] === exclude[0] } });
  else for (const h of highlights ?? (highlight ? [highlight] : [])) cuts.push({ start: h[0], end: h[1], piece: { kind: 'tokens', from: h[0], to: h[1], mark: true } });
  cuts.sort((a, b) => a.start - b.start);
  let pos = 0;
  for (const c of cuts) {
    if (c.start < pos) continue;
    if (c.start > pos) pieces.push({ kind: 'tokens', from: pos, to: c.start });
    const tail = TAIL.exec(text.slice(c.end))?.[0] ?? '';
    pieces.push(tail ? { ...c.piece, tail } : c.piece);
    pos = c.end + tail.length;
  }
  if (pos < text.length) pieces.push({ kind: 'tokens', from: pos, to: text.length });

  let first = true;
  const renderTokens = (from: number, to: number, plain: boolean): ReactNode[] => {
    const seg = text.slice(from, to);
    // Eigene Zerlegung je Teilstück: Lücke oder Ausschluss mitten im Wort bleibt korrekt.
    const nodes = tokenize(seg).map((t: Token, i) => {
      const start = from + t.start;
      const end = from + t.end;
      if (plain || t.kind !== 'word') return <span key={`${start}-${i}`}>{t.text}</span>;
      const found = tokens.findIndex((x) => x.start === start && x.end === end);
      const index = found < 0 ? 0 : found;
      const reqOf = (anchor: HTMLElement, returnFocus: HTMLElement | null): WordTapRequest => ({ surface: t.text, text, start, end, tokens, index, gaps, area, source, title, anchor, returnFocus });
      const isActive = (!!active && active.text === text && start >= active.start && end <= active.end) || inDrag(drag, text, index);
      const isAnchor = !!pick && pick.text === text && pick.start === start;
      const tab = first ? 0 : -1;
      first = false;
      return (
        <button
          key={`${start}-${i}`}
          type="button"
          className="lx-word"
          data-word={t.text}
          data-lookup={t.text.toLowerCase()}
          data-active={isActive || undefined}
          data-anchor={isAnchor || undefined}
          tabIndex={tab}
          onPointerDown={(e) => {
            const a = document.activeElement;
            focusBefore.current = a instanceof HTMLElement && a !== document.body ? a : null;
            if (e.pointerType === 'mouse' && e.button === 0 && !e.shiftKey && !onWord) dragStart(reqOf(e.currentTarget, null));
          }}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse' && (e.buttons & 1) === 1) dragOver(text, index);
          }}
          onPointerUp={(e) => {
            if (e.pointerType === 'mouse' && !onWord) dragEnd(reqOf(e.currentTarget, null));
          }}
          onClick={(e) => {
            const before = focusBefore.current;
            focusBefore.current = null;
            const returnFocus = before && before !== e.currentTarget && !before.classList.contains('lx-word') ? before : null;
            const req = reqOf(e.currentTarget, returnFocus);
            if (onWord?.(req)) return;
            tapWord(req, e.shiftKey);
          }}
        >
          {t.text}
        </button>
      );
    });
    // Wort und angrenzende Satzzeichen ohne Leerraum dazwischen bilden eine untrennbare Gruppe:
    // sonst bricht die Zeile vor dem Punkt (der Knopf erlaubt einen Umbruch hinter sich).
    const toks = tokenize(seg);
    const out: ReactNode[] = [];
    let group: ReactNode[] = [];
    let gk = '';
    const close = () => {
      if (group.length > 1)
        out.push(
          <span key={`g${gk}`} className="whitespace-nowrap">
            {group}
          </span>,
        );
      else out.push(...group);
      group = [];
    };
    toks.forEach((t, i) => {
      if (t.kind === 'space') {
        close();
        out.push(nodes[i]);
        return;
      }
      if (!group.length) gk = `${from + t.start}`;
      group.push(nodes[i]);
    });
    close();
    return out;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (!target.classList.contains('lx-word') || !root.current) return;
    const all = Array.from(root.current.querySelectorAll<HTMLButtonElement>('button.lx-word'));
    const i = all.indexOf(target as HTMLButtonElement);
    let next = -1;
    if (e.key === 'ArrowRight') next = Math.min(all.length - 1, i + 1);
    else if (e.key === 'ArrowLeft') next = Math.max(0, i - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = all.length - 1;
    if (next < 0) return;
    e.preventDefault();
    all.forEach((b, k) => (b.tabIndex = k === next ? 0 : -1));
    all[next]?.focus();
  };

  const children = pieces.map((p, k) => {
    const node =
      p.kind === 'slot' ? (
        <span key={`slot-${k}`}>{p.node}</span>
      ) : p.mark ? (
        <mark key={`m-${k}`} className="lx-mark text-fg">
          {renderTokens(p.from, p.to, !!p.plain)}
        </mark>
      ) : (
        <span key={`t-${k}`}>{renderTokens(p.from, p.to, !!p.plain)}</span>
      );
    if (!p.tail) return node;
    // Mehrwortige Stellen dürfen weiter umbrechen; nur Einzelwort bzw. Lücke plus Satzzeichen bleiben zusammen.
    if (p.kind === 'tokens' && /\s/.test(text.slice(p.from, p.to)))
      return (
        <span key={`w-${k}`}>
          {node}
          {p.tail}
        </span>
      );
    return (
      <span key={`w-${k}`} className="whitespace-nowrap">
        {node}
        {p.tail}
      </span>
    );
  });
  const Tag = as;
  return (
    <Tag ref={root as never} lang="en" className={className} data-testid={testId} onKeyDown={onKeyDown}>
      {children}
    </Tag>
  );
}
