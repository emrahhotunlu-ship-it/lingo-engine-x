import { describe, expect, it } from 'vitest';
import { createWriter } from '../../../src/data/writer';
import { createMemoryDb } from '../../../src/platform/dev/memoryDb';
import { anchorOk, checkCard, mainSentenceIssues, SENT_WAIT_DAYS, sentenceIssues, waitsForSentence } from '../../../src/modules/vocab/domain/cardCheck';
import { healthItems, healthWith, HEALTH_MAX } from '../../../src/modules/vocab/domain/health';
import { writeHealth } from '../../../src/modules/vocab/data/health';
import { careOpSchema } from '../../../src/modules/vocab/data/schemas';
import { ANCHOR_NEW_DAY, anchorRenewed, fixStep, foundOf, type FixOp } from '../../../src/modules/vocab/domain/care';
import { chooseSentence, usableSentences } from '../../../src/modules/vocab/domain/card';
import { exDeKey, sentencesOf } from '../../../src/modules/vocab/domain/card';
import { needsKnow } from '../../../src/modules/vocab/domain/know';
import { VMOD_HEALTH_PATH } from '../../../src/modules/vocab/registry';

// Polierrunde 2 Q1 „Jede Wort-Karte stimmt“ (docs/umbau/politur-2/plan.md, Emrah F1 = A 12.12.2026): EINE Kartenprüfung, ein neuer Hauptsatz per
// Pflege-Auftrag mit Übersetzung und „Gefunden in“, das Sammel-Dokument `vmod/health`. Fälle aus den Lehrer-Hinweisen vom 10.12. (pass on,
// recognize, gut, squeeze …), Sätze erfunden.

type Doc = Record<string, unknown>;

describe('sentenceIssues – eine Prüfung für jeden Satz', () => {
  it('ganzer, kurzer US-Satz mit ganzem Stichwort ist sauber', () => {
    expect(sentenceIssues('Anna will [pass on] the feedback to the team.', 'pass on', { pv: true })).toEqual([]);
    expect(sentenceIssues('Are you [aware of] the risks?', 'to be aware of')).toEqual([]);
    expect(sentenceIssues('Julia is [chairing the meeting] today.', 'to chair a meeting')).toEqual([]);
    expect(sentenceIssues('Of course, that [doesn\'t necessarily mean] the project will fail.', "doesn't necessarily mean")).toEqual([]);
  });

  it('Lehrer-Hinweis „pass on“: nur „on“ markiert → Markierung unvollständig', () => {
    expect(sentenceIssues("Anna will pass [on] the client's feedback.", 'pass on', { pv: true })).toContain('mark_partial');
    expect(sentenceIssues('The talks eventually [led] to a contract.', 'lead to')).toContain('mark_partial');
  });

  it('Lehrer-Hinweis „recognize“/„gut“: Ausschnitt, mehrere Sätze, zu lang, britisch', () => {
    const r = sentenceIssues('…they can look for players whose value the market has not yet [recognised]. They buy them cheaply and sell them later for a…', 'to recognize');
    expect(r).toEqual(expect.arrayContaining(['fragment', 'multi', 'british']));
    expect(sentenceIssues('Full [digitalisation] is hard to achieve in one year.', 'digitalization')).toContain('british');
    const long = `We ${'really '.repeat(20)}[need] it.`;
    expect(sentenceIssues(long, 'to need')).toContain('too_long');
  });

  it('Stichwort nicht im Satz; berufsfremd nur, wenn das Wort selbst kein Alltagswort ist', () => {
    expect(sentenceIssues('The board made a firm promise to cut costs.', 'make a commitment')).toContain('head_missing');
    expect(sentenceIssues('Friends meet at a [certain] pier after work.', 'certain')).toContain('off_work');
    expect(sentenceIssues('Many [motorists] avoid the highway during rush hour.', 'motorist')).not.toContain('off_work');
  });

  it('neuer Hauptsatz der Pflege: 8–18 Wörter', () => {
    expect(mainSentenceIssues('We [barely] made it.', 'barely')).toContain('length');
    expect(mainSentenceIssues('We [barely] made the proposal deadline because legal replied at midnight.', 'barely')).toEqual([]);
  });
});

describe('checkCard – Karte im Bestand', () => {
  it('ohne Hauptsatz: no_sentence (hart); ohne nutzbaren Satz: no_usable', () => {
    const c = checkCard({ word: 'to squeeze', de: 'quetschen', pos: 'verb' }, 'to squeeze', { nowMs: 0 });
    expect(c.issues).toEqual(expect.arrayContaining(['no_sentence', 'no_usable']));
    expect(c.hard).toBe(true);
  });

  it('sauberer Hauptsatz ohne Übersetzung: nur weicher Hinweis', () => {
    const c = checkCard({ word: 'to postpone', de: 'verschieben', pos: 'verb', ex: 'We had to [postpone] the kickoff by a week.' }, 'to postpone', { nowMs: 0 });
    expect(c.issues).toEqual(['no_de']);
    expect(c.hard).toBe(false);
    expect(anchorOk({ word: 'to postpone', ex: 'We had to [postpone] the kickoff by a week.' }, 'to postpone')).toBe(true);
  });

  it('ausgeblendete oder zusammengeführte Karten werden nicht geprüft', () => {
    expect(checkCard({ word: 'x', hidden: true }, 'x').issues).toEqual([]);
    expect(checkCard({ word: 'x', merged: { into: 'vocab/y' } }, 'x').issues).toEqual([]);
  });

  it('Tor am Eingang: ein unbrauchbarer Hauptsatz zählt bei „braucht Sätze“ nicht', () => {
    const base = { word: 'gut', de: 'Bauch', pos: 'noun', col: [{ p: 'gut feeling', de: 'Bauchgefühl' }], sb: [{ en: 'My gut says the client will sign.', src: 'ai' }, { en: 'Trust your gut in negotiations.', src: 'ai' }] };
    expect(needsKnow({ ...base, ex: 'Our [gut] feeling was right about the partner.' })).toBe(false);
    expect(needsKnow({ ...base, ex: '…on [gut] feeling. Some scouts were brilliant at this, but the system' })).toBe(true);
  });
});

describe('Pflege-Auftrag fix mit neuem Hauptsatz (exDe, „Gefunden in“)', () => {
  const OLD = '…for famous stars, they look for players whose value the market has not yet [recognised]. They buy…';
  const NEW = 'Our CFO quickly [recognized] the savings potential of the new archive.';
  const op = (from: string | null): FixOp => ({ k: 'fix', t: 1, st: 'open', p: 'vocab/recognize', set: { ex: { from, to: NEW } }, exDe: 'Unser Finanzchef erkannte schnell das Sparpotenzial des neuen Archivs.' });
  const card: Doc = { word: 'to recognize', ex: OLD, exDe: { [exDeKey(OLD.replace(/\[([^\]]*)\]/g, '$1'))]: 'alte Übersetzung' } };

  it('setzt ex, legt die Übersetzung unter dem neuen Schlüssel ab und behält den Fundsatz', () => {
    const s = fixStep(card, op(OLD), 'q1-recognize', 5);
    expect(s.kind).toBe('write');
    if (s.kind !== 'write') return;
    expect(s.update.ex).toBe(NEW);
    expect((s.update.exDe as Doc)[exDeKey('Our CFO quickly recognized the savings potential of the new archive.')]).toMatch(/Finanzchef/);
    expect(s.update.found).toEqual({ en: OLD, de: 'alte Übersetzung', t: 5, by: 'care:q1-recognize' });
    const after = { ...card, ...s.update };
    // Die gezeigte Übersetzung des neuen Hauptsatzes kommt an (Satz 0 = Ankersatz).
    expect(sentencesOf(after, 0, null)[0]).toMatchObject({ key: 'a', de: 'Unser Finanzchef erkannte schnell das Sparpotenzial des neuen Archivs.' });
    expect(foundOf(after)).toMatchObject({ en: OLD.replace(/\[([^\]]*)\]/g, '$1'), de: 'alte Übersetzung' });
    // Zweiter Lauf (Abbruch zwischen Karte und Status): nichts mehr zu tun.
    expect(fixStep(after, op(OLD), 'q1-recognize', 6).kind).toBe('same');
  });

  it('nie Neueres überschreiben, nie einen vorhandenen Fundsatz ersetzen, gleiche Wörter = kein Fundsatz', () => {
    expect(fixStep({ ...card, ex: 'Something newer.' }, op(OLD), 'x', 5)).toEqual({ kind: 'skip', msg: 'stale:ex' });
    const s = fixStep({ ...card, found: { en: 'first', t: 1 } }, op(OLD), 'x', 5);
    expect(s.kind === 'write' && 'found' in s.update).toBe(false);
    const re = fixStep({ word: 'to recognize', ex: 'Our CFO quickly recognized the savings potential of the new archive.' }, op('Our CFO quickly recognized the savings potential of the new archive.'), 'x', 5);
    expect(re.kind === 'write' && 'found' in re.update).toBe(false);
  });

  it('neuer Hauptsatz kommt bei einem eingeführten Wort bald in die Abfragen (gilt als lange nicht gezeigt)', () => {
    const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    const t = Date.parse('2026-12-13T08:00:00Z');
    expect(anchorRenewed({ found: { en: 'x', t } }, [], dayOf)).toBe(true);
    expect(anchorRenewed({ found: { en: 'x', t } }, [['a', '2026-12-01']], dayOf)).toBe(true);
    expect(anchorRenewed({ found: { en: 'x', t } }, [['a', '2026-12-14']], dayOf)).toBe(false);
    expect(anchorRenewed({}, [], dayOf)).toBe(false);
    // Nachprüfung learning-scientist: Hauptsatz vorher leer (kein `found`) oder zweite Erneuerung (`found` bleibt beim ersten) – die Zeit kommt aus
    // dem jüngsten Pflege-Eintrag `fix` mit `ex`.
    expect(anchorRenewed({ care: [{ id: 'q1', t, k: 'fix', old: { ex: null } }] }, [['a', '2026-12-01']], dayOf)).toBe(true);
    const t2 = Date.parse('2026-12-20T08:00:00Z');
    expect(anchorRenewed({ found: { en: 'x', t }, care: [{ id: 'q1', t, k: 'fix', old: { ex: 'a' } }, { id: 'q2', t: t2, k: 'fix', old: { ex: 'b' } }] }, [['a', '2026-12-14']], dayOf)).toBe(true);
    expect(anchorRenewed({ care: [{ id: 'q1', t, k: 'fix', old: { de: 'x' } }] }, [], dayOf)).toBe(false);
    // Satzwahl: ohne die Markierung käme der nie gezeigte Anker nach Tag 1 nicht dran; mit ihr ist er der am längsten nicht gezeigte Satz.
    const doc = { word: 'to recognize', ex: NEW, xEx: [{ en: 'Several regulators do not yet recognize the certificate.' }] };
    const usable = usableSentences(sentencesOf(doc, 0, null), 'to recognize', false).ok;
    const other = usable.find((u) => u.sent.key !== 'a')!.sent.key;
    const lex = { intro: '2026-10-15', sn: [[other, '2026-11-01']] } as unknown as Parameters<typeof chooseSentence>[0];
    expect(chooseSentence(lex, usable, '2026-12-14')?.sent.key).not.toBe('a');
    const renewed = { ...lex, sn: [...lex.sn, ['a', ANCHOR_NEW_DAY]] } as typeof lex;
    expect(chooseSentence(renewed, usable, '2026-12-14')?.sent.key).toBe('a');
  });

  it('Schema: exDe nur zusammen mit set.ex', () => {
    expect(careOpSchema.safeParse(op(OLD)).success).toBe(true);
    expect(careOpSchema.safeParse({ k: 'fix', t: 1, st: 'open', p: 'vocab/a', set: { de: { from: null, to: 'b' } }, exDe: 'eine Übersetzung' }).success).toBe(false);
  });
});

describe('vmod/health – nichts mehr wegwerfen', () => {
  it('neue auffällige Karte wird aufgenommen, gleiche Beobachtung schreibt nichts, neuer Lerntag zählt hoch, wieder sauber → ok', () => {
    const a = healthWith(undefined, new Map([['vocab/gut', ['fragment', 'no_de'] as const]]), '2026-12-12', 1);
    expect(a?.items).toEqual([{ p: 'vocab/gut', r: ['fragment'], f: '2026-12-12', d: '2026-12-12', n: 1 }]);
    expect(healthWith(a!, new Map([['vocab/gut', ['fragment'] as const]]), '2026-12-12', 2)).toBeNull();
    const b = healthWith(a!, new Map([['vocab/gut', ['fragment'] as const]]), '2026-12-13', 3);
    expect(b?.items[0]).toMatchObject({ n: 2, d: '2026-12-13' });
    const c = healthWith(b!, new Map([['vocab/gut', [] as const]]), '2026-12-14', 4);
    expect(c?.items[0]).toMatchObject({ r: [], ok: '2026-12-14', n: 3 });
    // Eine saubere Karte ohne Eintrag wird nicht aufgenommen; nur „no_de“ zählt hier nicht.
    expect(healthWith(undefined, new Map([['vocab/ok', ['no_de'] as const]]), '2026-12-12', 1)).toBeNull();
  });

  it('gedeckelt: zuerst fallen wieder saubere, dann die am längsten nicht gesehenen', () => {
    const items = Array.from({ length: HEALTH_MAX }, (_, i) => ({ p: `vocab/w${i}`, r: i === 5 ? [] : ['fragment'], f: '2026-12-01', d: i === 7 ? '2026-11-01' : '2026-12-01', n: 1, ...(i === 5 ? { ok: '2026-12-01' } : {}) }));
    const two = healthWith({ v: 1, t: 1, items }, new Map([['vocab/new1', ['multi'] as const], ['vocab/new2', ['multi'] as const]]), '2026-12-12', 2)!;
    expect(two.items).toHaveLength(HEALTH_MAX);
    expect(two.items.map((x) => x.p)).not.toContain('vocab/w5');
    expect(two.items.map((x) => x.p)).not.toContain('vocab/w7');
    expect(healthItems(two).length).toBe(HEALTH_MAX);
  });

  it('wird über den einen Schreibpfad angelegt und nur bei Änderung erneut geschrieben', async () => {
    const h = createMemoryDb({});
    const writer = createWriter(h.db);
    expect(await writeHealth(writer, new Map([['vocab/gut', ['fragment'] as const]]), '2026-12-12', 10)).toBe('created');
    expect(await writeHealth(writer, new Map([['vocab/gut', ['fragment'] as const]]), '2026-12-12', 11)).toBe('unchanged');
    expect((h.dump()[VMOD_HEALTH_PATH] as Doc).items).toEqual([{ p: 'vocab/gut', r: ['fragment'], f: '2026-12-12', d: '2026-12-12', n: 1 }]);
  });
});

describe('waitsForSentence – neue Karte ohne nutzbaren Satz wartet höchstens 2 Tage (Polierrunde 2 Punkt 9)', () => {
  const NOW = Date.parse('2026-12-12T10:00:00+01:00');
  const bare: Doc = { word: 'leverage', de: 'nutzen', pos: 'verb', added: '2026-12-12' };
  it('heute oder gestern angelegt und kein Satz: wartet; ab Tag 2 nicht mehr', () => {
    expect(SENT_WAIT_DAYS).toBe(2);
    expect(waitsForSentence(bare, 'leverage', { nowMs: NOW })).toBe(true);
    expect(waitsForSentence({ ...bare, added: '2026-12-11' }, 'leverage', { nowMs: NOW })).toBe(true);
    expect(waitsForSentence({ ...bare, added: '2026-12-10' }, 'leverage', { nowMs: NOW })).toBe(false);
  });
  it('mit nutzbarem Satz, ohne Anlegetag oder ausgeblendet: wartet nie', () => {
    expect(waitsForSentence({ ...bare, ex: 'We can [leverage] our partner network in Q1.' }, 'leverage', { nowMs: NOW })).toBe(false);
    expect(waitsForSentence({ ...bare, added: undefined }, 'leverage', { nowMs: NOW })).toBe(false);
    expect(waitsForSentence({ ...bare, hidden: true }, 'leverage', { nowMs: NOW })).toBe(false);
  });
  it('Satz ohne das Stichwort zählt nicht als nutzbar; Wendung mit `created` (ms)', () => {
    expect(waitsForSentence({ ...bare, ex: 'We use our partner network in Q1.' }, 'leverage', { nowMs: NOW })).toBe(true);
    expect(waitsForSentence({ en: 'touch base', de: 'sich kurz abstimmen', created: NOW - 3_600_000 }, 'touch base', { nowMs: NOW })).toBe(true);
  });
});
