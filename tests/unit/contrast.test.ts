import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// WCAG AA (Kap. 8) für die Relaunch-Tokens (P1 S1-TOK): 3 Modi × 2 Akzente (Graphit, Flieder) × 3 Farb-Stufen (ohne · A „Klare Rückmeldung“ · B
// „Lebendig“, Emrah 27.12.2026), direkt aus den OKLCH-Werten in src/styles/index.css.
// Fließtext ≥ 4,5:1, große Schrift und Bedienelemente (Knopf-Fläche, Kanalfarben, Fokus) ≥ 3:1 (WCAG 1.4.3 und 1.4.11).

const css = readFileSync(new URL('../../src/styles/index.css', import.meta.url), 'utf8');

const MODES = ['dark', 'dim', 'light'] as const;
const ACCENTS = ['lilac', 'graphite'] as const;
/** Farb-Stufe an :root (`data-farbe`): '0' = ohne Attribut. */
const STUFEN = ['0', 'a', 'b'] as const;
type Mode = (typeof MODES)[number];
type Stufe = (typeof STUFEN)[number];
type AccentName = (typeof ACCENTS)[number];
type Tokens = Record<string, string>;

function block(selector: string): Tokens {
  const re = new RegExp(`${selector}\\s*\\{([^}]*)\\}`);
  const body = re.exec(css)?.[1] ?? '';
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()]));
}

const BASE = block(`:root,\\s*:root\\[data-theme='dark'\\]`);
const MODE_BLOCK: Record<Mode, Tokens> = { dark: {}, dim: block(`:root\\[data-theme='dim'\\]`), light: block(`:root\\[data-theme='light'\\]`) };
/** Flieder: ein Block für alle Modi (dunkel), dazu die Abweichungen in Gedämpft und Hell. */
const LILAC: Record<Mode, Tokens> = { dark: {}, dim: block(`:root\\[data-theme='dim'\\]\\[data-accent='lilac'\\]`), light: block(`:root\\[data-theme='light'\\]\\[data-accent='lilac'\\]`) };
const LILAC_BASE = block(`\\n:root\\[data-accent='lilac'\\]`);

/** Farbe mit Bedeutung: Grundwerte (dunkel) und Abweichungen je Modus, für A und B gleich; B ergänzt die Bereichsfarben. */
const FARBE: Record<Mode, Tokens> = { dark: block(`\\n:root\\[data-farbe\\]`), dim: block(`:root\\[data-theme='dim'\\]\\[data-farbe\\]`), light: block(`:root\\[data-theme='light'\\]\\[data-farbe\\]`) };
const FARBE_B: Record<Mode, Tokens> = { dark: block(`\\n:root\\[data-farbe='b'\\]`), dim: block(`:root\\[data-theme='dim'\\]\\[data-farbe='b'\\]`), light: block(`:root\\[data-theme='light'\\]\\[data-farbe='b'\\]`) };

/** Werte, wie sie im Browser auf <html data-theme=… data-accent=… data-farbe=…> gelten (spätere, spezifischere Blöcke gewinnen). */
function tokens(mode: Mode, accent: AccentName, stufe: Stufe = '0'): Tokens {
  return {
    ...BASE,
    ...MODE_BLOCK[mode],
    ...(accent === 'lilac' ? { ...LILAC_BASE, ...LILAC[mode] } : {}),
    ...(stufe === '0' ? {} : { ...FARBE.dark, ...FARBE[mode] }),
    ...(stufe === 'b' ? { ...FARBE_B.dark, ...FARBE_B[mode] } : {}),
  };
}

type RGBA = [number, number, number, number];

/** OKLCH → sRGB (0–255), Björn Ottosson; außerhalb von sRGB wird beschnitten wie im Browser ohne Gamut-Mapping. */
function oklch(L: number, C: number, H: number): [number, number, number] {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const enc = (x: number): number => {
    const v = Math.min(1, Math.max(0, x));
    return (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255;
  };
  return [enc(lin[0]!), enc(lin[1]!), enc(lin[2]!)];
}

function parse(c: string): RGBA {
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/.exec(c);
  if (!m) throw new Error(`Farbe nicht lesbar (nur feste OKLCH-Werte erlaubt): ${c}`);
  return [...oklch(Number(m[1]), Number(m[2]), Number(m[3])), m[4] === undefined ? 1 : Number(m[4])];
}
const over = (top: RGBA, base: RGBA): RGBA => [0, 1, 2].map((i) => top[i]! * top[3] + base[i]! * (1 - top[3])).concat(1) as RGBA;
const lum = ([r, g, b]: RGBA): number => {
  const ch = (v: number): number => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
const ratio = (a: RGBA, b: RGBA): number => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
};
const on = (fg: string, bg: RGBA): number => ratio(over(parse(fg), bg), bg);
const lch = (v: string): [number, number, number] => (/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(v) ?? []).slice(1).map(Number) as [number, number, number];
/** `color-mix(in oklab, a share, b)` für deckende Farben. */
function mix(a: string, share: number, b: string): RGBA {
  const lab = (v: string): [number, number, number] => {
    const [l, c, h] = lch(v);
    return [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  };
  const [x, y] = [lab(a), lab(b)];
  const m = x.map((v, i) => v * share + y[i]! * (1 - share)) as [number, number, number];
  return [...oklch(m[0], Math.hypot(m[1], m[2]), ((Math.atan2(m[2], m[1]) * 180) / Math.PI + 360) % 360), 1];
}

const TEXT = ['fg', 'fg-2', 'fg-3', 'act-text', 'ok', 'near', 'bad', 'ch-words'];
const CONTROLS = ['act', 'act-text', 'ch-gram', 'ch-listen', 'ch-speak'];

describe.each(MODES.flatMap((m) => ACCENTS.flatMap((a) => STUFEN.map((s) => [m, a, s] as const))))('Modus %s · Akzent %s · Farbe %s', (mode, accent, stufe) => {
  const t = tokens(mode, accent, stufe);
  const bg = parse(t.bg ?? '');
  // Flächen, auf denen Text steht: Grund, Karte, Karte hervorgehoben (die Brücke legt --lx-surface auf surface-2).
  const textSurfaces: Array<[string, RGBA]> = [
    ['bg', bg],
    ['surface', parse(t.surface ?? '')],
    ['surface-2', parse(t['surface-2'] ?? '')],
  ];
  const controlSurfaces = textSurfaces.slice(0, 2);

  it('alle Tokens vorhanden und als feste OKLCH-Werte lesbar', () => {
    for (const k of ['bg', 'bg-deep', 'surface', 'surface-2', 'surface-3', 'line', 'line-2', 'fg', 'fg-2', 'fg-3', 'fg-on', 'act', 'act-fg', 'act-btn', 'act-btn-fg', 'act-text', 'act-soft', 'ok', 'ok-soft', 'near', 'near-soft', 'bad', 'bad-soft', 'ch-words', 'ch-gram', 'ch-listen', 'ch-speak', 'mark', 'words-soft', 'kb', 'kb-key', 'kb-key-2', 'kb-fg', 'scrim']) {
      expect(t[k], k).toBeTruthy();
      expect(() => parse(t[k] ?? ''), k).not.toThrow();
    }
    expect(t.shadow).toBeTruthy();
  });

  it.each(TEXT)('Fließtext %s ≥ 4,5:1 auf Grund und Karten', (key) => {
    for (const [name, s] of textSurfaces) expect(on(t[key] ?? '', s), `${key} auf ${name}`).toBeGreaterThanOrEqual(4.5);
  });

  it.each(CONTROLS)('Bedienelement/große Schrift %s ≥ 3:1 auf Grund und Karte', (key) => {
    for (const [name, s] of controlSurfaces) expect(on(t[key] ?? '', s), `${key} auf ${name}`).toBeGreaterThanOrEqual(3);
  });

  it('Knopfschrift auf der Handlungsfarbe ≥ 4,5:1', () => {
    expect(on(t['act-fg'] ?? '', parse(t.act ?? ''))).toBeGreaterThanOrEqual(4.5);
  });

  it('Hauptknopf: Schrift auf der Knopffläche (--act-btn-fg auf --act-btn) ≥ 4,5:1', () => {
    expect(on(t['act-btn-fg'] ?? '', parse(t['act-btn'] ?? ''))).toBeGreaterThanOrEqual(4.5);
  });

  // Zustandsabzeichen (Verdict, Heute-Häkchen, erledigter Ring) tragen --fg-on auf ok · near · bad. Pflicht ≥ 3:1 (Symbol), Ziel und Stand ≥ 4,5:1.
  it('Schrift auf Zustandsfarbe (--fg-on auf ok · near · bad) ≥ 3:1, Ziel ≥ 4,5:1', () => {
    for (const k of ['ok', 'near', 'bad']) {
      expect(on(t['fg-on'] ?? '', parse(t[k] ?? '')), `fg-on auf ${k}`).toBeGreaterThanOrEqual(3);
      expect(on(t['fg-on'] ?? '', parse(t[k] ?? '')), `fg-on auf ${k} (Ziel)`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // „Noch nicht richtig“ (Bernstein) darf nicht wie die Handlungsfarbe aussehen (Nora, 28.10.2026): Handlung bleibt neutral.
  it('Handlungsfarbe ist neutral, „fast richtig“ ist Bernstein, richtig ist je nach Stufe Graphit bzw. Grün, falsch Rot', () => {
    const c = (v: string): number => lch(v)[1];
    for (const k of ['act', 'act-btn', 'fg', ...(stufe === '0' ? ['ok'] : [])]) expect(c(t[k] ?? ''), k).toBeLessThanOrEqual(0.008);
    expect(c(t.near ?? '')).toBeGreaterThanOrEqual(0.1);
    if (stufe === '0') return;
    // Emrah 27.12.2026: klares Grün Richtung Smaragd (kein Moos unter 145°, kein Petrol über 165°), klares Rot (kein Rosa, kein Orange), warmes Bernstein.
    const range = { ok: [145, 165, 0.115], near: [52, 80, 0.1], bad: [18, 32, 0.085] } as const;
    for (const [k, [lo, hi, cMin]] of Object.entries(range))
      for (const v of [t[k], t[`${k}-voll`]]) {
        const [, chroma, hue] = lch(v ?? '');
        expect(hue, k).toBeGreaterThanOrEqual(lo);
        expect(hue, k).toBeLessThanOrEqual(hi);
        expect(chroma, k).toBeGreaterThanOrEqual(cMin);
      }
    for (const k of ['ok-voll', 'near-voll', 'bad-voll']) expect(c(t[k] ?? ''), k).toBeGreaterThanOrEqual(0.14);
  });

  if (stufe !== '0') {
    it('Zeichen-Kreis: weißes Zeichen ≥ 3:1 auf Grün, Bernstein und Rot (auch unter dem Glanz in der Mitte), Kreis ≥ 3:1 auf der Karte', () => {
      const mid = [...(t['voll-glanz'] ?? '').matchAll(/oklch\(1 0 0 \/ ([\d.]+)\)/g)].map((m) => Number(m[1]))[1] ?? 1;
      for (const k of ['ok-voll', 'near-voll', 'bad-voll']) {
        const fill = parse(t[k] ?? '');
        expect(on(t.weiss ?? '', fill), k).toBeGreaterThanOrEqual(3);
        expect(on(t.weiss ?? '', over([255, 255, 255, mid], fill)), `${k} unter dem Glanz`).toBeGreaterThanOrEqual(3);
        expect(ratio(fill, parse(t.surface ?? '')), `${k} auf der Karte`).toBeGreaterThanOrEqual(3);
      }
    });

    it('Urteilswort (große Schrift, Mischung aus Schrift- und Kreisfarbe) ≥ 4,5:1 auf der Karte und ≥ 3:1 auf dem Farbhauch', () => {
      const share = Number.parseFloat(t.wort ?? '') / 100;
      for (const k of ['ok', 'near', 'bad']) {
        const word = mix(t[k] ?? '', share, t[`${k}-voll`] ?? '');
        const card = parse(t.surface ?? '');
        expect(ratio(word, card), k).toBeGreaterThanOrEqual(4.5);
        expect(ratio(word, over(parse(t[`${k}-soft`] ?? ''), card)), `${k} auf dem Hauch`).toBeGreaterThanOrEqual(3);
      }
    });

    it('Zielwort-Markierung ist farbig: Linie ≥ 3:1, Schrift darauf ≥ 4,5:1 auf jeder Fläche', () => {
      expect(lch(t.mark ?? '')[1]).toBeGreaterThanOrEqual(0.1);
      for (const [name, s] of textSurfaces) {
        const fill = over(parse(t.mark ?? ''), s);
        expect(on(t['mark-linie'] ?? '', s), `Linie auf ${name}`).toBeGreaterThanOrEqual(3);
        for (const k of ['fg', 'fg-2']) expect(on(t[k] ?? '', fill), `${k} auf mark über ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  if (stufe === 'b') {
    const AREAS = ['ch-words', 'ch-gram', 'ch-speak', 'ch-listen'];
    it('Bereichsfarben: als kleine Schrift ≥ 4,5:1, Schrittnummer auf der Fläche ≥ 4,5:1, Zeichen auf der weichen Plakette ≥ 3:1', () => {
      for (const k of AREAS) {
        const c = parse(t[k] ?? '');
        for (const [name, s] of textSurfaces) expect(on(t[k] ?? '', s), `${k} auf ${name}`).toBeGreaterThanOrEqual(4.5);
        // Überzeilen stehen auch frei auf dem Verlauf der Seite („Freiwillig – nur wenn du Zeit hast“).
        for (const f of ['fleck-1', 'fleck-2', 'fleck-3']) expect(on(t[k] ?? '', parse(t[f] ?? '')), `${k} auf ${f}`).toBeGreaterThanOrEqual(4.5);
        expect(on(t['fg-on'] ?? '', over([255, 255, 255, 0.06], c)), `Nummer auf ${k}`).toBeGreaterThanOrEqual(4.5);
        for (const [name, s] of controlSurfaces) expect(ratio(c, over([c[0], c[1], c[2], 0.13], s)), `${k} auf der Plakette über ${name}`).toBeGreaterThanOrEqual(3);
      }
    });

    it('Bereichsfarben sind weder mit Grün, Rot und Bernstein noch untereinander zu verwechseln (Farbton)', () => {
      const dist = (a: number, b: number): number => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
      const hue = (k: string): number => lch(t[k] ?? '')[2];
      for (const k of AREAS) {
        for (const m of ['ok', 'near', 'bad']) expect(dist(hue(k), hue(m)), `${k} gegen ${m}`).toBeGreaterThanOrEqual(35);
        for (const o of AREAS) if (o !== k) expect(dist(hue(k), hue(o)), `${k} gegen ${o}`).toBeGreaterThanOrEqual(30);
      }
    });
  }

  it('Schrift auf weichen Füllungen (ok · near · bad · mark · act-soft) ≥ 4,5:1', () => {
    for (const k of ['ok-soft', 'near-soft', 'bad-soft', 'mark', 'act-soft']) {
      const fill = over(parse(t[k] ?? ''), bg);
      expect(on(t.fg ?? '', fill), `fg auf ${k}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(on(t['act-text'] ?? '', over(parse(t['act-soft'] ?? ''), bg)), 'act-text auf act-soft').toBeGreaterThanOrEqual(4.5);
  });

  // Farbige Schrift auf ihrer eigenen weichen Füllung (Formel-Chip, Fehler-Zeile, Richtig-Hinweis) auf Grund und Karten.
  it('Zustandsschrift auf eigener Füllung (ok · near · bad · ch-words) ≥ 4,5:1', () => {
    for (const [k, soft] of [['ok', 'ok-soft'], ['near', 'near-soft'], ['bad', 'bad-soft'], ['ch-words', 'words-soft']] as const) {
      for (const [name, s] of textSurfaces) expect(on(t[k] ?? '', over(parse(t[soft] ?? ''), s)), `${k} auf ${soft} über ${name}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // Auswahlgruppe (Segmented): nicht gewählte Werte in fg-2 auf der Spur (line-2) über Grund und Karten.
  it('Zweitschrift auf der Spur (fg-2 auf line-2) ≥ 4,5:1', () => {
    for (const [name, s] of textSurfaces) expect(on(t['fg-2'] ?? '', over(parse(t['line-2'] ?? ''), s)), `fg-2 auf line-2 über ${name}`).toBeGreaterThanOrEqual(4.5);
  });

  it('Bildschirmtastatur: Tastenschrift ≥ 4,5:1 auf beiden Tastenflächen', () => {
    for (const k of ['kb-key', 'kb-key-2']) expect(on(t['kb-fg'] ?? '', parse(t[k] ?? '')), `kb-fg auf ${k}`).toBeGreaterThanOrEqual(4.5);
  });

  it('Auswahl bleibt neutral: Schrift unterscheidet sich von Richtig, Linie von der weichen Richtig-Füllung', () => {
    expect(t.fg).not.toBe(t.ok);
    expect(t['line-2']).not.toBe(t['ok-soft']);
  });
});

describe('Grundregeln der Token-Blöcke', () => {
  it('Dunkel steht im blanken :root (Standard ohne gespeicherte Wahl)', () => {
    expect(BASE.bg).toBe('oklch(0.215 0.003 270)');
    expect(css).toMatch(/:root,\s*:root\[data-theme='dark'\]\s*\{\s*color-scheme: dark;/);
  });

  it('Graphit (ohne Farbe) ist Platin/Graphit und hat keinen eigenen Block; der Standard ist Flieder (Emrah 23.12.2026)', () => {
    expect(BASE.act).toBe('oklch(0.88 0.002 270)');
    expect(BASE['swatch-graphite']).toBe(BASE.act);
    expect(css.includes(`[data-accent='graphite']`)).toBe(false);
  });

  it('die alten Farbthemen (ocean, plum, graphite) gibt es nicht mehr', () => {
    expect(css).not.toMatch(/data-palette/);
  });

  // Flieder (Emrah 23.12.2026: „nur schwach transparent mit farbverlauf“, vorher „zu extrem flieder / lila / pink“).
  it('Flieder setzt nur Grund, Glas, die Füllung von „noch nicht richtig“ (auf Flieder sonst rosig) und die Verläufe für Knopf und Fortschritt', () => {
    expect(Object.keys(LILAC_BASE).length).toBeGreaterThan(0);
    for (const b of [LILAC_BASE, LILAC.dim, LILAC.light]) for (const k of Object.keys(b)) expect(k, k).toMatch(/^(fleck-[123]|glass|glass-dense|near-soft|schimmer|flieder|fort)$/);
  });

  it.each(MODES)('%s: Flieder ist schwach und kühl (kein Rosa, kein kräftiges Lila) und nie dunkler als der graue Grund', (mode) => {
    const [t, plain] = [tokens(mode, 'lilac'), tokens(mode, 'graphite')];
    for (const k of ['fleck-1', 'fleck-2', 'fleck-3']) {
      const [l, c, h] = lch(t[k] ?? '');
      // Oben zarter Flieder, unten Grau: höchstens 0,02 (im Hellen am 23.12.2026 bewusst von 0,01 angehoben, sonst sah man nur kühles Grau).
      expect(c, k).toBeLessThanOrEqual(0.02);
      if (k !== 'fleck-3') expect(c, k).toBeGreaterThanOrEqual(0.01);
      expect(h, k).toBeGreaterThanOrEqual(284);
      expect(h, k).toBeLessThanOrEqual(300);
      expect(l, k).toBeGreaterThanOrEqual(lch(plain[k] ?? '')[0] - 0.001);
    }
    expect(lch(t['fleck-1'] ?? '')[1] > lch(t['fleck-3'] ?? '')[1], 'Verlauf: oben mehr Farbe als unten').toBe(true);
    const [, c, h] = lch(t.flieder ?? '');
    expect(c).toBeLessThanOrEqual(0.08);
    expect(h).toBeGreaterThanOrEqual(284);
    expect(h).toBeLessThanOrEqual(300);
  });

  it.each(MODES)('%s: Flieder im Hauptknopf – Schrift ≥ 4,5:1 auch an der farbigsten Stelle, Fortschritt ≥ 3:1', (mode) => {
    const t = tokens(mode, 'lilac');
    const veil = parse([...(t.schimmer ?? '').matchAll(/oklch\([^)]*\)/g)].at(-1)?.[0] ?? '');
    expect(veil[3]).toBeLessThanOrEqual(0.4);
    const btn = over(veil, parse(t['act-btn'] ?? ''));
    const mid = [...(t['act-btn-glanz'] ?? '').matchAll(/oklch\(1 0 0 \/ ([\d.]+)\)/g)].map((m) => Number(m[1]))[1] ?? 0;
    expect(on(t['act-btn-fg'] ?? '', btn), 'unten').toBeGreaterThanOrEqual(4.5);
    expect(on(t['act-btn-fg'] ?? '', over([255, 255, 255, mid], btn)), 'Mitte').toBeGreaterThanOrEqual(4.5);
    for (const s of ['bg', 'surface']) expect(ratio(parse(t.flieder ?? ''), parse(t[s] ?? '')), s).toBeGreaterThanOrEqual(3);
  });

  it('keine Relative-Color-Syntax (from …) in den Tokens', () => {
    expect(css).not.toMatch(/oklch\(\s*from\b/);
  });
});

// Neutrales Material (Emrah 23.12.2026: „nicht so feminin, etwas neutraler“, docs/umbau/offensive/geschmack.md): Grau und Graphit ohne Farbstich,
// Farbe nur mit Bedeutung (seit 27.12.2026 in Stufe A auch Grün und Zielwort, in Stufe B dazu die Bereiche). Ersetzt Petrol/Stein vom 03.11.2026 und die violette Handlungsfarbe in „Gedämpft“.
describe('Neutrales Material (Emrah 23.12.2026)', () => {
  const MEANING: Record<Stufe, RegExp> = {
    '0': /^(near|near-soft|bad|bad-soft|swatch-lilac)$/,
    a: /^((ok|near|bad)(-soft|-voll)?|mark(-linie)?|swatch-lilac)$/,
    b: /^((ok|near|bad)(-soft|-voll)?|mark(-linie)?|swatch-lilac|ch-(words|gram|speak|listen)|words-soft)$/,
  };
  it.each(MODES.flatMap((m) => STUFEN.map((s) => [m, s] as const)))('%s · Farbe %s: nur Farben mit Bedeutung, alles andere ist neutral (Chroma ≤ 0,008)', (mode, stufe) => {
    const t = tokens(mode, 'graphite', stufe);
    let n = 0;
    for (const [k, v] of Object.entries(t)) {
      if (MEANING[stufe].test(k)) continue;
      for (const m of v.matchAll(/oklch\(\s*[\d.]+\s+([\d.]+)/g)) {
        n++;
        expect(Number(m[1]), `${mode} ${k}`).toBeLessThanOrEqual(0.008);
      }
    }
    expect(n).toBeGreaterThan(40);
  });

  it.each(MODES.flatMap((m) => ACCENTS.flatMap((a) => STUFEN.map((s) => [m, a, s] as const))))('%s · %s · Farbe %s: klare Stufen Grund → Glas → Tafel (Schrift lesbar auf jeder Stelle des Verlaufs)', (mode, accent, stufe) => {
    const t = tokens(mode, accent, stufe);
    const alphas = (v: string): number[] => [...v.matchAll(/oklch\(1 0 0(?: \/ ([\d.]+))?\)/g)].map((m) => (m[1] === undefined ? 1 : Number(m[1])));
    const glass = alphas(t.glass ?? '');
    const tafel = alphas(t.tafel ?? '');
    expect(glass.length).toBeGreaterThanOrEqual(2);
    expect(tafel.length).toBeGreaterThanOrEqual(2);
    for (const fleck of ['fleck-1', 'fleck-2', 'fleck-3']) {
      const ground = parse(t[fleck] ?? '');
      for (const g of glass) {
        const sheet = over([255, 255, 255, g], ground);
        // Glas hebt sich vom Grund ab, die Tafel vom Glas.
        expect(lum(sheet)).toBeGreaterThan(lum(ground));
        for (const p of tafel) {
          const panel = over([255, 255, 255, p], sheet);
          expect(lum(panel)).toBeGreaterThanOrEqual(lum(sheet));
          for (const k of ['fg', 'fg-2']) expect(on(t[k] ?? '', panel), `${k} auf Tafel über ${fleck}`).toBeGreaterThanOrEqual(4.5);
        }
        for (const k of ['fg', 'fg-2', 'act-text', 'ok', 'near', 'bad']) expect(on(t[k] ?? '', sheet), `${k} auf Glas über ${fleck}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

// Hauptknopf (Emrah, 01.11.2026, Frage-Dialog): in allen Modi die Handlungsfarbe mit ihrer Knopfschrift. Seit 23.12.2026 liegt darauf ein weich
// auslaufender Glanz (`--act-btn-glanz`): die Schrift bleibt an jeder Stelle des Verlaufs lesbar.
describe('Hauptknopf = Handlungsfarbe in allen Modi', () => {
  it.each(MODES)('Standard (%s): Hauptknopf = Handlungsfarbe mit ihrer Knopfschrift', (mode) => {
    const t = tokens(mode, 'graphite');
    expect(t['act-btn']).toBe(t.act);
    expect(t['act-btn-fg']).toBe(t['act-fg']);
  });

  it.each(MODES.flatMap((m) => ACCENTS.map((a) => [m, a] as const)))('%s · %s: Schrift ≥ 4,5:1 in der Mitte und unten im Glanz, ≥ 3:1 ganz oben', (mode, accent) => {
    const t = tokens(mode, accent);
    const btn = parse(t['act-btn'] ?? '');
    const stops = [...(t['act-btn-glanz'] ?? '').matchAll(/oklch\(1 0 0 \/ ([\d.]+)\)/g)].map((m) => Number(m[1]));
    expect(stops.length).toBeGreaterThanOrEqual(2);
    // Weich auslaufend: von oben nach unten nur abnehmend, unten ohne Rest (keine sichtbare Kante).
    expect([...stops].sort((a, b) => b - a)).toEqual(stops);
    expect(stops.at(-1)).toBe(0);
    const at = (a: number): number => on(t['act-btn-fg'] ?? '', over([255, 255, 255, a], btn));
    expect(at(stops[0]!)).toBeGreaterThanOrEqual(3);
    // Die Schrift steht in der Mitte des Knopfs: dort gilt der mittlere Halt (drei Halte) bzw. die Mitte zwischen beiden (zwei Halte).
    expect(at(stops.length > 2 ? stops[1]! : (stops[0]! + stops[1]!) / 2)).toBeGreaterThanOrEqual(4.5);
    expect(at(0)).toBeGreaterThanOrEqual(4.5);
  });
});
