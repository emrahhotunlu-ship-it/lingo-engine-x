import type { Writer } from '../shared';
import type { CardIssue } from '../domain/cardCheck';
import { healthWith } from '../domain/health';
import { VMOD_HEALTH_PATH } from '../registry';
import { vmodHealthWriteSchema } from './schemas';

// Polierrunde 2 Q1 Punkt 5: Beobachtungen der Kartenprüfung einer Runde nach `vmod/health` (domain/health.ts). EIN `transform` auf dem
// frischen Stand, nur bei Änderung; ein ungültiger neuer Stand wird nie geschrieben (strenges Schema). Ein Fehler beim Schreiben ist
// unkritisch (nur ein Bericht für die Pflege) und geht ins Diagnose-Protokoll des Aufrufers.

export async function writeHealth(writer: Writer, notes: ReadonlyMap<string, readonly CardIssue[]>, day: string, t: number): Promise<'created' | 'updated' | 'unchanged'> {
  if (!notes.size) return 'unchanged';
  return writer.transform(VMOD_HEALTH_PATH, (cur) => {
    const next = healthWith(cur, notes, day, t);
    if (!next || !vmodHealthWriteSchema.safeParse(next).success) return null;
    return cur ? { update: next } : { set: next };
  });
}
