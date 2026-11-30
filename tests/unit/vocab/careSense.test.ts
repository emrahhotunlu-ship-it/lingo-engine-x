import { describe, expect, it } from 'vitest';
import { createWriter } from '../../../src/data/writer';
import { snapshotFromRecord } from '../../../src/data/snapshot';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import { applyCare } from '../../../src/modules/vocab/data/care';
import { careOpSchema } from '../../../src/modules/vocab/data/schemas';
import { sentStep, type SenseOp, type SentOp } from '../../../src/modules/vocab/domain/care';
import { meaningsOf } from '../../../src/modules/vocab/domain/senses';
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

describe('sense (eine Karte je Wort: mns)', () => {
  it('schreibt die Bedeutung als mns an DIESELBE Karte (kein neues Dokument), Verlauf; zweiter Lauf: erledigt/same', async () => {
    const h = world({ 'sense-treat': senseOp() });
    const w = createWriter(h.db);
    expect(await applyCare(w, raw(h), NOW)).toEqual({ done: 1, skip: 0, err: 0 });
    const d = h.dump();
    expect(Object.keys(d).filter((p) => p.startsWith('vocab/'))).toEqual(['vocab/treat']);
    const card = d['vocab/treat']!;
    const mn = (card.mns as Doc[])[0]!;
    expect(mn).toMatchObject({ de: 'Vergnügen, Genuss', pos: 'noun', def: 'something special that gives pleasure', cue: 'coffee', by: 'care:sense-treat', exDe: 'Der kostenlose Kaffee freitags ist ein kleiner Genuss fürs ganze Büro.' });
    expect(mn.ex).toBe('The free coffee on Fridays is a small [treat] for the whole office.');
    expect(mn.wx).toEqual([expect.objectContaining({ en: 'As a treat, the manager booked a boat trip for the team.', pv: 'care:sense-treat' })]);
    expect(mn.col).toEqual([expect.objectContaining({ p: 'a real treat', de: 'ein echter Genuss' })]);
    expect(card.care).toEqual([expect.objectContaining({ id: 'sense-treat', k: 'sense' })]);
    expect(meaningsOf(card).map((m) => m.de)).toEqual(['behandeln', 'Vergnügen, Genuss']);
    expect(ops(h)['sense-treat']).toMatchObject({ st: 'done', msg: null });
    await h.db.doc(VMOD_CARE_PATH).update({ ops: { 'sense-treat': { st: 'open' } } });
    expect(await applyCare(w, raw(h), NOW + 1000)).toEqual({ done: 1, skip: 0, err: 0 });
    expect(ops(h)['sense-treat']).toMatchObject({ st: 'done', msg: 'same' });
    expect(h.dump()['vocab/treat']!.mns).toHaveLength(1);
  });

  it('zwei neue mit Rang; anderes Stichwort → skip; mehr als 3 Bedeutungen → Fehler, nichts geschrieben', async () => {
    const second = { pos: 'verb', de: 'einladen, spendieren', sents: [{ en: 'Let me treat you to lunch after the client meeting.', de: 'Lass mich dich nach dem Kundentermin zum Mittagessen einladen.' }] };
    const two = senseOp({ senses: [(senseOp().senses as SenseOp['senses'])[0]!, second], rank: [0, 2, 1] });
    const h = world({ two, stale: senseOp({ t: 11, w: 'treatment' }) });
    expect(await applyCare(createWriter(h.db), raw(h), NOW)).toEqual({ done: 1, skip: 1, err: 0 });
    const card = h.dump()['vocab/treat']!;
    expect((card.mns as Doc[]).map((m) => m.de)).toEqual(['Vergnügen, Genuss', 'einladen, spendieren']);
    expect(card.mrk).toEqual([0, 2, 1]);
    expect(ops(h)['stale']).toMatchObject({ st: 'skip', msg: 'stale:head' });
    const h2 = createMemoryDb({ seed: { 'vocab/treat': { ...TREAT, mns: [{ de: 'A', ex: 'x [treat] y' }, { de: 'B', ex: 'x [treat] z' }] }, [VMOD_CARE_PATH]: { v: 1, ops: { two } } } });
    expect(await applyCare(createWriter(h2.db), raw(h2), NOW)).toEqual({ done: 0, skip: 0, err: 1 });
    expect(ops(h2)['two']).toMatchObject({ st: 'err', msg: 'too_many' });
  });

  it('rank ändert ein vorhandenes mrk nur, wenn der Auftrag Bedeutungen hinzufügt (data-guard Nr. 9)', async () => {
    const h = createMemoryDb({ seed: { 'vocab/treat': { ...TREAT, mns: [{ de: 'Vergnügen, Genuss', ex: 'A small [treat] for all.' }], mrk: [0, 1] }, [VMOD_CARE_PATH]: { v: 1, ops: { again: senseOp({ rank: [1, 0] }) } } } });
    expect(await applyCare(createWriter(h.db), raw(h), NOW)).toEqual({ done: 1, skip: 0, err: 0 });
    expect(ops(h)['again']).toMatchObject({ st: 'done', msg: 'same' });
    expect(h.dump()['vocab/treat']!.mrk).toEqual([0, 1]);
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

  it('mit `to` (p~2): Satz wandert in die weitere Bedeutung mns[0] derselben Karte, dann stillgelegt; fremder Pfad → Fehler; fehlende → skip', async () => {
    const MN = { pos: 'noun', de: 'Vergnügen', ex: 'A small [treat] for everyone.', t: 1, by: 'x' };
    const h = createMemoryDb({
      seed: {
        'vocab/treat': { ...TREAT, mns: [MN] },
        [VMOD_CARE_PATH]: { v: 1, ops: { 'sent-move': sent({ to: 'vocab/treat~2' }), 'sent-other': sent({ t: 21, src: 'col', en: 'The bonus was [a special treat] for the team.', to: 'vocab/other~2' }), 'sent-3': sent({ t: 22, src: 'col', en: 'The bonus was [a special treat] for the team.', to: 'vocab/treat~3' }) } },
      },
    });
    const r = await applyCare(createWriter(h.db), raw(h), NOW);
    expect(r).toEqual({ done: 1, skip: 1, err: 1 });
    const card = h.dump()['vocab/treat']!;
    expect((card.mns as Doc[])[0]!.wx).toEqual([expect.objectContaining({ en: 'The team lunch was a real treat after the long launch week.', de: 'Das Teamessen war nach der langen Launch-Woche ein echter Genuss.', pv: 'care:sent-move' })]);
    expect((card.wx as Doc[])[0]).toMatchObject({ bad: 1 });
    expect(ops(h)['sent-other']).toMatchObject({ st: 'err', msg: 'not_sibling' });
    expect(ops(h)['sent-3']).toMatchObject({ st: 'skip', msg: 'missing:to' });
    expect((card.col as Doc[])[0]!.bad).toBeUndefined();
    // Wortpartner höchstens 6 je Bedeutung (data-guard Nr. 11).
    const fullCol = { ...MN, col: Array.from({ length: 6 }, (_, k) => ({ p: `p${k}`, de: 'd' })) };
    const r6 = sentStep({ ...TREAT, mns: [fullCol] }, sent({ src: 'col', en: 'The bonus was [a special treat] for the team.', to: 'vocab/treat~2' }) as unknown as SentOp, 'col-6', NOW);
    expect(r6).toEqual({ kind: 'err', msg: 'to_full' });
    // Die Übung nimmt den Satz jetzt bei der weiteren Bedeutung.
    expect(meaningsOf(card)[1]!.wx.map((x) => x.en)).toEqual(['The team lunch was a real treat after the long launch week.']);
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
