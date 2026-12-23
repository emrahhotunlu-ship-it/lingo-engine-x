import { appendFileSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { seedCards, simulateBacklog, summary, type SeedCard } from './backlogWorld';
it('sim', async () => {
  const src: [string, SeedCard[]][] = [['echt', JSON.parse(readFileSync('/tmp/claude-0/s/478701539095/scratchpad/anon.json', 'utf8')) as SeedCard[]], ['synth', seedCards()]];
  for (const [n, cards] of process.env.SYN ? src : src.slice(0, 1)) for (const goalMin of (process.env.G ?? '15,25,35').split(',').map(Number)) {
    const r = await simulateBacklog({ goalMin, seed: Number(process.env.SD ?? 7), readOk: Number(process.env.RO ?? 1), cards, seedDocs: { 'vmod/pace': { v: 1, med: { gap: 50560, nosent: 11760 }, n: { gap: 5, nosent: 6 }, t: 1798020765799 } } });
    appendFileSync('/tmp/claude-0/s/478701539095/scratchpad/sim.log', `SIM ${process.env.TAG ?? ''} ${n} ${goalMin} ${JSON.stringify(summary(r))}\n`);
  }
  expect(1).toBe(1);
}, 900_000);
