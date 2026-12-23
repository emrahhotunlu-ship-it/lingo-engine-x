import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/** Entwicklungs-Adapter und Testdaten gehören nie in den Build (Lernplattform 3.0 §10.4 P9): eine Musterkonstante für alle `src/**`-Blöcke. */
const DEV_PATTERN = {
  regex: '(^|/)(seed|platform/dev)(/|$)',
  message: 'Seed und Entwicklungs-Adapter nur in src/platform und Tests (Kap. 3.3, check:platform).',
};
const DEV_IMPORT_SYNTAX = {
  selector: "ImportExpression[source.value=/(^|\\/)(seed|platform\\/dev)(\\/|$)/]",
  message: 'Kein dynamisches import() von Seed oder Entwicklungs-Adapter (nur src/main.tsx).',
};
/**
 * Modul „Lesen“ (docs/umbau/lesen-plan.md §5): von außen sind nur `index` und `registry` erreichbar.
 * `GONE_AREAS` bleibt unverändert (das Modul heißt `modules/read`, die Sperre für `features/read` und `domain/read` gilt weiter).
 */
const READ_DOOR_PATTERN = {
  regex: '(^|/)modules/read/(?!index$|registry$)',
  message: 'Lesen-Modul: von außen nur über modules/read/index oder modules/read/registry (docs/umbau/lesen-plan.md §5.3).',
};
/**
 * Wörter-Modul (docs/umbau/vokabeln/plan.md §2.1): von außen nur über `modules/vocab/api` (Tür) und `modules/vocab/registry` (Schemas für
 * src/data/paths.ts). Wird in JEDEM `no-restricted-imports`-Block wiederholt, weil ESLint je Datei nur einen Block anwendet.
 */
const VOCAB_DOOR_PATTERN = {
  regex: '(^|/)modules/vocab/(?!api$|registry$|prompts$)',
  message: 'Wörter-Modul: von außen nur über modules/vocab/api oder modules/vocab/registry (docs/umbau/vokabeln/plan.md §2.1); modules/vocab/prompts nur aus src/prompts/registry.ts (Test).',
};
const PLATFORM_SYNTAX = [
  { selector: "MemberExpression[property.name='claude']", message: 'claude.use nur in src/platform (Kap. 3.3).' },
  { selector: "Identifier[name='localStorage']", message: 'localStorage nur über src/platform/storage.ts.' },
  DEV_IMPORT_SYNTAX,
  { selector: "Identifier[name='sessionStorage']", message: 'sessionStorage nur über src/platform/storage.ts.' },
  { selector: "CallExpression[callee.property.name='matchMedia'][arguments.0.value=/^\\(\\s*(any-)?pointer/]", message: 'Eingabeprofil nur über src/platform/input.ts (Lernplattform 2.0 §4.1).' },
  { selector: "Literal[value=/(^|[\\s\"'`])text-\\[/]", message: 'Keine freien Schriftgrößen (text-[…]); Schriftstufen aus den Tokens (Lernplattform 2.0 §7).' },
  { selector: 'TemplateElement[value.raw=/(^|[\\s])text-\\[/]', message: 'Keine freien Schriftgrößen (text-[…]); Schriftstufen aus den Tokens (Lernplattform 2.0 §7).' },
];
const LAYOUT_SYNTAX = [
  { selector: 'JSXAttribute[name.name=/^(layout|layoutId)$/]', message: 'Keine Layout-Animationen (layout/layoutId) – nur Deckkraft/Verschieben (leistung.md §4 Nr. 8).' },
];
const STORE_SYNTAX = [
  {
    selector: 'CallExpression[callee.name=/^(useLive|usePending|useNav|useSettings|useToday|useSession)$/][arguments.length=0]',
    message: 'Store-Hooks nur mit Selektor (leistung.md §4 Nr. 7), z. B. useNav((s) => s.go).',
  },
];
/** Dauerhaft erlaubte Layout-Animationen (architektur.md §3.3). */
// Reiterleiste: gleitende Pille per `layoutId` (Lernplattform 3.0 P54, wie im Umschalter).
const LAYOUT_OK = ['src/ui/Segmented.tsx', 'src/ui/Switch.tsx', 'src/ui/Sheet.tsx', 'src/engine/Tiles.tsx', 'src/app/shell/TabBar.tsx'];
/** Befristet: Listen-Flüge der Besitzer-Pakete (P3 Wortliste, P4 Entdecken, P5 Szenen/Bausteine). */
const LAYOUT_TEMP = ['src/features/vocab/list/VocabScreen.tsx', 'src/features/speak/SceneCard.tsx'];
/** Befristet: `useToday()`/`usePending()` ohne Selektor (P1 stellt um). */
const STORE_TEMP = [
  'src/features/today/state.ts',
  'src/features/today/TodayScreen.tsx',
  'src/features/learn/ui.tsx',
  'src/areas/heute.tsx',
  'src/areas/wortschatz.tsx',
];

/** Ordner der Bereiche, die der Umbau „Fokus Wörter und Grammatik“ gelöscht hat (Entfernungs-Audit, tests/unit/removalAudit.test.ts). */
const GONE_AREAS = 'input|read|listen|discover|write|business|pron|inbox|fluency|meeting|tones|say|compare';
/** Rechenbausteine, die Anzeige-Dateien nicht selbst importieren (P5 S1-ZAHL; tests/unit/archGuards.test.ts nennt dieselbe Liste). */
const SCREEN_NUMBER_NAMES = ['minutesLeft', 'dutyMinutes', 'dutyChannelMinutes', 'dutyFills', 'newQuotaLeft', 'topicP'];
/**
 * P5 S1-ZAHL (Nacharbeit): Erlaubnisliste statt Sperrliste. Die Namen aus `SCREEN_NUMBER_NAMES` dürfen nur in `src/domain/**` und in diesen
 * Lernlogik-Dateien importiert werden; überall sonst in `src/**` sperrt `SCREEN_NUMBER_PATTERN`. `tests/unit/archGuards.test.ts` prüft dasselbe
 * zusätzlich mit `import * as`, `export … from` und dynamischem `import()`, die ESLint nicht vollständig sieht.
 */
const SCREEN_NUMBER_OK = [
  'src/features/grammar/GrammarItem.tsx',
  'src/features/c1x/useC1Item.ts',
  'src/features/c1x/resolve.ts',
  'src/features/drills/session.ts',
  'src/features/grammar/generate.ts',
  'src/features/today/store.ts',
  'src/features/vocab/session.ts',
];
const SCREEN_NUMBER_PATTERN = {
  regex: '(^|/)domain/', // Herkunft aller Namen; ein Weiterreichen über die Lernlogik-Dateien sperrt archGuards.test.ts
  importNames: SCREEN_NUMBER_NAMES,
  message: 'Anzeige-Zahlen nur über domain/metrics (todaySummary, ringFills, newQuotaToday, topicShown; P5 S1-ZAHL). Erlaubt nur in src/domain und den Lernlogik-Dateien (SCREEN_NUMBER_OK).',
};
/** Rohe Zählfunktionen, die Anzeige-Dateien nicht selbst rufen: dafür gibt es `metrics` (errorsDueByTopic, doneDay, overdueUnits, wrongToday …). */
const DISPLAY_RAW_NAMES = ['dueErrors', 'cardStats', 'fixedStats', 'truthParts', 'newMilestones', 'topicsFest'];
const DISPLAY_RAW_PATTERN = {
  regex: '(^|/)domain/',
  importNames: DISPLAY_RAW_NAMES,
  message: 'Anzeige-Dateien rechnen keine Zahl selbst: errorsDueByTopic, doneDay, overdueUnits, wrongToday … aus domain/metrics (P5 S1-ZAHL).',
};
/** Anzeige-Dateien (P5 S1-ZAHL §5.2, Nacharbeit: dazu ganz „Heute“ außer Zustand/Laden, Grammatik-Lernweg und die Lern-Bausteine). */
const DISPLAY_FILES = [
  'src/features/**/*Screen.tsx',
  'src/features/progress/**/*.{ts,tsx}',
  'src/features/vocab/hub/**/*.{ts,tsx}',
  'src/ui/**/*.{ts,tsx}',
  'src/features/today/**/*.{ts,tsx}',
  'src/features/grammar/PathList.tsx',
  'src/features/learn/ui.tsx',
];
const GONE_PATTERN = { regex: `/(features|domain)/(${GONE_AREAS})(/|$)`, message: 'Dieser Bereich wurde im Umbau „Fokus Wörter und Grammatik“ gelöscht (docs/umbau/gesamtkonzept.md Kap. 6).' };
const CARDS_PATTERN = { regex: '(^|/)srs/cards$', importNames: ['buildTrainCards'], message: 'Karten nur über domain/metrics (eine Quelle je Zahl).' };
const STREAK_PATTERN = { regex: '(^|/)streak$', importNames: ['computeStreak'], message: 'Serie nur über domain/metrics (streak, streakWeek).' };

export default defineConfig(
  {
    // .cache/: Bau- und Testablagen (verify:fast, v86-Stand aus scripts/v86-checkout.mjs). docs/relaunch/vorschau/: eigenständige Design-Vorschau, kein App-Code.
    ignores: ['dist/**', 'tests/.runtime/**', 'node_modules/**', 'contract/**', 'test-results/**', 'playwright-report/**', '.claude/worktrees/**', '.cache/**', 'docs/relaunch/vorschau/**', 'docs/umbau/vokabeln/bilder/src/**', 'docs/umbau/offensive/preply-prototyp/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser },
    },
    rules: {
      // Kap. 3 / 12: keine leeren catch-Blöcke, kein any
      'no-empty': ['error', { allowEmptyCatch: false }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat.recommended,
  },
  {
    // Kap. 3.3: Nur /src/platform spricht mit der Artefakt-Laufzeit und dem Browser-Speicher.
    // Neubau (plan.md §4.1 WP0a Nr. 7, leistung.md §4 Nr. 7/8): keine Layout-Animationen und
    // Store-Hooks nur mit Selektor.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/platform/**'],
    rules: { 'no-restricted-syntax': ['error', ...PLATFORM_SYNTAX, ...LAYOUT_SYNTAX, ...STORE_SYNTAX] },
  },
  {
    // Erlaubte Layout-Animationen: Umschalter, Schalter, Blatt-Titel, Bausteine (architektur.md §3.3).
    // BEFRISTET (leistung.md §3 Nr. 6): Listen-Flüge, die ihre Besitzer-Pakete entfernen; der
    // Integrator streicht diese Ausnahmen am Schluss.
    files: [...LAYOUT_OK, ...LAYOUT_TEMP],
    rules: { 'no-restricted-syntax': ['error', ...PLATFORM_SYNTAX, ...STORE_SYNTAX] },
  },
  {
    // BEFRISTET: abgeleitete Heute-Daten (`useToday()`, `usePending()`) ohne Selektor, bis P1 sie
    // einmal im Store berechnet (leistung.md §3 Nr. 5, §4 Nr. 7).
    files: STORE_TEMP,
    rules: { 'no-restricted-syntax': ['error', ...PLATFORM_SYNTAX, ...LAYOUT_SYNTAX] },
  },
  {
    // src/main.tsx lädt den Entwicklungs-Adapter im Dev-Server dynamisch (toter Zweig im Build, check:platform prüft das).
    files: ['src/main.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...PLATFORM_SYNTAX.filter((r) => r !== DEV_IMPORT_SYNTAX), ...LAYOUT_SYNTAX, ...STORE_SYNTAX] },
  },
  {
    // Der Vertrag (contract/sample.d.ts, db.d.ts) verlangt Fehler als schlichte Objekte
    // `{code, message}`, nicht als Error – der Entwicklungs-Adapter bildet genau das nach.
    files: ['src/platform/dev/**/*.ts'],
    rules: {
      '@typescript-eslint/only-throw-error': 'off',
      '@typescript-eslint/prefer-promise-reject-errors': 'off',
    },
  },
  {
    // Entfernungs-Audit: Importe aus den gelöschten Bereichen sind verboten (sonst käme der Code unbemerkt zurück).
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.ts'],
    ignores: ['src/modules/read/**', 'tests/unit/read/**', 'src/modules/vocab/**', 'tests/unit/vocab/**', 'scripts/vocab/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: `/(features|domain)/(${GONE_AREAS})(/|$)`, message: 'Dieser Bereich wurde im Umbau „Fokus Wörter und Grammatik“ gelöscht (docs/umbau/gesamtkonzept.md Kap. 6).' }, READ_DOOR_PATTERN, VOCAB_DOOR_PATTERN] },
      ],
    },
  },
  {
    // Eine Quelle je Zahl (Gesamtkonzept Kap. 6, tests/unit/archGuards.test.ts): Karten und Serie nur über `domain/metrics`.
    // (Die Umstellung der alten App rechnet die alte Serie bewusst selbst.) Wiederholt das Entfernungs-Audit, weil `no-restricted-imports` je Datei nur einmal gilt.
    // Seit P5 S1-ZAHL (Nacharbeit) sperrt der Block auch die Namen aus `SCREEN_NUMBER_NAMES`; der nächste Block gibt sie für die Erlaubnisliste frei.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/domain/metrics/**', 'src/domain/migration/**', 'src/platform/**', 'src/modules/read/**', 'src/modules/vocab/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [GONE_PATTERN, CARDS_PATTERN, STREAK_PATTERN, SCREEN_NUMBER_PATTERN, DEV_PATTERN, READ_DOOR_PATTERN, VOCAB_DOOR_PATTERN] }],
    },
  },
  {
    // Erlaubnisliste (P5 S1-ZAHL, Nacharbeit): `src/domain/**` und die Lernlogik-Dateien dürfen `SCREEN_NUMBER_NAMES` importieren.
    files: ['src/domain/**/*.{ts,tsx}', ...SCREEN_NUMBER_OK],
    ignores: ['src/domain/metrics/**', 'src/domain/migration/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [GONE_PATTERN, CARDS_PATTERN, STREAK_PATTERN, DEV_PATTERN, READ_DOOR_PATTERN, VOCAB_DOOR_PATTERN] }],
    },
  },
  {
    // Dieselbe Regel für die beiden Ordner, die die Block oben auslässt (metrics, migration), mit Seed-/Adapter-Sperre.
    files: ['src/domain/metrics/**/*.{ts,tsx}', 'src/domain/migration/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [GONE_PATTERN, DEV_PATTERN, READ_DOOR_PATTERN, VOCAB_DOOR_PATTERN] }],
    },
  },
  {
    // Die Plattform-Schicht darf Seed und Entwicklungs-Adapter laden, aber keine Anzeige-Zahlen selbst rechnen (Erlaubnisliste, P5 S1-ZAHL).
    files: ['src/platform/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [GONE_PATTERN, SCREEN_NUMBER_PATTERN, READ_DOOR_PATTERN, VOCAB_DOOR_PATTERN] }],
    },
  },
  {
    // Relaunch Stufe 1 P5 S1-ZAHL (docs/relaunch/stufe1-plan.md §5.2): Anzeige-Dateien rechnen keine Zahl selbst. Restminuten, Ringfüllung,
    // Kontingent neuer Wörter, Themen-Beherrschung, fällige Fehlersätze je Thema, Abschluss-Zahlen und „heute falsch“ kommen nur aus
    // `domain/metrics`. Wiederholt alle Muster, weil `no-restricted-imports` je Datei nur einmal gilt; `today/store.ts` und `today/state.ts`
    // sind Zustand und Laden, keine Anzeige.
    files: DISPLAY_FILES,
    ignores: ['src/features/today/store.ts', 'src/features/today/state.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [GONE_PATTERN, CARDS_PATTERN, STREAK_PATTERN, SCREEN_NUMBER_PATTERN, DISPLAY_RAW_PATTERN, DEV_PATTERN, READ_DOOR_PATTERN, VOCAB_DOOR_PATTERN] }],
    },
  },
  {
    // Modul „Lesen“, Tür nach innen (docs/umbau/lesen-plan.md §5.3): Nur `shared.ts` darf aus dem Rest der App importieren.
    // Dateien auf Modulebene dürfen kein `../` verwenden, Dateien in Unterordnern höchstens einen Schritt hoch (`../shared`).
    // Jeder Block wiederholt die allgemeinen Muster, weil `no-restricted-imports` je Datei nur einmal gilt.
    files: ['src/modules/read/*.ts'],
    ignores: ['src/modules/read/shared.ts', 'src/modules/read/sharedUi.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: `/(features|domain)/(${GONE_AREAS})(/|$)`, message: 'Dieser Bereich wurde im Umbau „Fokus Wörter und Grammatik“ gelöscht (docs/umbau/gesamtkonzept.md Kap. 6).' },
            DEV_PATTERN,
            SCREEN_NUMBER_PATTERN,
            { regex: '^\\.\\./', message: 'Lesen-Modul: Importe von außen nur in modules/read/shared.ts (docs/umbau/lesen-plan.md §5.2).' },
          ],
        },
      ],
    },
  },
  {
    files: ['src/modules/read/*/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: `/(features|domain)/(${GONE_AREAS})(/|$)`, message: 'Dieser Bereich wurde im Umbau „Fokus Wörter und Grammatik“ gelöscht (docs/umbau/gesamtkonzept.md Kap. 6).' },
            DEV_PATTERN,
            SCREEN_NUMBER_PATTERN,
            { regex: '^\\.\\./\\.\\./', message: 'Lesen-Modul: höchstens ein Schritt hoch (../shared); Fremdes nur über shared.ts (docs/umbau/lesen-plan.md §5.2).' },
          ],
        },
      ],
    },
  },
  {
    // Eine Ebene tiefer (z. B. ui/reader/…, Paket L4): zwei Schritte hoch bleiben im Modul (`../../shared`), drei verlassen es.
    files: ['src/modules/read/*/*/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: `/(features|domain)/(${GONE_AREAS})(/|$)`, message: 'Dieser Bereich wurde im Umbau „Fokus Wörter und Grammatik“ gelöscht (docs/umbau/gesamtkonzept.md Kap. 6).' },
            DEV_PATTERN,
            SCREEN_NUMBER_PATTERN,
            { regex: '^\\.\\./\\.\\./\\.\\./', message: 'Lesen-Modul: höchstens zwei Schritte hoch (../../shared); Fremdes nur über shared.ts (docs/umbau/lesen-plan.md §5.2).' },
          ],
        },
      ],
    },
  },
  {
    // shared.ts ist die einzige Tür nach außen; die Erlaubnisliste prüft tests/unit/read/isolation.test.ts.
    files: ['src/modules/read/shared.ts', 'src/modules/read/sharedUi.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [GONE_PATTERN, DEV_PATTERN, SCREEN_NUMBER_PATTERN, VOCAB_DOOR_PATTERN] },
      ],
    },
  },
  {
    // Wörter-Modul, Tür nach innen (plan.md §2.1): Nur `shared.ts` importiert aus dem Rest der App. Modulebene ohne `../`, Unterordner höchstens
    // einen Schritt hoch (`../shared`). Vor allem kein Import aus src/domain/srs: das Modul ist neu, keine Reparatur am Alten.
    files: ['src/modules/vocab/*.ts'],
    ignores: ['src/modules/vocab/shared.ts', 'src/modules/vocab/sharedUi.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [GONE_PATTERN, DEV_PATTERN, SCREEN_NUMBER_PATTERN, { regex: '^\\.\\./', message: 'Wörter-Modul: Importe von außen nur in modules/vocab/shared.ts (plan.md §2.1).' }] },
      ],
    },
  },
  {
    files: ['src/modules/vocab/*/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [GONE_PATTERN, DEV_PATTERN, SCREEN_NUMBER_PATTERN, { regex: '^\\.\\./\\.\\./', message: 'Wörter-Modul: höchstens ein Schritt hoch (../shared); Fremdes nur über shared.ts (plan.md §2.1).' }] },
      ],
    },
  },
  {
    // shared.ts und sharedUi.ts (nur Oberfläche, V3) sind die Türen nach innen; die Erlaubnislisten prüft tests/unit/vocab/isolation.test.ts.
    files: ['src/modules/vocab/shared.ts', 'src/modules/vocab/sharedUi.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [GONE_PATTERN, DEV_PATTERN, SCREEN_NUMBER_PATTERN, READ_DOOR_PATTERN, { regex: '(^|/)domain/srs(/|$)', message: 'Wörter-Modul: kein Import aus domain/srs (plan.md §2.1).' }] }] },
  },
  {
    // Modul Anwenden (F3, docs/umbau/fokus2/anwenden-plan.md), Tür nach innen: nur `shared.ts` (Logik) und `sharedUi.ts` (Oberfläche) importieren aus dem Rest
    // der App; Modulebene ohne `../`, Unterordner höchstens einen Schritt hoch. Die Erlaubnislisten und die Türen nach außen prüft tests/unit/apply/isolation.test.ts.
    files: ['src/modules/apply/*.ts'],
    ignores: ['src/modules/apply/shared.ts', 'src/modules/apply/sharedUi.ts', 'src/modules/apply/sharedStep.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [GONE_PATTERN, DEV_PATTERN, SCREEN_NUMBER_PATTERN, { regex: '^\\.\\./', message: 'Anwenden-Modul: Importe von außen nur in modules/apply/shared.ts bzw. sharedUi.ts.' }] },
      ],
    },
  },
  {
    files: ['src/modules/apply/*/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [GONE_PATTERN, DEV_PATTERN, SCREEN_NUMBER_PATTERN, { regex: '^\\.\\./\\.\\./', message: 'Anwenden-Modul: höchstens ein Schritt hoch (../shared, ../sharedUi); Fremdes nur über die Türen.' }] },
      ],
    },
  },
  {
    files: ['src/modules/apply/shared.ts', 'src/modules/apply/sharedUi.ts', 'src/modules/apply/sharedStep.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [GONE_PATTERN, DEV_PATTERN, SCREEN_NUMBER_PATTERN, READ_DOOR_PATTERN, VOCAB_DOOR_PATTERN] }] },
  },
  {
    // Tests und Simulation des Wörter-Moduls dürfen ins Modul hineinsehen (nicht ins Lesen-Modul, nicht in gelöschte Bereiche).
    files: ['tests/unit/vocab/**/*.ts', 'scripts/vocab/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [GONE_PATTERN, READ_DOOR_PATTERN] }] },
  },
  {
    // Tests des Moduls dürfen ins Modul hineinsehen.
    files: ['tests/unit/read/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: `/(features|domain)/(${GONE_AREAS})(/|$)`, message: 'Dieser Bereich wurde im Umbau „Fokus Wörter und Grammatik“ gelöscht (docs/umbau/gesamtkonzept.md Kap. 6).' }, VOCAB_DOOR_PATTERN] },
      ],
    },
  },
  {
    // Kein Netzzugriff aus dem Code (K-3, check:platform): `fetch` ist überall in src verboten (auch `window.fetch`, `globalThis.fetch`).
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Kein fetch (Artefakt-Regel, Kap. 3.1); gepackte Inhalte über src/content/store.' }],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'fetch', message: 'Kein fetch (Artefakt-Regel, Kap. 3.1).' },
        { object: 'globalThis', property: 'fetch', message: 'Kein fetch (Artefakt-Regel, Kap. 3.1).' },
        { object: 'self', property: 'fetch', message: 'Kein fetch (Artefakt-Regel, Kap. 3.1).' },
      ],
    },
  },
  {
    // Neue Stimme (Emrah 09.11.2026, docs/entscheidungen.md): nur der Lader des eigenen Stimmen-Pakets liest Dateien des Artefakts
    // (voice-manifest.json, voice-pNN.txt) und beantwortet die Anfragen der Sprach-KI-Bibliothek aus dem Paket – nie von außen.
    files: ['src/platform/voice/engine.ts'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  {
    files: ['scripts/**/*.mjs', 'eslint.config.js'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: { ...globals.node },
    },
    // Kommandozeilen-Skripte melden ihr Ergebnis auf der Konsole.
    rules: { ...tseslint.configs.disableTypeChecked.rules, 'no-console': 'off' },
  },
  {
    files: ['tests/**/*.ts', '*.config.ts'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
);
