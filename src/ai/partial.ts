// Fertige Felder aus einer noch laufenden JSON-Antwort lesen (Offensive O2: Urteil zuerst, Erklärung danach). Die Vorlagen schreiben das Urteil vorn;
// sobald ein Wert der obersten Ebene abgeschlossen ist, kann die Karte ihn zeigen. Nur Anzeige: geprüft und gebucht wird erst die ganze Antwort.

/** Abgeschlossene Felder der obersten Ebene; Unfertiges und Unlesbares fehlt. Wirft nie. */
export function readPartial(raw: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const at = raw.indexOf('{');
  if (at < 0) return out;
  let i = at + 1;
  const n = raw.length;
  const skip = (): void => {
    while (i < n && /[\s,]/.test(raw[i]!)) i++;
  };
  /** Ende des Werts ab `from` (exklusiv) oder -1, wenn er noch läuft. */
  const endOf = (from: number): number => {
    let depth = 0;
    let str = false;
    for (let k = from; k < n; k++) {
      const c = raw[k]!;
      if (str) {
        if (c === '\\') k++;
        else if (c === '"') {
          str = false;
          if (depth === 0) return k + 1;
        }
        continue;
      }
      if (c === '"') str = true;
      else if (c === '{' || c === '[') depth++;
      else if (c === '}' || c === ']') {
        if (depth === 0) return k;
        depth--;
        if (depth === 0) return k + 1;
      } else if (depth === 0 && (c === ',' || /\s/.test(c))) return k;
    }
    return -1;
  };
  for (;;) {
    skip();
    if (raw[i] !== '"') return out;
    const keyEnd = endOf(i);
    if (keyEnd < 0) return out;
    const key = parse(raw.slice(i, keyEnd));
    i = keyEnd;
    while (i < n && /\s/.test(raw[i]!)) i++;
    if (raw[i] !== ':' || typeof key !== 'string') return out;
    i++;
    while (i < n && /\s/.test(raw[i]!)) i++;
    const end = i < n ? endOf(i) : -1;
    if (end < 0) return out;
    const value = parse(raw.slice(i, end));
    if (value === undefined) return out;
    out[key] = value;
    i = end;
  }
}

function parse(s: string): unknown {
  try {
    return JSON.parse(s) as unknown;
  } catch (err) {
    // Kein vollständiger Wert: gilt als „noch nicht da“ (erwartet, kein Fehler).
    void err;
    return undefined;
  }
}
