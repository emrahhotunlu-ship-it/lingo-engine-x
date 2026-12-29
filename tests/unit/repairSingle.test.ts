import { describe, expect, it } from 'vitest';
import { dueFehlersaetze, droppedFehlersaetze } from '../../src/domain/repair/fehlersaetze';
import { oneMistake } from '../../src/domain/repair/single';

// Emrah 29.12.2026 („diese aufgabe fand ich komisch und nicht gut lösbar??“): „Im Satz steckt ein Fehler“ über einem Satz mit zwei Fehlern.
describe('genau ein Fehler je Fehlersatz', () => {
  it.each([
    // Schreibfehler daneben: schon verbessert, übrig bleibt der Formfehler.
    ['Is our numbers in the anual report correct?', 'Are our numbers in the annual report correct?', 'Is our numbers in the annual report correct?'],
    ['After a successfull pitch it comes down to sign the deal', 'After a successful pitch it comes down to signing the deal.', 'After a successful pitch it comes down to sign the deal.'],
    // Satzanfang und Satzzeichen bleiben stehen.
    ['If you sign by end of this week, we can offer you 10% discount.', 'If you sign by the end of this week, we can offer you a 10% discount.', 'If you sign by end of this week, we can offer you a 10% discount.'],
    ['When you order the renewel, you can take fully advantage of it.', 'When you order the renewal, you can take full advantage of it.', 'When you order the renewal, you can take fully advantage of it.'],
  ])('%s', (wrong, right, shown) => {
    expect(oneMistake(wrong, right)).toMatchObject({ wrong: shown, right });
  });
  it('ein Fehler oder ein verschobenes Wort: unverändert', () => {
    for (const [w, r] of [
      ['She enjoys to work here.', 'She enjoys working here.'],
      ['No sooner we had left than it rained.', 'No sooner had we left than it rained.'],
    ] as const)
      expect(oneMistake(w, r)).toEqual({ wrong: w, right: r, cut: false });
  });
  it('nur anders formuliert, Wort gibt es nicht oder Stellen hängen zusammen: ruht', () => {
    expect(oneMistake('You can reach out the client to our team. They handle the client.', 'You can hand the client over to our team. They handle the client.')).toBeNull();
    expect(oneMistake('My team had finished a plan forethat last year.', 'My team finished a plan for that last year.')).toBeNull();
    expect(oneMistake('We would prefer the large solution now.', 'We would choose the large plan now.')).toBeNull();
  });
  it('die gemeinte Korrektur (`fix`) geht vor', () => {
    expect(oneMistake('He go to the office and wait for a hour.', 'He goes to the office and waits for an hour.', { fix: ['an', undefined] })?.wrong).toBe('He goes to the office and waits for a hour.');
  });
  // Code-Prüfung 29.12.2026
  it('Beugung ist kein Schreibfehler, auch wenn das Wörterbuch nur Grundformen kennt', () => {
    expect(oneMistake('Yesterday the supplier confirms the order and offers a discount.', 'Yesterday the supplier confirmed the order and offered a discount.')?.wrong).toBe('Yesterday the supplier confirms the order and offered a discount.');
    expect(oneMistake('When he arrives yesterday, we was in a meeting.', 'When he arrived yesterday, we were in a meeting.', { fix: ['arrived'] })?.wrong).toBe('When he arrives yesterday, we were in a meeting.');
  });
  it('eine gleichwertige Fassung ist nie der Fehler', () => {
    expect(oneMistake('We will send the offer so you can compare it with a other price.', "We'll send the offer so you can compare it with another price.")).toBeNull();
    expect(oneMistake('I think the prices is too high.', 'I think that the prices are too high.')?.wrong).toBe('I think that the prices is too high.');
    expect(oneMistake('The parts which we ordered is late.', 'The parts that we ordered are late.')?.wrong).toBe('The parts that we ordered is late.');
  });
  it('verschobenes Wort plus zweiter Fehler: nur der zweite bleibt, der Satz ist nicht verstümmelt', () => {
    expect(oneMistake('No sooner we had arrived then the meeting started.', 'No sooner had we arrived than the meeting started.')?.wrong).toBe('No sooner had we arrived then the meeting started.');
  });
  it('zuerst die Stelle, von der die Erklärung handelt; sonst fällt die Erklärung weg', () => {
    const [w, r] = ['The customers is angry because we wait until the supplier will confirm.', 'The customers are angry because we wait until the supplier confirms.'];
    expect(oneMistake(w, r, { why: 'Nach „until“ steht nie will: confirms.' })).toMatchObject({ wrong: 'The customers are angry because we wait until the supplier will confirm.', cut: false });
    expect(oneMistake(w, r)).toMatchObject({ cut: true });
  });
  it('gilt an der einen Quelle: jede Runde bekommt den bereinigten Satz, der Eintrag bleibt', () => {
    const t = Date.parse('2026-12-01T10:00:00Z');
    const item = (id: string, wrong: string, right: string) => ({ id, src: 'write', wrong, right, t, due: t, box: 0, done: false });
    const repairDoc = { items: [item('a', 'Is our numbers in the anual report correct?', 'Are our numbers in the annual report correct?'), item('b', 'We would prefer the large solution now.', 'We would choose the large plan now.')] };
    const x = { grammarDocs: new Map(), repairDoc, nowMs: t + 5 * 86_400_000, today: '2026-12-06' };
    expect(dueFehlersaetze(x)).toMatchObject([{ id: 'a', wrong: 'Is our numbers in the annual report correct?', right: 'Are our numbers in the annual report correct?' }]);
    expect(droppedFehlersaetze(x)).toEqual([{ id: 'b', reason: 'toomany' }]);
    expect(repairDoc.items[0]!.wrong).toContain('anual');
    // Einstufungstest: der Satz bleibt, seine Aufgabe entsteht aus `right` und `fix`.
    const check = { items: [{ ...item('c', 'No sooner have we released the update than bugs came in.', 'No sooner had we launched the update than bugs came in.'), src: 'check' }] };
    expect(dueFehlersaetze({ ...x, repairDoc: check })).toMatchObject([{ id: 'c', wrong: 'No sooner have we released the update than bugs came in.' }]);
  });
});
