import { describe, expect, it } from 'vitest';
import { createWriter } from '../../../src/data/writer';
import { snapshotFromRecord } from '../../../src/data/snapshot';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import { applyCare } from '../../../src/modules/vocab/data/care';
import { lexOf } from '../../../src/modules/vocab/data/lex';
import { careOpSchema } from '../../../src/modules/vocab/data/schemas';
import { senseCheck, sentStep, type SenseOp, type SentOp } from '../../../src/modules/vocab/domain/care';
import { sentencesOf } from '../../../src/modules/vocab/domain/card';
import { VMOD_CARE_PATH } from '../../../src/modules/vocab/registry';

// Mehrere Bedeutungen, Pflege-Aufträge (Emrah 30.11.2026, docs/umbau/vokabeln/pflege.md): `sense` legt Geschwister an (nacheinander, idempotent),
// `sent` legt einen Satz still (optional mit Umzug zur Geschwister-Bedeutung), `fix` kann `def` setzen. Nur erfundene Daten.

type Doc = Record<string, unknown>;
const NOW = Date.parse('2026-12-01T18:00:00Z');
const raw = (h: ReturnType<typeof createMemoryDb>) => snapshotFromRecord(h.dump()).raw;
const ops = (h: ReturnType<typeof createMemoryDb>) => (h.dump()[VMOD_CARE_PATH] as Doc).ops as Record<string, Doc>;

const TREAT: Doc = {
  id: 'treat',
  word: 'to treat',
  de: 'behandeln',
  pos: 'verb',
  ex: 'We [treat] every support ticket within four hours.',
  wx: [
    { en: 'The team lunch was a real treat after the long launch week.', de: 'Das Teamessen war nach der langen Launch-Woche ein echter Genuss.', sit: 'team' },
    { en: 'Please treat this information as confidential.', de: 'Bitte behandle diese Information vertraulich.', sit: 'mail' },
  ],
  col: [{ p: 'a special treat', de: 'ein besonderes Vergnügen', ex: 'The bonus was [a special treat] for the team.' }],
  src: 'lookup',
  order: 7,
  state: 'learning',
};

const senseOp = (over: Partial<SenseOp> = {}): Doc => ({
  k: 'sense',
  t: 10,
  st: 'open',
  by: 'pflege@1',
  why: 'Nomen-Bedeutung fehlt.',
  p: 'vocab/treat',
  w: 'to treat',
  senses: [
    {
      pos: 'noun',
      de: 'Vergnügen, Genuss',
      def: 'something special that gives pleasure',
      sents: [
        { en: 'The free coffee on Fridays is a small treat for the whole office.', de: 'Der kostenlose Kaffee freitags ist ein kleiner Genuss fürs ganze Büro.', cue: 'coffee' },
        { en: 'As a treat, the manager booked a boat trip for the team.', de: 'Als besonderes Vergnügen buchte die Managerin eine Bootsfahrt fürs Team.' },
      ],
      col: [{ p: 'a real treat', de: 'ein echter Genuss' }],
    },
  ],
  ...over,
});

const world = (careOps: Record<string, Doc>, extra: Record<string, Doc> = {}) =>
  createMemoryDb({ seed: { 'vocab/treat': TREAT, [VMOD_CARE_PATH]: { v: 1, ops: careOps }, ...extra } });

describe('Schemas', () => {
  it('sense, sent und fix.def sind gültige Aufträge; falsche Formen nicht', () => {
    expect(careOpSchema.safeParse(senseOp()).success).toBe(true);
    expect(careOpSchema.safeParse({ k: 'sent', t: 1, st: 'open', p: 'vocab/treat', src: 'wx', en: 'x y', why: 'Nomen' }).success).toBe(true);
    expect(careOpSchema.safeParse({ k: 'fix', t: 1, st: 'open', p: 'vocab/treat', set: { def: { from: null, to: 'to deal with sb in a certain way' } } }).success).toBe(true);
    expect(careOpSchema.safeParse(senseOp({ p: 'vocab/treat~2' })).success).toBe(false);
    expect(careOpSchema.safeParse(senseOp({ senses: [] })).success).toBe(false);
    expect(careOpSchema.safeParse({ k: 'sent', t: 1, st: 'open', p: 'vocab/treat', src: 'ex', en: 'x y' }).success).toBe(false);
  });
});

describe('sense', () => {
  it('legt die Geschwister-Karte an (wartet auf die Hauptkarte), Verlauf an der Hauptkarte; zweiter Lauf: erledigt/same', async () => {
    const h = world({ 'sense-treat': senseOp() });
    const w = createWriter(h.db);
    expect(await applyCare(w, raw(h), NOW)).toEqual({ done: 1, skip: 0, err: 0 });
    const d = h.dump();
    const sib = d['vocab/treat~2']!;
    expect(sib).toMatchObject({ word: 'treat', de: 'Vergnügen, Genuss', pos: 'noun', def: 'something special that gives pleasure', sw: 'vocab/treat', origin: { ref: 'care:sense-treat' } });
    expect(sib.ex).toBe('The free coffee on Fridays is a small [treat] for the whole office.');
    expect(sib.col).toEqual([expect.objectContaining({ p: 'a real treat', de: 'ein echter Genuss' })]);
    expect(Object.values(sib.scue as Doc)).toEqual(['coffee']);
    expect(lexOf(sib)).toMatchObject({ sense: 'vocab/treat', intro: null });
    expect(lexOf(d['vocab/treat'])).not.toBeNull();
    expect(d['vocab/treat']!.care).toEqual([expect.objectContaining({ id: 'sense-treat', k: 'sense' })]);
    expect(ops(h)['sense-treat']).toMatchObject({ st: 'done', msg: null });
    // Sätze der neuen Bedeutung mit Übersetzung lesbar.
    expect(sentencesOf(sib, NOW, null).map((s) => s.de)).toEqual(['Der kostenlose Kaffee freitags ist ein kleiner Genuss fürs ganze Büro.', 'Als besonderes Vergnügen buchte die Managerin eine Bootsfahrt fürs Team.']);
    await h.db.doc(VMOD_CARE_PATH).update({ ops: { 'sense-treat': { st: 'open' } } });
    expect(await applyCare(w, raw(h), NOW + 1000)).toEqual({ done: 1, skip: 0, err: 0 });
    expect(ops(h)['sense-treat']).toMatchObject({ st: 'done', msg: 'same' });
  });

  it('veraltet: anderes Stichwort, vorhandenes ~2 mit anderer Bedeutung, Lücke in der Kette, Hauptkarte fehlt', () => {
    const op = senseOp() as unknown as SenseOp;
    expect(senseCheck(undefined, [], op)).toEqual({ kind: 'skip', msg: 'missing' });
    expect(senseCheck({ ...TREAT, word: 'treatment' }, [], op)).toEqual({ kind: 'skip', msg: 'stale:head' });
    expect(senseCheck(TREAT, [{ word: 'to treat', de: 'Kur' }], op)).toEqual({ kind: 'skip', msg: 'stale:~2' });
    const two = { ...op, senses: [op.senses[0]!, { ...op.senses[0]!, de: 'Einladung' }] };
    expect(senseCheck(TREAT, [undefined, { word: 'to treat', de: 'Einladung' }], two)).toEqual({ kind: 'err', msg: 'gap' });
    expect(senseCheck(TREAT, [undefined, undefined], two)).toEqual({ kind: 'go', make: [2, 3] });
  });

  it('zwei neue Bedeutungen: ~3 wartet auf ~2; volle Datenbank → Fehler, nichts angelegt', async () => {
    const two = senseOp({ senses: [(senseOp().senses as SenseOp['senses'])[0]!, { pos: 'verb', de: 'einladen, spendieren', sents: [{ en: 'Let me treat you to lunch after the client meeting.', de: 'Lass mich dich nach dem Kundentermin zum Mittagessen einladen.' }] }] });
    const h = world({ two });
    await applyCare(createWriter(h.db), raw(h), NOW);
    expect(h.dump()['vocab/treat~3']).toMatchObject({ sw: 'vocab/treat~2', de: 'einladen, spendieren' });
    const h2 = world({ two });
    let asked = 0;
    expect(await applyCare(createWriter(h2.db), raw(h2), NOW, { mayCreate: (n) => ((asked = n), false) })).toEqual({ done: 0, skip: 1, err: 0 });
    // Alle neuen Karten zusammen geprüft (data-guard): zwei auf einmal.
    expect(asked).toBe(2);
    expect(ops(h2)['two']).toMatchObject({ st: 'skip', msg: 'full' });
    expect(Object.keys(h2.dump()).filter((p) => p.includes('~'))).toEqual([]);
  });
});

describe('sent', () => {
  const sent = (over: Partial<SentOp> = {}): Doc => ({ k: 'sent', t: 20, st: 'open', why: 'Nomen-Bedeutung, gehört zu „Vergnügen“.', p: 'vocab/treat', src: 'wx', en: 'The team lunch was a real treat after the long launch week.', ...over });

  it('legt den Satz still (bad + why, nie gelöscht); er kommt in keiner Abfrage mehr; zweiter Lauf same', () => {
    const r = sentStep(TREAT, sent() as unknown as SentOp, 'sent-1', NOW);
    expect(r.kind).toBe('write');
    if (r.kind !== 'write') return;
    const wx = r.update.wx as Doc[];
    expect(wx).toHaveLength(2);
    expect(wx[0]).toMatchObject({ bad: 1, why: 'Nomen-Bedeutung, gehört zu „Vergnügen“.' });
    expect(sentencesOf({ ...TREAT, wx }, NOW, null).map((s) => s.src)).toEqual(['ex', 'wx']);
    expect(sentStep({ ...TREAT, wx }, sent() as unknown as SentOp, 'sent-1', NOW)).toEqual({ kind: 'same' });
    expect(sentStep(TREAT, sent({ en: 'Not in the card.' }) as unknown as SentOp, 'sent-1', NOW)).toEqual({ kind: 'skip', msg: 'missing:sent' });
  });

  it('Wortpartner: am ex-Text (mit Klammern) erkannt und stillgelegt', () => {
    const r = sentStep(TREAT, sent({ src: 'col', en: 'The bonus was [a special treat] for the team.' }) as unknown as SentOp, 'sent-2', NOW);
    expect(r.kind === 'write' && (r.update.col as Doc[])[0]).toMatchObject({ p: 'a special treat', bad: 1 });
  });

  it('mit `to`: Satz wandert zur Geschwister-Bedeutung (wx, mit Übersetzung), dann stillgelegt; fremde Karte → Fehler', async () => {
    const sib: Doc = { id: 'treat~2', word: 'treat', de: 'Vergnügen', ex: 'A small [treat] for everyone.', sw: 'vocab/treat', lex: { v: 1, sense: 'vocab/treat' } };
    const h = world({ 'sent-move': sent({ to: 'vocab/treat~2' }), 'sent-other': sent({ t: 21, src: 'col', en: 'The bonus was [a special treat] for the team.', to: 'vocab/other' }) }, { 'vocab/treat~2': sib, 'vocab/other': { word: 'to treat', de: 'x', ex: 'x' } });
    const r = await applyCare(createWriter(h.db), raw(h), NOW);
    expect(r).toEqual({ done: 1, skip: 0, err: 1 });
    const d = h.dump();
    expect(d['vocab/treat~2']!.wx).toEqual([expect.objectContaining({ en: 'The team lunch was a real treat after the long launch week.', de: 'Das Teamessen war nach der langen Launch-Woche ein echter Genuss.', pv: 'care:sent-move' })]);
    expect((d['vocab/treat']!.wx as Doc[])[0]).toMatchObject({ bad: 1 });
    expect(ops(h)['sent-other']).toMatchObject({ st: 'err', msg: 'not_sibling' });
    expect((d['vocab/treat']!.col as Doc[])[0]!.bad).toBeUndefined();
  });

  it('mit `to` auf eine pausierte oder zusammengeführte Karte: übersprungen, Quelle bleibt unverändert', async () => {
    for (const extra of [{ hidden: true }, { merged: { into: 'vocab/treat', t: 1, id: 'x', h: 0 } }]) {
      const sib: Doc = { id: 'treat~2', word: 'treat', de: 'Vergnügen', ex: 'A small [treat] for everyone.', sw: 'vocab/treat', lex: { v: 1, sense: 'vocab/treat' }, ...extra };
      const h = world({ 'sent-move': sent({ to: 'vocab/treat~2' }) }, { 'vocab/treat~2': sib });
      expect(await applyCare(createWriter(h.db), raw(h), NOW)).toEqual({ done: 0, skip: 1, err: 0 });
      expect(ops(h)['sent-move']).toMatchObject({ st: 'skip', msg: 'hidden:to' });
      expect((h.dump()['vocab/treat']!.wx as Doc[])[0]!.bad).toBeUndefined();
    }
  });
});

describe('fix: def', () => {
  it('setzt die englische Kurzdefinition (leer erwartet), alter Wert im Verlauf; anderer erwarteter Wert → skip', async () => {
    const h = world({
      'fix-def': { k: 'fix', t: 1, st: 'open', p: 'vocab/treat', set: { def: { from: null, to: 'to deal with sb or sth in a particular way' }, de: { from: 'behandeln', to: 'behandeln, umgehen mit' } } },
      'fix-stale': { k: 'fix', t: 2, st: 'open', p: 'vocab/treat', set: { def: { from: 'old', to: 'new' } } },
    });
    expect(await applyCare(createWriter(h.db), raw(h), NOW)).toEqual({ done: 1, skip: 1, err: 0 });
    expect(h.dump()['vocab/treat']).toMatchObject({ def: 'to deal with sb or sth in a particular way', de: 'behandeln, umgehen mit' });
  });
});
