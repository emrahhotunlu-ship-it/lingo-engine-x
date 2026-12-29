#!/usr/bin/env node
// Verzeichnis der Alltagswörter neu schreiben (src/content/wt/alltag-index.json): je Portion Bereich von `r` und Anzahl je Niveau.
// Dazu alle Stichwörter kurz (alltag-koepfe.json: [r, w, p, d, lvl]) für die Karte „Alltagswörter“: schon Gekonntes zählt auch aus späteren Portionen.
// Nach jeder neuen oder geänderten Portion ausführen: `node scripts/alltag-index.mjs`. tests/unit/vocab/alltag.test.ts prüft, dass es stimmt.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, '../src/content/wt');
const heads = [];
const files = readdirSync(dir)
  .filter((n) => /^alltag(-\d+)?\.json$/.test(n))
  .map((n) => {
    const { items } = JSON.parse(readFileSync(join(dir, n), 'utf8'));
    const rs = items.map((e) => e.r);
    const n3 = { A2: 0, B1: 0, B2: 0 };
    for (const e of items) {
      n3[e.lvl]++;
      heads.push([e.r, e.w, e.p, e.also ? `${e.d}, ${e.also}` : e.d, e.lvl]);
    }
    return { f: n.replace(/\.json$/, ''), from: Math.min(...rs), to: Math.max(...rs), n: n3 };
  })
  .sort((a, b) => a.from - b.from);
writeFileSync(join(dir, 'alltag-index.json'), `${JSON.stringify({ v: 1, files }, null, 1)}\n`);
heads.sort((a, b) => a[0] - b[0]);
writeFileSync(join(dir, 'alltag-koepfe.json'), `[\n${heads.map((h) => JSON.stringify(h)).join(',\n')}\n]\n`);
console.log(files.map((x) => `${x.f}: ${x.from}–${x.to} · A2 ${x.n.A2} · B1 ${x.n.B1} · B2 ${x.n.B2}`).join('\n'));
