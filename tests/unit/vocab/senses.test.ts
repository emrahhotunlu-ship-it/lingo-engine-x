import { describe, expect, it } from 'vitest';
import { createWriter } from '../../../src/data/writer';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import { lexOf } from '../../../src/modules/vocab/data/lex';
import { Catalog, type Item } from '../../../src/modules/vocab/domain/catalog';
import { buildDayPlan } from '../../../src/modules/vocab/domain/day';
import { emptyLex, FLAG } from '../../../src/modules/vocab/domain/planner';
import { acceptSenses, mainOf, matchCard, senseChoice, senseGroup, senseNo, sensePath, senseSits, senseSlot, siblingDoc, waits, SENSE_EVERY } from '../../../src/modules/vocab/domain/senses';
import { DEFAULT_CFG, type Lex } from '../../../src/modules/vocab/domain/types';
import { evaluate } from '../../../src/modules/vocab/domain/flow';
import { whyOf } from '../../../src/modules/vocab/domain/band';
import { SENSES_EXAMPLE, wordSenses } from '../../../src/modules/vocab/prompts/senses';
import { fillSenses } from '../../../src/modules/vocab/ui/senses';
import { LearnRun } from '../../../src/modules/vocab/ui/learnRun';
import type { VocabAi } from '../../../src/modules/vocab/aiPort';
import type { CheckDict } from '../../../src/modules/vocab/domain/check';
import { wordSensesReply } from '../../../src/platform/dev/canned/vocab';
import { TEMPLATES } from '../../../src/prompts/registry';

// Mehrere Bedeutungen je Wort (Emrah 30.11.2026, docs/umbau/vokabeln/bedeutungen.md): S1 Kennung und Gruppe, S2 nacheinander, S3 Prüfung und
// Anlegen beim Hinzufügen, S4 Übung „Welche Bedeutung ist hier gemeint?“. Nur erfundene Daten.

type Doc = Record<string, unknown>;
const T0 = Date.parse('2026-11-30T18:00:00Z');
const D = 86_400_000;
const DAY = '2026-11-30';
const dict: CheckDict = { isWord: () => false, misspell: new Map(), confusable: new Map(), toUS: (w) => w };
const PROFILE: Doc = { vcfg: { min: 15, ret: 0.9, mod: 1 } };
const SCHEMA: Doc = { vocabModule: { v: 1, t: 1, state: 'done' } };

/** Eingeführtes Lexem mit Stufe `lv`, Stabilität `s`, Verstehen fällig (`uDue`), Benutzen später. */
function learnt(lv: number, s: number, o: { uDue?: number; bDue?: number; uN?: number; sense?: string | null } = {}): Lex {
  const tr = (due: number) => ({ due, s, d: 4, st: 2, reps: 4, lapses: 0, last: T0 - 10 * D, sd: 5, ls: 0 });
  return {
    ...emptyLex('w', 'core', T0 - 30 * D),
    lv,
    intro: '2026-11-01',
    u: tr(o.uDue ?? T0 + 20 * D),
    b: tr(o.bDue ?? T0 + 20 * D),
    sense: o.sense ?? null,
    sn: [['a', '2026-11-20']],
    fq: { l: 'gap', c: 0, h: { meaning: [o.uN ?? 0, o.uN ?? 0] }, nb: 0, ak: null, ew: [] },
  };
}
const fresh = (sense: string | null = null): Lex => ({ ...emptyLex('w', 'core', T0 - D), sense });
const card = { head: 'appeal', pv: false, de: 'Berufung', pos: 'noun', ex: 'The court rejected the appeal last week.' };
const cannedRaw = (word = 'appeal', de = 'Berufung'): unknown => JSON.parse(wordSensesReply(`Word: ${word}\nCard part of speech: noun\nCard meaning (German): ${de}\nCard sentence: x`));

describe('S1 Kennung und Gruppe', () => {
  it('Pfad, Nummer und Hauptkarte', () => {
    expect(sensePath('vocab/appeal', 1)).toBe('vocab/appeal');
    expect(sensePath('vocab/appeal', 2)).toBe('vocab/appeal~2');
    expect(senseNo('vocab/appeal~3')).toBe(3);
    expect(senseNo('vocab/appeal')).toBe(1);
    expect(mainOf('vocab/appeal~2', null)).toBe('vocab/appeal');
    expect(mainOf('vocab/x~2', { sense: 'vocab/appeal' })).toBe('vocab/appeal');
  });

  it('Gruppe: Hauptkarte + Geschwister nach Nummer; ausgeblendete, Doppel und fremde Wörter fallen weg', () => {
    const docs = new Map<string, Doc>([
      ['vocab/appeal~2', { word: 'appeal', de: 'Reiz', lex: fresh('vocab/appeal'), sw: 'vocab/appeal' }],
      ['vocab/appeal', { word: 'appeal', de: 'Berufung', lex: learnt(4, 9) }],
      ['vocab/appeal~3', { word: 'appeal', de: 'Appell', hidden: true, lex: fresh('vocab/appeal') }],
      ['vocab/appealing', { word: 'appealing', de: 'reizvoll', lex: learnt(2, 1) }],
    ]);
    const g = senseGroup('vocab/appeal~2', docs, (d) => lexOf(d));
    expect(g.map((m) => [m.path, m.de, m.wait])).toEqual([
      ['vocab/appeal', 'Berufung', null],
      ['vocab/appeal~2', 'Reiz', 'vocab/appeal'],
    ]);
  });
});

describe('S2 nacheinander', () => {
  it('„sitzt“ = eingeführt und Stufe ≥ 4 oder Stabilität ≥ 7 Tage (Stufe 3 vom Einführungstag reicht nicht)', () => {
    expect(senseSits(fresh())).toBe(false);
    expect(senseSits(learnt(3, 2))).toBe(false);
    expect(senseSits(learnt(4, 2))).toBe(true);
    expect(senseSits(learnt(3, 7))).toBe(true);
    expect(waits(fresh('vocab/appeal'), learnt(3, 2))).toBe(true);
    expect(waits(fresh('vocab/appeal'), learnt(4, 2))).toBe(false);
    expect(waits(fresh('vocab/appeal'), null)).toBe(false);
    expect(waits(learnt(3, 2, { sense: 'vocab/appeal' }), learnt(3, 2))).toBe(false);
  });

  it('Katalog: wartende Bedeutung (auch in der Kette) ist kein neues Wort des Tages; fehlt die vorige, wartet sie nicht', () => {
    const items: Item[] = [
      { path: 'vocab/appeal', lex: learnt(3, 2), order: 1 },
      { path: 'vocab/appeal~2', lex: fresh('vocab/appeal'), order: 2, sw: 'vocab/appeal' },
      { path: 'vocab/appeal~3', lex: fresh('vocab/appeal'), order: 3, sw: 'vocab/appeal~2' },
      { path: 'vocab/scope', lex: fresh(), order: 4 },
    ];
    const cat = new Catalog(items);
    expect([...cat.waiting.keys()]).toEqual(['vocab/appeal~2', 'vocab/appeal~3']);
    expect(cat.get('vocab/appeal~2')).toBeUndefined();
    const { plan } = buildDayPlan(cat, T0, { ...DEFAULT_CFG, newPerDay: 5 }, {});
    expect(plan.plan.filter((e) => e[1] === 'n').map((e) => e[0])).toEqual(['vocab/scope']);
    expect(plan.fresh).toBe(1);
    // Die erste Bedeutung sitzt: die zweite darf kommen, die dritte wartet weiter (auf die zweite).
    const cat2 = new Catalog(items.map((it) => (it.path === 'vocab/appeal' ? { ...it, lex: learnt(4, 9) } : it)));
    expect([...cat2.waiting.keys()]).toEqual(['vocab/appeal~3']);
    const plan2 = buildDayPlan(cat2, T0, { ...DEFAULT_CFG, newPerDay: 5 }, {}).plan;
    expect(plan2.plan.filter((e) => e[1] === 'n').map((e) => e[0])).toContain('vocab/appeal~2');
    // Hauptkarte pausiert (nicht im Bestand): nichts hängt fest.
    expect(new Catalog(items.filter((it) => it.path !== 'vocab/appeal')).waiting.has('vocab/appeal~2')).toBe(false);
  });
});

describe('S3 Prüfung word-senses@1', () => {
  it('Vorlage registriert: Stufe default, nie Cache, Hintergrund-Budget; Prompt enthält Wort, Karte und Satz', () => {
    expect(TEMPLATES).toContain(wordSenses);
    expect(wordSenses.tier).toBe('default');
    expect(wordSenses.cache).toBe(false);
    expect(wordSenses.budget?.bgPerDay).toBeGreaterThan(0);
    const p = wordSenses.build({ word: 'appeal', pos: 'noun', de: 'Berufung', ex: 'The court rejected the appeal.', ctx: 'IT sales' });
    expect(p).toContain('Word: appeal');
    expect(p).toContain('Card meaning (German): Berufung');
    expect(p).toContain('Learner work context: IT sales');
  });

  it('Beispielantwort (charge, nicht das Testwort appeal): Kopf und Wortpartner bestehen, ihre Sätze gelten als abgeschrieben', () => {
    const charge = { head: 'charge', pv: false, de: 'Gebühr', pos: 'noun', ex: 'The hotel added a cleaning charge to our bill.' };
    const raw = JSON.parse(SENSES_EXAMPLE) as { senses: { col: unknown[] }[] };
    const a = acceptSenses(raw, charge, T0);
    expect(a.senses).toEqual([]);
    expect(a.rejected.filter((r) => r === 'copy')).toHaveLength(4);
    expect(a.rejected).not.toContain('def');
    // Ohne die Abschrift-Sperre bestünde das Beispiel ganz: zwei Bedeutungen, je 2 Wortpartner, Hinweiswort und Muster.
    const fresh2 = [
      [
        { en: 'Our bank takes a monthly charge for each business card we order.', de: 'Unsere Bank verlangt eine monatliche Gebühr für jede Firmenkarte, die wir bestellen.', sit: 'finance', cue: 'bank' },
        { en: 'Shipping costs nothing, yet the hotel lists a charge for parking.', de: 'Der Versand kostet nichts, doch das Hotel verlangt eine Gebühr fürs Parken.', sit: 'travel', cue: 'hotel' },
      ],
      [
        { en: 'Local police filed a charge of theft against two young men.', de: 'Die örtliche Polizei erhob gegen zwei junge Männer Anklage wegen Diebstahls.', sit: 'news', cue: 'police' },
        { en: 'His lawyer says the charge will not hold up in court.', de: 'Sein Anwalt sagt, die Anklage wird vor Gericht nicht standhalten.', sit: 'news', cue: 'court' },
      ],
    ];
    const ex2 = JSON.parse(SENSES_EXAMPLE) as { senses: Record<string, unknown>[] };
    ex2.senses.forEach((x, i) => (x.sents = fresh2[i]));
    const own = acceptSenses(ex2, charge, T0);
    expect(own.senses.map((x) => [x.de, x.col.length, x.pat])).toEqual([
      ['Gebühr, Kosten', 2, 'a charge for sth'],
      ['Anklage, Vorwurf', 2, 'a charge of sth'],
    ]);
    expect(own.senses[1]!.sents.map((x) => x.cue)).toEqual(['police', 'court']);
    expect(own.card).toBe(0);
  });

  it('cardConflict: der Kartensatz passt zu keiner Bedeutung → keine Zuordnung (keine Geschwister)', () => {
    const raw = { ...(cannedRaw() as object), card: null, cardConflict: 'The card uses a rare meaning.' };
    const a = acceptSenses(raw, card, T0);
    expect(a.conflict).toBe('The card uses a rare meaning.');
    expect(matchCard(a, card)).toBeNull();
  });

  it('Testantwort: zwei Bedeutungen mit Sätzen (Wort enthalten, Übersetzung trägt die Bedeutung) und Wortpartnern; Karte = erste', () => {
    const a = acceptSenses(cannedRaw(), card, T0);
    expect(a.senses.map((s) => s.de)).toEqual(['Berufung', 'Anziehungskraft, Reiz']);
    expect(a.senses.every((s) => s.sents.length === 2 && s.col.length >= 1)).toBe(true);
    expect(a.senses.map((s) => s.sents[0]!.cue)).toEqual(['legal', 'freedom']);
    expect(a.card).toBe(0);
    expect(matchCard(a, card)).toBe(0);
  });

  it('nur eine Bedeutung (zzone) bzw. Mischung (zzmix) → keine Geschwister', () => {
    expect(acceptSenses(cannedRaw('zzone'), { ...card, head: 'zzone' }, T0).senses).toHaveLength(1);
    const mix = acceptSenses(cannedRaw('zzmix'), { ...card, head: 'zzmix' }, T0);
    expect(mix.senses).toHaveLength(1);
    expect(mix.rejected).toContain('mix');
  });

  it('streng je Eintrag: Satz ohne Wort, deutsche Definition, gleiche Bedeutung doppelt, mehr als drei', () => {
    const s = (de: string, en1: string, en2: string, def = 'a formal request to change a decision') => ({ pos: 'noun', de, def, sents: [{ en: en1, de: `Es geht um ${de} im Projekt heute.` }, { en: en2, de: `Wieder geht es um ${de} im Team.` }] });
    const a = acceptSenses(
      {
        card: 1,
        senses: [
          s('Berufung', 'Our lawyer prepared the appeal for the regional court this week.', 'The vendor lost the appeal because the contract was unclear.'),
          s('Berufung', 'Another appeal reached the court before the long holiday weekend.', 'The appeal took the legal team almost four months.'),
          s('Bitte', 'This sentence does not contain the word we need at all.', 'Nor does this one, which is also fairly long and plain.'),
          s('Anziehung', 'The appeal of remote work is less obvious for new hires.', 'Its appeal grew once the office moved downtown last spring.', 'eine Definition auf Deutsch, die nicht passt'),
        ],
      },
      card,
      T0,
    );
    expect(a.senses.map((x) => x.de)).toEqual(['Berufung']);
    expect(a.rejected).toEqual(expect.arrayContaining(['dup', 'sents', 'def']));
  });

  it('Zuordnung der Karte: Angabe von Claude gilt, außer die Kartenbedeutung widerspricht ihr', () => {
    const a = acceptSenses(cannedRaw(), card, T0);
    expect(matchCard({ ...a, card: 1 }, { de: 'Reiz', pos: 'noun' })).toBe(1);
    expect(matchCard({ ...a, card: 1 }, { de: 'Berufung', pos: 'noun' })).toBeNull();
    expect(matchCard({ ...a, card: null }, { de: 'Berufung', pos: 'noun' })).toBe(0);
    expect(matchCard({ ...a, card: null }, { de: 'Gesuch', pos: 'noun' })).toBeNull();
  });
});

function fakeAi(reply: (input: string) => string, o: { ready?: boolean; fail?: boolean } = {}): VocabAi & { calls: number } {
  const ai = {
    calls: 0,
    ready: () => o.ready ?? true,
    ask: () => Promise.reject(new Error('nicht benutzt')),
    bg: <V, O>(tpl: { build: (v: V) => string; schema: (v: V) => { parse: (x: unknown) => O } }, vars: V) => {
      ai.calls++;
      if (o.fail) return Promise.reject(new Error('budget'));
      return Promise.resolve(tpl.schema(vars).parse(JSON.parse(reply(tpl.build(vars)))));
    },
    fail: () => ({ kind: 'noai' as const, key: null }),
  };
  return ai as VocabAi & { calls: number };
}

describe('S3 Anlegen beim Hinzufügen (fillSenses)', () => {
  const main: Doc = { id: 'appeal', word: 'appeal', de: 'Berufung', pos: '', def: '', ex: 'The court rejected the [appeal] last week.', src: 'translate', order: 900, state: 'new', reps: 0, added: DAY };

  it('legt die zweite Bedeutung als Geschwister an (wartet auf die erste), ergänzt Wortart/Erklärung und Lexem der Hauptkarte', async () => {
    const h = createMemoryDb({ seed: { 'vocab/appeal': main } });
    const writer = createWriter(h.db);
    const ai = fakeAi(wordSensesReply);
    const r = await fillSenses({ ai, writer, path: 'vocab/appeal', paths: ['vocab/appeal'], ctx: '', nowMs: T0, mayCreate: () => true });
    expect(r).toEqual({ made: ['vocab/appeal~2'], why: 'made' });
    const d = h.dump();
    const sib = d['vocab/appeal~2']!;
    expect(sib).toMatchObject({ id: 'appeal~2', word: 'appeal', de: 'Anziehungskraft, Reiz', pos: 'noun', sw: 'vocab/appeal', state: 'new', origin: { kind: 'ai', ref: 'word-senses@1' } });
    expect(sib.ex).toMatch(/\[appeal\]/);
    expect((sib.wx as unknown[]).length).toBe(1);
    expect(lexOf(sib)).toMatchObject({ sense: 'vocab/appeal', intro: null, lv: 1 });
    expect(d['vocab/appeal']).toMatchObject({ pos: 'noun', def: 'the meaning that the saved card uses in a business setting', sns: { pv: 'word-senses@1', n: 2 } });
    expect(lexOf(d['vocab/appeal'])).toMatchObject({ sense: null, intro: null });
    // Zweiter Lauf: Geschwister schon da → nichts mehr (kein zweiter Aufruf).
    const again = await fillSenses({ ai, writer, path: 'vocab/appeal', paths: ['vocab/appeal', 'vocab/appeal~2'], ctx: '', nowMs: T0, mayCreate: () => true });
    expect(again.why).toBe('skip');
    expect(ai.calls).toBe(1);
  });

  it('ohne Claude, mit Fehler, mit einer Bedeutung oder voller Datenbank: keine Geschwister, nichts Sichtbares', async () => {
    for (const [ai, why, word] of [
      [fakeAi(wordSensesReply, { ready: false }), 'noai', 'appeal'],
      [fakeAi(wordSensesReply, { fail: true }), 'noai', 'appeal'],
      [fakeAi(wordSensesReply), 'single', 'zzone'],
    ] as const) {
      const h = createMemoryDb({ seed: { [`vocab/${word}`]: { ...main, id: word, word, ex: `The court rejected the [${word}] last week.` } } });
      const r = await fillSenses({ ai, writer: createWriter(h.db), path: `vocab/${word}`, paths: [], ctx: '', nowMs: T0, mayCreate: () => true });
      expect(r.why).toBe(why);
      expect(Object.keys(h.dump()).filter((p) => p.includes('~'))).toEqual([]);
    }
    const h = createMemoryDb({ seed: { 'vocab/appeal': main } });
    const full = await fillSenses({ ai: fakeAi(wordSensesReply), writer: createWriter(h.db), path: 'vocab/appeal', paths: [], ctx: '', nowMs: T0, mayCreate: () => false });
    expect(full).toEqual({ made: [], why: 'full' });
  });
});

describe('S4 „Welche Bedeutung ist hier gemeint?“', () => {
  it('Platz: ab Stufe 3 jede 3. Verstehen-Abfrage, nie zweimal in Folge; weitere Bedeutung gleich bei der ersten Verstehen-Abfrage', () => {
    expect(SENSE_EVERY).toBe(3);
    expect(senseSlot(learnt(5, 9, { uN: 2 }))).toBe(true);
    expect(senseSlot(learnt(5, 9, { uN: 3 }))).toBe(false);
    expect(senseSlot(learnt(5, 9, { uN: 5 }))).toBe(true);
    expect(senseSlot(learnt(2, 9, { uN: 2 }))).toBe(false);
    const after = learnt(5, 9, { uN: 2 });
    expect(senseSlot({ ...after, fq: { ...after.fq!, l: 'choice' } })).toBe(false);
    expect(senseSlot(learnt(2, 1, { uN: 0, sense: 'vocab/appeal' }))).toBe(true);
    expect(senseSlot(learnt(2, 1, { uN: 1, sense: 'vocab/appeal' }))).toBe(false);
  });

  it('Auswahl nur mit mindestens zwei EINGEFÜHRTEN Bedeutungen, Reihenfolge je Startwert fest', () => {
    const g = [
      { path: 'vocab/appeal', n: 1, de: 'Berufung', def: 'a request to a court', pos: 'noun', lex: learnt(5, 9), wait: null },
      { path: 'vocab/appeal~2', n: 2, de: 'Reiz', def: 'attractiveness', pos: 'noun', lex: learnt(3, 2), wait: 'vocab/appeal' },
      { path: 'vocab/appeal~3', n: 3, de: 'Appell', def: 'a call for help', pos: 'noun', lex: fresh('vocab/appeal'), wait: 'vocab/appeal~2' },
    ];
    const c = senseChoice('vocab/appeal', g, 42)!;
    expect([...c.options].sort()).toEqual(['Berufung', 'Reiz']);
    expect(c.options[c.right]).toBe('Berufung');
    expect(c.defs[c.right]).toBe('a request to a court');
    expect(senseChoice('vocab/appeal', g, 42)).toEqual(c);
    expect(senseChoice('vocab/appeal', [g[0]!, g[2]!], 1)).toBeNull();
  });

  it('Lernrunde: Verstehen-Abfrage wird zur Auswahl; richtig → als „Bedeutung“ gebucht mit Kennzeichen, höchstens Gut, Warum mit Definition', async () => {
    const mainDoc: Doc = { word: 'appeal', de: 'Berufung', def: 'a formal request to a court to change a decision', pos: 'noun', ex: 'The company filed an [appeal] against the court decision.', lex: learnt(5, 9, { uDue: T0 - D, uN: 2 }) };
    const sibDoc: Doc = { word: 'appeal', de: 'Reiz, Anziehungskraft', def: 'the quality that makes something attractive', pos: 'noun', ex: 'The [appeal] of the new office is the rooftop terrace.', sw: 'vocab/appeal', lex: learnt(3, 2, { sense: 'vocab/appeal' }) };
    const h = createMemoryDb({ seed: { 'vocab/appeal': mainDoc, 'vocab/appeal~2': sibDoc } });
    let now = T0;
    const store = { v: null as string | null, get: () => store.v, set: (x: string) => void (store.v = x), remove: () => void (store.v = null) };
    const run = new LearnRun({ deps: { writer: createWriter(h.db), device: 'phone' }, dict, lang: () => 'de', drafts: store, readDay: () => Promise.resolve(null), now: () => (now += 1000) });
    await run.start({ kind: 'pflicht', docs: [['vocab/appeal', mainDoc], ['vocab/appeal~2', sibDoc]], profile: PROFILE, schema: SCHEMA });
    if (run.get().k === 'start') run.begin();
    const v = run.get();
    expect(v.k).toBe('card');
    if (v.k !== 'card') return;
    expect(v.card.path).toBe('vocab/appeal');
    expect(v.card.sense).toBeTruthy();
    expect(v.card.sentence?.sent.en).toContain('appeal');
    const sc = v.card.sense!;
    expect([...sc.options].sort()).toEqual(['Berufung', 'Reiz, Anziehungskraft']);
    run.senseChoose(sc.right, { ms: 3000, fk: 3000 });
    const b = run.get();
    expect(b.k).toBe('band');
    if (b.k !== 'band') return;
    expect(b.check.outcome).toBe('ok');
    expect(b.band.why).toMatchObject({ kind: 'rule', key: 'vmWhySenseOk', vars: { word: 'appeal', de: 'Berufung', def: 'a formal request to a court to change a decision' } });
    expect(b.band.alsoRight).toBe(false);
    run.next();
    await run.settled();
    const tuples = Object.entries(h.dump())
      .filter(([p]) => p.startsWith('vlog/'))
      .flatMap(([, d]) => Object.values(d.e as Doc)) as unknown[][];
    expect(tuples).toHaveLength(1);
    const t = tuples[0]!;
    expect(t[3]).toBe('meaning');
    expect(t[4]).toBe(3);
    expect((t[11] as number) & FLAG.sense).toBe(FLAG.sense);
  });

  it('falsch gewählt → Warum nennt die gewählte und die gemeinte Bedeutung', async () => {
    const mainDoc: Doc = { word: 'appeal', de: 'Berufung', def: 'a formal request to a court', pos: 'noun', ex: 'The company filed an [appeal] against the court decision.', lex: { ...learnt(5, 9, { uDue: T0 - D, uN: 2 }), ev: { f: ['2026-11-10', '2026-11-12', '2026-11-14'], o: 0, s: 0 } } };
    const sibDoc: Doc = { word: 'appeal', de: 'Reiz', def: 'attractiveness', pos: 'noun', ex: 'The [appeal] of the new office is the rooftop terrace.', sw: 'vocab/appeal', lex: learnt(4, 9, { sense: 'vocab/appeal' }) };
    const h = createMemoryDb({ seed: { 'vocab/appeal': mainDoc, 'vocab/appeal~2': sibDoc } });
    let now = T0;
    const store = { v: null as string | null, get: () => store.v, set: (x: string) => void (store.v = x), remove: () => void (store.v = null) };
    const run = new LearnRun({ deps: { writer: createWriter(h.db), device: 'phone' }, dict, lang: () => 'de', drafts: store, readDay: () => Promise.resolve(null), now: () => (now += 1000) });
    await run.start({ kind: 'pflicht', docs: [['vocab/appeal', mainDoc], ['vocab/appeal~2', sibDoc]], profile: PROFILE, schema: SCHEMA });
    if (run.get().k === 'start') run.begin();
    const v = run.get();
    if (v.k !== 'card' || !v.card.sense) throw new Error('keine Auswahl');
    run.senseChoose(1 - v.card.sense.right, { ms: 3000, fk: 3000 });
    const b = run.get();
    if (b.k !== 'band') throw new Error('kein Band');
    expect(b.check.outcome).toBe('wrong');
    expect(b.band.why).toMatchObject({ key: 'vmWhySenseWrong', vars: { given: 'Reiz', gdef: 'attractiveness', de: 'Berufung', other: 'Reiz' } });
    // Mild (learning-scientist Nr. 2): „Nochmal“ für Verstehen, aber Stufe, Fehlerzähler und Beleg-Tage bleiben; nicht in h.meaning gezählt.
    run.next();
    await run.settled();
    const lex = lexOf(h.dump()['vocab/appeal'])!;
    expect(lex.lv).toBe(5);
    expect(lex.lc).toBe(0);
    expect(lex.ev.f).toHaveLength(3);
    expect(lex.fq?.h.meaning).toEqual([2, 2]);
    expect(lex.fq?.l).toBe('choice');
    expect(lex.u.due).toBeLessThan(T0 + 2 * D);
  });

  it('richtig, aber langsam (über 15 s) → nur „Schwer“', async () => {
    const mainDoc: Doc = { word: 'appeal', de: 'Berufung', pos: 'noun', ex: 'The company filed an [appeal] against the court decision.', lex: learnt(5, 9, { uDue: T0 - D, uN: 2 }) };
    const sibDoc: Doc = { word: 'appeal', de: 'Reiz', pos: 'noun', ex: 'The [appeal] of the new office is the rooftop terrace.', sw: 'vocab/appeal', lex: learnt(4, 9, { sense: 'vocab/appeal' }) };
    const h = createMemoryDb({ seed: { 'vocab/appeal': mainDoc, 'vocab/appeal~2': sibDoc } });
    let now = T0;
    const store = { v: null as string | null, get: () => store.v, set: (x: string) => void (store.v = x), remove: () => void (store.v = null) };
    const run = new LearnRun({ deps: { writer: createWriter(h.db), device: 'phone' }, dict, lang: () => 'de', drafts: store, readDay: () => Promise.resolve(null), now: () => (now += 1000) });
    await run.start({ kind: 'pflicht', docs: [['vocab/appeal', mainDoc], ['vocab/appeal~2', sibDoc]], profile: PROFILE, schema: SCHEMA });
    if (run.get().k === 'start') run.begin();
    const v = run.get();
    if (v.k !== 'card' || !v.card.sense) throw new Error('keine Auswahl');
    run.senseChoose(v.card.sense.right, { ms: 20_000, fk: 20_000 });
    run.next();
    await run.settled();
    const tuples = Object.entries(h.dump())
      .filter(([p]) => p.startsWith('vlog/'))
      .flatMap(([, d]) => Object.values(d.e as Doc)) as unknown[][];
    expect(tuples[0]![4]).toBe(2);
  });
});

describe('Einführung einer weiteren Bedeutung', () => {
  it('die Einführungskarte kennt die schon gelernte Bedeutung („du kennst … schon als …“)', async () => {
    const mainDoc: Doc = { word: 'appeal', de: 'Berufung', pos: 'noun', ex: 'The company filed an [appeal] against the court decision.', lex: learnt(4, 9) };
    const sibDoc: Doc = { word: 'appeal', de: 'Reiz', pos: 'noun', ex: 'The [appeal] of the new office is the rooftop terrace.', sw: 'vocab/appeal', order: 1, lex: fresh('vocab/appeal') };
    const h = createMemoryDb({ seed: { 'vocab/appeal': mainDoc, 'vocab/appeal~2': sibDoc } });
    let now = T0;
    const store = { v: null as string | null, get: () => store.v, set: (x: string) => void (store.v = x), remove: () => void (store.v = null) };
    const run = new LearnRun({ deps: { writer: createWriter(h.db), device: 'phone' }, dict, lang: () => 'de', drafts: store, readDay: () => Promise.resolve(null), now: () => (now += 1000) });
    await run.start({ kind: 'new5', docs: [['vocab/appeal', mainDoc], ['vocab/appeal~2', sibDoc]], profile: PROFILE, schema: SCHEMA });
    const v = run.get();
    if (v.k !== 'card') throw new Error(`keine Karte: ${v.k}`);
    expect(v.card.path).toBe('vocab/appeal~2');
    expect(v.card.known).toEqual({ head: 'appeal', de: 'Berufung' });
    expect(v.card.otherSenses).toEqual(['Berufung']);
  });
});

describe('Blocker 1: im Satz zählt nur die gemeinte Bedeutung', () => {
  const dictS: CheckDict = { ...dict, senses: () => [{ pos: 'noun', de: 'Berufung, Reiz, Appell', def: '' }] };
  const base = { path: 'vocab/appeal~2', head: 'appeal', de: 'Reiz, Anziehungskraft', pos: 'noun' as const, teach: {}, answer: 'appeal', target: { answer: 'appeal', k: 'w' as const }, cue: null, firstLetters: false, moreSentences: false, col: [], otherSenses: ['Berufung'] };
  const sentence = { sent: { key: 'a', en: 'The main appeal of the dashboard is the clear layout.', de: null, src: 'ex' as const }, gap: { segs: [], answer: 'appeal', split: false } };

  it('„Berufung“ für appeal im Reiz-Satz: falsch, mit Hinweis auf die andere Bedeutung (auch wenn das Wörterbuch sie kennt)', () => {
    const m = { ...base, mode: 'meaning' as const, form: 'meaning' as const, sentence };
    const c = evaluate(m, 'Berufung', dictS);
    expect(c).toEqual({ outcome: 'wrong', note: 'sense', hit: 'Berufung' });
    const w = whyOf({ check: c, given: 'Berufung', answer: m.de, de: 'appeal', pos: 'noun', teach: {}, lang: 'de', meaning: true });
    expect(w.kind === 'rule' && w.key).toBe('vmWhyMeanSense');
    expect(w.kind === 'rule' && [w.vars.given, w.vars.word, w.vars.de]).toEqual(['Berufung', 'appeal', 'Reiz, Anziehungskraft']);
    expect(evaluate(m, 'Reiz', dictS).outcome).toBe('ok');
  });

  it('ohne Satz (Wort → Bedeutung): die andere Bedeutung ist fair „stimmt auch“', () => {
    const m = { ...base, mode: 'meaning' as const, form: 'meaning' as const, sentence: null };
    expect(evaluate(m, 'Berufung', dictS)).toMatchObject({ outcome: 'ok', note: 'dict' });
    expect(evaluate({ ...m, mode: 'tone_mean' as const }, 'Berufung', dictS)).toMatchObject({ outcome: 'ok', note: 'dict' });
  });
});

describe('S1 Dokument einer Geschwister-Karte', () => {
  it('Felder: gleiches Stichwort, eigene Bedeutung, erster Satz markiert, zweiter in wx, sw und Lexem', () => {
    const a = acceptSenses(cannedRaw(), card, T0);
    const sd = siblingDoc({ main: 'vocab/appeal', mainDoc: { word: 'appeal', order: 5, src: 'lookup', level: 'C1' }, lex: { ...emptyLex('w', 'core', T0), sense: 'vocab/appeal' }, n: 2, prev: 'vocab/appeal', sense: a.senses[1]!, nowMs: T0, today: DAY, ref: 'word-senses@1' })!;
    expect(sd.path).toBe('vocab/appeal~2');
    expect(sd.doc).toMatchObject({ word: 'appeal', de: 'Anziehungskraft, Reiz', level: 'C1', src: 'lookup', order: 5.2, sw: 'vocab/appeal', added: DAY });
    expect(Object.values(sd.doc.exDe as Doc)).toHaveLength(1);
    expect(Object.values(sd.doc.scue as Doc)).toEqual(['freedom']);
  });
});
