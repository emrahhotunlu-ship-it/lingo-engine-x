import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Architektur-Wächter des Wörter-Moduls (docs/umbau/vokabeln/plan.md §2.1, nach dem Vorbild tests/unit/read/isolation.test.ts):
//  1. Im Modul importiert nur `shared.ts` aus dem Rest der App, und nur aus der Erlaubnisliste. Kein Import aus src/domain/srs.
//  2. Von außen sind nur `api` und `registry` erreichbar (Ausnahmen: scripts/vocab/**, tests/unit/vocab/**).
//  3. Gegenproben: absichtliche Fremdimporte schlagen an (hier und in der ESLint-Konfiguration).
//  4. Schreibgrenze: `vlog/` und `vmod/` schreibt nur das Modul; neue Schreiber nach `vocab/`/`chunk/` außerhalb der Erlaubnisliste fallen auf.

const ROOT = join(import.meta.dirname, '../../..');
const MODULE = 'src/modules/vocab';
const SHARED = `${MODULE}/shared.ts`;
const SHARED_UI = `${MODULE}/sharedUi.ts`;
const PROMPT_REGISTRY = 'src/prompts/registry.ts';
const BRIDGE_PROMPT = 'src/prompts/applyBridge.ts';

const ALLOWED_SHARED: RegExp[] = [/^src\/domain\/date$/, /^src\/domain\/text\/british$/, /^src\/domain\/text\/lemma$/, /^src\/domain\/text\/drillSentence$/, /^src\/data\/writer$/, /^src\/platform\/diagnostics$/, /^src\/prompts\/(common|types|tolerant|fixedGate)$/, /^src\/domain\/lang\/detect$/, /^src\/content\/falseFriends$/, /^src\/content\/atlas\/atlas\.json\?raw$/, /^src\/content\/col\/charge1\.json$/, /^src\/content\/wt\/(bsl|alltag-index|alltag-koepfe)\.json$/, /^src\/domain\/plan\/dayMinutes$/, /^src\/domain\/progress\/settings$/];
// V3 Schritt 2b-2: zweite Tür nur für die Oberfläche (Lernkarte, Band, Runde); nie von registry.ts/api.ts statisch erreichbar.
const ALLOWED_SHARED_UI: RegExp[] = [
  /^src\/app\/(registry|nav|clock)$/,
  /^src\/i18n$/,
  // UX-Neuanfang D (02.11.2026): Claude-Hilfe bei falscher Antwort in der Lernkarte, und ob die Hilfe offen war (zählt als Hilfe).
  /^src\/ui\/exercise\/TutorButton$/,
  // Emrah 28.12.2026: „Frag Claude“ auf der Lernkarte eines neuen Worts.
  /^src\/ui\/exercise\/ClaudeAskBox$/,
  // Live-Kommentar 24.11.2026: Satz auf Deutsch in der Rückmeldung (auf Tipp über das KI-Tor, nichts gespeichert).
  /^src\/ui\/exercise\/SentenceDe$/,
  // Emrah 29.12.2026: „Nach der Antwort vorlesen“ im Menü „…“.
  /^src\/ui\/exercise\/bandStore$/,
  /^src\/features\/companion\/store$/,
  // Politur P1 (13.11.2026): „Erweitert“ in Einstellungen › Wörter (`Disclosure`).
  // Design-Prüfung 23.12.2026: Wörter mit Bindestrich brechen nie mitten im Wort um (`keepHyphens`).
  /^src\/ui\/(exercise|ActionBar|Button|Skeleton|Toast|Icon|Segmented|GradeButtons|Switch|Disclosure|keepHyphens)$/,
  /^src\/engine\/(EnglishText|Choices|KineticGap|HiddenInput|MicButton|useHotkeys|usePrefetchSpeech|SpeakButton|wordTap)$/,
  /^src\/domain\/answer\/mask$/,
  // Großpaket B3 (03.11.2026): Reiter Wörter im neuen Aussehen.
  /^src\/ui\/v$/,
  /^src\/domain\/lexicon\/(dict|pron)$/,
  /^src\/data(\/live|\/reads)?$/,
  /^src\/platform\/(capabilities|storage|speech|sound|input)$/,
];
const ALLOWED_PACKAGES = new Set(['zod', 'ts-fsrs', 'react', 'react/jsx-runtime']);
const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

const importsOf = (text: string): string[] => [...text.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3] ?? '').filter(Boolean);
const resolveImport = (fromRel: string, spec: string): string | null =>
  spec.startsWith('.') ? posix.normalize(posix.join(posix.dirname(fromRel), spec)).replace(/\.(tsx?|jsx?)$/, '') : null;

export function moduleViolation(fileRel: string, spec: string): string | null {
  const target = resolveImport(fileRel, spec);
  if (target === null) return ALLOWED_PACKAGES.has(spec) ? null : `Paket "${spec}" ist im Modul nicht erlaubt`;
  if (fileRel === SHARED || fileRel === SHARED_UI) {
    if (target.startsWith(`${MODULE}/`)) return null;
    const list = fileRel === SHARED ? ALLOWED_SHARED : ALLOWED_SHARED_UI;
    return list.some((re) => re.test(target)) ? null : `${posix.basename(fileRel)} importiert "${target}" (nicht in der Erlaubnisliste)`;
  }
  if (!target.startsWith(`${MODULE}/`)) return `"${spec}" verlässt das Modul; Fremdes nur über shared.ts bzw. sharedUi.ts`;
  return null;
}

export function outsideViolation(fileRel: string, spec: string): string | null {
  const target = resolveImport(fileRel, spec);
  if (target === null || !(target === MODULE || target.startsWith(`${MODULE}/`))) return null;
  if (target === `${MODULE}/api` || target === `${MODULE}/registry`) return null;
  // Großpaket A Schritt 5: dritte Tür nur für die Vorlagen-Liste (src/prompts/registry.ts lädt die App nicht; registry.ts liegt in der Einstiegsdatei).
  // Großpaket P, P4: dazu die Vorlage apply-bridge@1 (Brücken-Sätze), die die Urteilsregeln je Zielwort wiederverwendet statt sie abzuschreiben.
  if (target === `${MODULE}/prompts` && (fileRel === PROMPT_REGISTRY || fileRel === BRIDGE_PROMPT)) return null;
  return `"${spec}" greift an den Türen des Wörter-Moduls vorbei`;
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
const rel = (p: string): string => relative(ROOT, p).replaceAll('\\', '/');
const moduleFiles = files(join(ROOT, MODULE)).map((p) => ({ rel: rel(p), text: readFileSync(p, 'utf8') }));
const appFiles = files(join(ROOT, 'src'))
  .map((p) => ({ rel: rel(p), text: readFileSync(p, 'utf8') }))
  .filter((f) => !f.rel.startsWith(`${MODULE}/`));

describe('Wörter-Modul: Isolation', () => {
  it('Türen vorhanden, höchstens zwei Ebenen tief', () => {
    const names = moduleFiles.map((f) => f.rel.slice(MODULE.length + 1));
    for (const must of ['api.ts', 'registry.ts', 'shared.ts', 'sharedUi.ts']) expect(names).toContain(must);
    for (const n of names) expect(n.split('/').length, n).toBeLessThanOrEqual(2);
  });

  it('sharedUi.ts reicht nur durch (keine eigene Logik)', () => {
    const text = moduleFiles.find((f) => f.rel === SHARED_UI)!.text;
    const code = text.split('\n').filter((l) => l.trim() && !l.trim().startsWith('//'));
    for (const l of code) expect(l, l).toMatch(/^export (type )?\{[^}]*\} from '[^']+';$/);
  });

  it('Importkreis: von registry.ts und api.ts ist die Oberfläche (sharedUi, ui/) statisch nie erreichbar', () => {
    const byRel = new Map(moduleFiles.map((f) => [f.rel.replace(/\.tsx?$/, ''), f.text]));
    for (const door of ['registry', 'api']) {
      const seen = new Set<string>();
      const stack = [`${MODULE}/${door}`];
      while (stack.length) {
        const cur = stack.pop()!;
        if (seen.has(cur)) continue;
        seen.add(cur);
        const text = byRel.get(cur);
        if (!text) continue;
        // nur statische Importe (`import()` ist erlaubt und wird nicht verfolgt)
        for (const m of text.matchAll(/^(?:import|export)\s+(?:type\s+)?[^;]*?from\s*'([^']+)'/gm)) {
          const t = resolveImport(`${cur}.ts`, m[1]!);
          if (t && t.startsWith(`${MODULE}/`)) stack.push(t);
        }
      }
      const ui = [...seen].filter((r) => r === `${MODULE}/sharedUi` || r.startsWith(`${MODULE}/ui/`));
      expect(ui, door).toEqual([]);
    }
  });

  it('im Modul: Fremdes nur über shared.ts aus der Erlaubnisliste; kein domain/srs', () => {
    const bad = moduleFiles.flatMap((f) => importsOf(f.text).map((s) => moduleViolation(f.rel, s)).filter(Boolean).map((v) => `${f.rel}: ${v}`));
    expect(bad).toEqual([]);
    expect(moduleFiles.filter((f) => /domain\/srs/.test(importsOf(f.text).join(' '))).map((f) => f.rel)).toEqual([]);
  });

  it('außerhalb: nur api und registry; die Berührungsliste ist abgezählt', () => {
    const bad = appFiles.flatMap((f) => importsOf(f.text).map((s) => outsideViolation(f.rel, s)).filter(Boolean).map((v) => `${f.rel}: ${v}`));
    expect(bad).toEqual([]);
    const touching = appFiles.filter((f) => importsOf(f.text).some((s) => (resolveImport(f.rel, s) ?? '').startsWith(MODULE))).map((f) => f.rel);
    // V1: nur die Datenschicht (Schemas für COLLECTIONS). V3 Schritt 1: Zählung (reads) und Sicherung (snapshot) der trägen Sammlung vlog über registry.
    // Heute, Wort-Popup, C1-Aufgaben docken ab V3 an.
    // V3 Schritt 2b-2: der Bereich Wortschatz bindet den Lernbildschirm über api.loadScreens() (nachgeladen) an.
    // Großpaket A Schritt 5: die Vorlagen-Liste (src/prompts/registry.ts) über die dritte Tür modules/vocab/prompts.
    // V3 Schritt 4b: Heute fragt den Schalter (vocabModuleOn) und die Minuten (vocabCfg) über api ab; Block-Namen (learn/ui) fragen den Schalter; unit/labels seit UX-Neuanfang nicht mehr (Block 1 heißt immer „Wörter“).
    // Großpaket A S6: Fortschritt › Wörter (Slot vmod mit api.loadOverview; alte Behaltens-Karte und alte Einstellung „neue Wörter“ fragen den Schalter).
    // 02.11.2026 Wörter-App von selbst an: autoSwitch (api.loadAutoSwitch) und der neue Wörter-Reiter VocabHome (api.loadOverview).
    // Großpaket B2 (alte Wege abklemmen): „Üben“-Ziele (actionRoute), Wörter-Pflicht ohne Tageseinheit (learn/flow) und die freiwilligen Zeilen
    // auf Heute (ExtraRow: Schalter und api.countMistakes) fragen den Schalter.
    // Kurzer Tag (2A, 04.11.2026): today/shortDay verkleinert den Wörter-Plan über api.shrinkToday.
    // Ladezeiten (Emrah 04.11.2026): app/prefetch lädt die Teil-Dateien der Wörter-Bildschirme im Leerlauf vor (api.load*).
    // F2 (05.11.2026): c1x-Wortbuchung (lexWrite) und Anwenden melden Belege über api.reportEvidence.
    // Anwenden meldet bestätigte Zielwörter über api.reportEvidence (Tür in modules/apply/sharedUi).
    // K11 (04.11.2026): today/wordsDay zählt die Wörter von heute aus dem eingefrorenen Plan (api.loadWordsDayPlan, api.wordsDayCount).
    expect(touching.sort()).toEqual([
      'src/app/prefetch.ts',
      'src/areas/wortschatz.tsx',
      'src/data/paths.ts',
      'src/data/reads.ts',
      'src/data/snapshot.ts',
      'src/data/writer.ts',
      'src/features/c1x/lexWrite.ts',
      'src/features/learn/flow.ts',
      'src/features/learn/ui.tsx',
      // Mehrere Bedeutungen (30.11.2026): neue Wörter aus Wort-Fenster und Übersetzer fragen über api.addWordSenses nach weiteren Bedeutungen.
      'src/features/lookup/store.ts',
      // Paket O6: „Mein Stand“ fragt den Schalter und liest den Verlauf über die Pfad-Helfer der registry.
      'src/features/progress/ProgressScreen.tsx',
      'src/features/progress/WordsSegment.tsx',
      'src/features/progress/actionRoute.ts',
      'src/features/progress/stand/useWordStand.ts',
      'src/features/settings/LearningSection.tsx',
      'src/features/today/ExtraRow.tsx',
      'src/features/today/TodayScreen.tsx',
      'src/features/today/shortDay.ts',
      'src/features/today/state.ts',
      'src/features/today/store.ts',
      'src/features/today/wordsDay.ts',
      'src/features/vocab/autoSwitch.ts',
      'src/features/vocab/hub/VocabHome.tsx',
      // Mehrere Bedeutungen (30.11.2026): eigenes Wort fragt über api.addWordSenses nach weiteren Bedeutungen.
      'src/features/vocab/list/actions.ts',
      'src/features/vocab/vmod.slot.tsx',
      // Claude-Anschluss des Moduls (nur Typ aus api), vorher in areas/wortschatz.tsx; jetzt auch für die Bedeutungen beim Speichern.
      'src/features/vocab/vocabAi.ts',
      'src/modules/apply/sharedUi.ts',
      // Wörter-Pflege (25.11.2026): erfundene Pflege-Aufträge des Entwicklungs-Adapters (Pfad über registry, nie im Produktions-Build).
      'src/platform/dev/careSample.ts',
      // Großpaket P, P4: apply-bridge@1 nutzt die Urteilsregeln je Zielwort über die Vorlagen-Tür (modules/vocab/prompts).
      'src/prompts/applyBridge.ts',
      'src/prompts/registry.ts',
    ]);
  });

  it('Gegenprobe: die Regeln erkennen Verstöße', () => {
    expect(moduleViolation(`${MODULE}/domain/planner.ts`, '../../../domain/srs/scheduler')).toMatch(/verlässt/);
    expect(moduleViolation(SHARED, '../../domain/srs/scheduler')).toMatch(/Erlaubnisliste/);
    expect(moduleViolation(`${MODULE}/domain/planner.ts`, 'framer-motion')).toMatch(/Paket/);
    expect(moduleViolation(SHARED_UI, '../../features/vocab/session')).toMatch(/Erlaubnisliste/);
    expect(moduleViolation(SHARED_UI, '../../ui/Button')).toBeNull();
    expect(moduleViolation(`${MODULE}/ui/LearnCard.tsx`, '../../../ui/Button')).toMatch(/verlässt/);
    expect(outsideViolation('src/features/today/store.ts', '../../modules/vocab/domain/planner')).toMatch(/vorbei/);
    expect(outsideViolation('src/features/today/store.ts', '../../modules/vocab/api')).toBeNull();
    expect(outsideViolation('src/features/today/store.ts', '../../modules/vocab/prompts')).toMatch(/vorbei/);
    expect(outsideViolation(PROMPT_REGISTRY, '../modules/vocab/prompts')).toBeNull();
    expect(outsideViolation(BRIDGE_PROMPT, '../modules/vocab/prompts')).toBeNull();
    expect(outsideViolation(BRIDGE_PROMPT, '../modules/vocab/prompts/common')).toMatch(/vorbei/);
  });

  it('ESLint-Konfiguration: die Sperren greifen für Modul-Dateien und Dateien außerhalb', async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const patternsFor = async (file: string): Promise<Array<{ regex: string }>> => {
      const cfg = (await eslint.calculateConfigForFile(file)) as { rules?: Record<string, unknown> };
      const rule = cfg.rules?.['no-restricted-imports'] as [unknown, { patterns?: Array<{ regex: string; importNames?: string[] }> }] | undefined;
      return (rule?.[1]?.patterns ?? []).filter((p) => !p.importNames);
    };
    const hits = (patterns: Array<{ regex: string }>, spec: string): boolean => patterns.some((p) => new RegExp(p.regex).test(spec));
    // Außerhalb (verschiedene Blöcke: allgemein, Anzeige-Dateien, Lesen-Tür): nur api und registry.
    for (const f of ['src/features/today/TodayScreen.tsx', 'src/features/vocab/session.ts', 'src/data/paths.ts', 'src/modules/read/shared.ts', 'src/domain/plan/buildPlan.ts']) {
      const pats = await patternsFor(join(ROOT, f));
      expect(hits(pats, '../../modules/vocab/domain/planner'), f).toBe(true);
      expect(hits(pats, '../../modules/vocab/api'), f).toBe(false);
      expect(hits(pats, '../modules/vocab/registry'), f).toBe(false);
    }
    const top = await patternsFor(join(ROOT, MODULE, 'api.ts'));
    expect(hits(top, '../../domain/srs/scheduler')).toBe(true);
    expect(hits(top, './shared')).toBe(false);
    const nested = await patternsFor(join(ROOT, MODULE, 'domain', 'planner.ts'));
    expect(hits(nested, '../../../domain/srs/scheduler')).toBe(true);
    expect(hits(nested, '../shared')).toBe(false);
    const shared = await patternsFor(join(ROOT, SHARED));
    expect(hits(shared, '../../domain/srs/scheduler')).toBe(true);
    expect(hits(shared, '../../domain/date')).toBe(false);
  }, 60_000);

  it('Schreibgrenze: `vlog/` und `vmod/` kommen außerhalb des Moduls nicht als Pfad vor', () => {
    // Sicherung/Import über COLLECTIONS schreibt vlog/vmod dauerhaft zurück (gewollt, kein Literal); sonst schreibt nur das Modul.
    const bad = appFiles.filter((f) => /['"`]v(log|mod)\//.test(f.text)).map((f) => f.rel);
    expect(bad).toEqual([]);
  });

  it('Schreibgrenze: wer nach vocab/ bzw. chunk/ schreibt, steht einzeln auf der Erlaubnisliste (mit Ablaufpaket); die Liste schrumpft mit', () => {
    // plan.md §2.1: alter Bereich bis V5 (Rückweg), Umstellung und Import/Export dauerhaft, Neuanlage-Wege ab V3/V5 über addLexeme.
    // Erkennung: Schreibaufruf UND Pfad-Literal `vocab/`/`chunk/` in derselben Datei. Schreiben über Pfadhelfer erkennt dieser Suchtest
    // nicht (Grenze, im Bericht V1 genannt); der Präfix-Wächter im Test-Writer kommt mit dem ersten Andocken (V3).
    const ALLOW: Record<string, 'V5' | 'V3→addLexeme' | 'V5→addLexeme' | 'dauerhaft'> = {
      'src/domain/activation/actDoc.ts': 'V5',
      'src/domain/c1pack/pack.ts': 'V3→addLexeme',
      'src/domain/migration/v1.ts': 'dauerhaft',
      'src/domain/tutor/sentenceBank.ts': 'V5',
      'src/features/lookup/store.ts': 'V3→addLexeme',
      'src/features/progress/dayJobs.ts': 'V5',
      'src/features/progress/persist.ts': 'dauerhaft',
      'src/features/speak/persist.ts': 'V5',
      'src/features/today/store.ts': 'V5',
      'src/features/tutor/explainSave.ts': 'V5',
      'src/features/vocab/atlas/add.ts': 'V5→addLexeme',
      'src/features/vocab/colCharge.ts': 'V5',
      'src/features/vocab/list/actions.ts': 'V5',
      'src/features/vocab/mnemonic.tsx': 'V5',
      'src/features/vocab/persist.ts': 'V5',
      'src/features/vocab/sentenceBank.ts': 'V5',
      'src/features/vocab/session.ts': 'V5',
      'src/features/vocab/wordCtx.ts': 'V5',
    };
    const writers = appFiles
      .filter((f) => /\b(saveCard|writer\.(set|patch|transform|createIfMissing|update)|getWriter\(\)\??\.(set|patch|transform|createIfMissing|update))\b/.test(f.text) && /[`'"](vocab|chunk)\//.test(f.text))
      .map((f) => f.rel)
      .sort();
    expect(writers).toEqual(Object.keys(ALLOW).sort());
  });

  it('Ladezeit: api.ts importiert statisch nur leichte Teile (kein Planer, kein ts-fsrs)', () => {
    const api = moduleFiles.find((f) => f.rel === `${MODULE}/api.ts`)!;
    const statics = [...api.text.matchAll(/^import\s+(type\s+)?[^;]*?from\s*'([^']+)'/gm)].filter((m) => !m[1]).map((m) => m[2]);
    expect(statics.sort()).toEqual(['./data/lex', './data/schemas', './domain/dayCount', './domain/dupes', './domain/ladder', './domain/types', './shared'].sort());
    // Auch nachgezogen (statische Importe und `export … from`, ohne `import type`): kein Planer, keine Runde, kein ts-fsrs.
    const byRel = new Map(moduleFiles.map((f) => [f.rel.replace(/\.tsx?$/, ''), f.text]));
    const seen = new Set<string>();
    const stack = [`${MODULE}/api`];
    while (stack.length) {
      const cur = stack.pop()!;
      if (seen.has(cur)) continue;
      seen.add(cur);
      const text = byRel.get(cur);
      if (!text) continue;
      for (const m of text.matchAll(/^(?:import|export)\s+(type\s+)?[^;]*?from\s*'([^']+)'/gm)) {
        if (m[1]) continue;
        const spec = m[2]!;
        if (!spec.startsWith('.')) {
          expect(spec, `${cur} zieht ${spec}`).not.toBe('ts-fsrs');
          continue;
        }
        stack.push(resolveImport(`${cur}.ts`, spec)!);
      }
    }
    for (const heavy of ['domain/planner', 'domain/tracks', 'domain/session', 'domain/day', 'data/store', 'data/migrate']) expect(seen.has(`${MODULE}/${heavy}`), heavy).toBe(false);
  });
});
