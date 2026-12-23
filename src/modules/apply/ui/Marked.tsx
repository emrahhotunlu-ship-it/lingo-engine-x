import { splitMarks } from '../domain/bridgeExample';

/** Text mit hervorgehobenen Stellen (Musterform, ein oder zwei Teile). */
export function Marked({ text, marks, testId }: { text: string; marks: ReadonlyArray<readonly [number, number]> | null; testId: string }) {
  return (
    <span lang="en" className="lx-t-body" data-testid={testId}>
      {splitMarks(text, marks).map((p, i) =>
        p.mark ? (
          <mark key={i} className="lx-mark text-fg" data-testid={`${testId}-mark`}>
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </span>
  );
}
