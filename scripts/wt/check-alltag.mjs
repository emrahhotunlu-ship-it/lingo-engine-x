// Prüft src/content/wt/alltag.json (Alltagswortschatz A2–B2, Portion 1).
//   node scripts/wt/check-alltag.mjs [--vorhanden <Datei>]
// --vorhanden: Liste der vorhandenen Karten, je Zeile ein Wort (alles ab dem ersten Tabulator wird ignoriert). Die Liste enthält Nutzerdaten
// und gehört deshalb nie ins Repository. Fehler beenden den Lauf mit 1, Hinweise nur anzeigen.
import { readFileSync } from 'node:fs';
import process from 'node:process';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const COUNT = 400;
/** Mindestabstand verwechselbarer Einträge (Lehrer-Prüfung 28.12.2026: 15 war zu wenig, sonst kämen beide am selben Tag). */
const GAP = 40;
/** Grenzen, die auch die App beim Einlesen setzt (`src/modules/vocab/data/alltag.ts`). */
const MAX = { d: 120, g: 200, syn: 8, trap: 3, trapDe: 140 };
const LEVELS = new Set(['A2', 'B1', 'B2']);
const POS = new Set(['noun', 'verb', 'adjective', 'adverb', 'preposition', 'conjunction', 'phrase']);

/** Verwechselbare oder bedeutungsnahe Paare: dürfen nicht kurz nacheinander neu kommen. */
const NEAR = `lend|borrow;as soon as|as long as;by|until;by|by the way;by|at the latest;until|at the latest;until|as soon as
by the way|anyway;meanwhile|otherwise;meanwhile|during;meanwhile|while;during|while;in case|otherwise;in case|unless
in case|as long as;in case|so that;although|even though;although|though;even though|though;although|anyway;actually|currently
currently|these days;recently|the other day;recently|currently;rude|polite;rude|mean;mad|upset;awkward|embarrassing
embarrassing|ashamed;recipe|receipt;recipe|prescription;receipt|bill;receipt|prescription;bill|tip;sensible|sensitive
sensible|reasonable;bother|annoying;bother|interrupt;cancel|turn down;cancel|put off;pretend|claim;claim|blame
suggest|recommend;suggest|offer;introduce|imagine;save|spare;save|spend;lie|cheat;quite|pretty
probably|definitely;luckily|unfortunately;luckily|hopefully;be supposed to|used to;be about to|be supposed to;on purpose|by accident;break down|break up
drop off|pick up;drop off|get off;drop|drop off;drop|spill;stop by|come over;hang on|hang out;hang on|hang up
hang out|hang up;take off|move out;take off|get off;turn out|turn down;turn off|turn down;turn off|turn out;show up|turn out
end up|turn out;run into|run errands;put off|turn off;go off|turn off;give someone a ride|give someone a hand;mess up|make up;spicy|sour
freezing|chilly;trip|slip;hurt|sore;sneeze|cough;itch|scratch;suddenly|right away;once in a while|occasionally
hardly ever|occasionally;once in a while|every other day;appointment|schedule;no big deal|never mind;it depends|it's up to you;have no idea|I'm not sure yet;no wonder|wonder
look forward to|can't wait;look forward to|excited about;calm|calm down;sleep in|oversleep;sleep in|fall asleep;allow|accept;wipe|sweep
wipe|vacuum;sweep|vacuum;pass|fail;besides|except;can't stand|be sick of;get over|get along;get around to|get back to
sign up|fill out;sign up|set up;reply|text;reply|forward;waste of time|there's no point in;share|split;what if|how come
give it a try|try on;it takes me|last;take care of|keep an eye on;watch out|pay attention;familiar|similar;everywhere|nowhere;coworker|relatives
honestly|to be honest;at least|at most;I guess|guess;kind of|somehow;make it|manage;works for me|fit;works for me|it's up to you
do you mind|bother;it doesn't matter|never mind;it doesn't matter|no big deal;sleep in|stay up;tough|complicated;temporary|for now;I guess|I'm not sure yet
have no idea|I guess;noise|calm;clean up|messy;exhausted|sore;grateful|appreciate;confident|proud;keep in mind|remind
deny|claim;freezing|cozy;smooth|slippery;spicy|sharp;annoying|be sick of;let me know|get back to;find out|turn out
find out|look up;move out|break up;leave|miss;worry|scared`
  .split(/[;\n]/)
  .map((p) => p.split('|'));

/** Unregelmäßige Formen der Verben in dieser Datei. */
const IRREGULAR = {
  takes: 'took', leave: 'left', lend: 'lent', catch: 'caught', take: 'took taken', get: 'got gotten', run: 'ran', spend: 'spent', steal: 'stole stolen', hide: 'hid hidden', sweep: 'swept',
  tear: 'tore torn', bite: 'bit bitten', forgive: 'forgave forgiven', oversleep: 'overslept', sleep: 'slept', fall: 'fell fallen', give: 'gave given', make: 'made', do: 'did done does',
  have: 'had has', be: 'am is are was were been', come: 'came', break: 'broke broken', throw: 'threw thrown', stand: 'stood', keep: 'kept', hang: 'hung', grow: 'grew grown', go: 'went gone goes',
  pay: 'paid', feel: 'felt', quit: 'quit', hurt: 'hurt', spread: 'spread', split: 'split', let: 'let', set: 'set', put: 'put', find: 'found', lie: 'lied lying', eat: 'ate eaten',
};
const POSS = 'my your his her our their'.split(' ');
const OBJ = "me you him her us them yourself myself".split(' ');

const forms = (w) => {
  const out = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}d`, `${w}ing`, ...(IRREGULAR[w]?.split(' ') ?? [])]);
  if (w.endsWith('e')) out.add(`${w.slice(0, -1)}ing`);
  if (/[^aeiou]y$/.test(w)) for (const e of ['ies', 'ied']) out.add(w.slice(0, -1) + e);
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) for (const e of ['ed', 'ing']) out.add(w + w.at(-1) + e);
  return out;
};
/** Steht in den Klammern eine Form von `w`? Platzhalter: someone → Person, your → Besitzwort, me (it takes me) bleibt. */
const matches = (w, target) => {
  const a = w.toLowerCase().split(' ');
  const b = target.toLowerCase().split(' ');
  const step = (i, j) => {
    if (i === a.length) return j === b.length;
    if (j >= b.length) return false;
    const t = a[i];
    if (t === 'someone') return (OBJ.includes(b[j]) && step(i + 1, j + 1)) || (b[j] === 'the' && step(i + 1, j + 2));
    if (t === 'your') return POSS.includes(b[j]) && step(i + 1, j + 1);
    return forms(t).has(b[j]) && step(i + 1, j + 1);
  };
  return step(0, 0);
};

const head = (w) => w.toLowerCase().replace(/^to (?!be honest)/, '').trim();
const british = () => {
  const py = read('scripts/atlas/british.py');
  const spell = [...py.slice(py.indexOf('SPELL = {'), py.indexOf('KEEP_US_OK')).matchAll(/'([a-z]+)': '([a-z]+)'/g)].map((m) => m[1]);
  const keep = new Set([...(/KEEP_US_OK = \{([^}]*)\}/.exec(py)?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((m) => m[1]));
  const lex = [...(/LEX_SAFE = \{([^}]*)\}/.exec(py)?.[1] ?? '').matchAll(/'([a-z ]+)'/g)].map((m) => m[1]);
  return new Set([...spell.filter((x) => !keep.has(x)), ...lex]);
};

const errors = [];
const hints = [];
const bank = JSON.parse(read('src/content/wt/alltag.json'));
const items = bank.items;
const brit = british();
const err = (e, m) => errors.push(`#${e.r} ${e.w}: ${m}`);
const isText = (v) => typeof v === 'string' && v.trim() === v && v.length > 0;

if (bank.v !== 1 || !isText(bank.src)) errors.push('Kopf: v oder src fehlt');
if (items.length !== COUNT) errors.push(`Anzahl ${items.length} statt ${COUNT}`);
const heads = new Map();
const sentences = new Map();
const senses = new Map();
items.forEach((e, i) => {
  if (e.r !== i + 1) err(e, `Rang ${e.r} an Stelle ${i + 1}`);
  for (const k of ['w', 'd', 'g']) if (!isText(e[k])) err(e, `Feld ${k} fehlt`);
  if (Object.keys(e).join() !== 'r,w,k,p,d,g,s,syn,trap,lvl') err(e, `Felder: ${Object.keys(e).join()}`);
  if (e.k !== (e.p === 'phrase' ? 'ch' : 'w')) err(e, `k ${e.k} passt nicht zu p ${e.p}`);
  if (!POS.has(e.p)) err(e, `Wortart ${e.p}`);
  if (!LEVELS.has(e.lvl)) err(e, `Niveau ${e.lvl}`);
  if (e.p === 'verb' && /^to /.test(e.w)) err(e, 'Verb mit „to“');
  const h = head(e.w);
  if (heads.has(h)) err(e, `doppelt zu #${heads.get(h)}`);
  heads.set(h, e.r);
  if (new RegExp(`\\b${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(e.g)) err(e, 'Erklärung enthält das Wort selbst');
  for (const part of e.d.replace(/\([^)]*\)/g, '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)) senses.set(part, [...(senses.get(part) ?? []), e]);
  if (!e.d.replace(/\([^)]*\)/g, '').trim()) err(e, 'Bedeutung nur in Klammern');
  if (!Array.isArray(e.s) || e.s.length !== 3) err(e, `${e.s?.length} Sätze`);
  for (const { x, xd } of e.s) {
    if (!isText(x) || !isText(xd)) { err(e, 'Satz oder Übersetzung fehlt'); continue; }
    const gaps = [...x.matchAll(/\[([^\]]+)\]/g)];
    if (gaps.length !== 1 || (x.match(/[[\]]/g) ?? []).length !== 2) err(e, `keine eindeutige Lücke: ${x}`);
    else if (!matches(e.w, gaps[0][1])) err(e, `Form „${gaps[0][1]}“ passt nicht`);
    const plain = x.replace(/[[\]]/g, '');
    const n = plain.split(/\s+/).length;
    if (n < 5 || n > 12) err(e, `${n} Wörter: ${plain}`);
    if (!/[.?!]$/.test(plain) || /[.?!;]\s/.test(plain)) err(e, `nicht genau ein Satz: ${plain}`);
    if (!/^[A-Z]/.test(plain)) err(e, `Satzanfang klein: ${plain}`);
    if (/[[\]]/.test(xd) || !/[.?!]$/.test(xd)) err(e, `Übersetzung: ${xd}`);
    if (/(?<![.?!:–] |^)\b(Sie|Ihnen|Ihr|Ihre[nmrs]?)\b/.test(xd)) err(e, `Anrede „Sie“: ${xd}`);
    if (/[’“”„]/.test(plain)) err(e, `typografische Zeichen: ${plain}`);
    if (sentences.has(plain)) err(e, `Satz doppelt zu ${sentences.get(plain)}`);
    sentences.set(plain, e.w);
    for (const t of plain.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g)) if (brit.has(t)) err(e, `britisch „${t}“: ${plain}`);
  }
  if (brit.has(h)) err(e, 'britisches Stichwort');
  if (e.d.length > MAX.d || e.g.length > MAX.g || e.syn.length > MAX.syn || e.trap.length > MAX.trap) err(e, 'zu lang oder zu viele Angaben');
  if (e.trap.some((t) => t.de.length > MAX.trapDe)) err(e, 'Verwechslung zu lang');
  // Die Bedeutung steht als „Gesucht: …“ über der Lücke und darf das Stichwort nicht verraten.
  if (new RegExp(`(?<![\\p{L}])${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(e.d)) err(e, 'Bedeutung verrät das Stichwort');
  if (!Array.isArray(e.syn) || !Array.isArray(e.trap)) err(e, 'syn oder trap ist keine Liste');
  for (const s of e.syn) if (!isText(s) || head(s) === h) err(e, `syn „${s}“`);
  // „an [awkward] silence“ passt nicht zu „weird“: der Artikel vor der Lücke muss auch zur gleichwertigen Antwort passen.
  for (const { x } of e.s) {
    const art = /\b(an?) \[/i.exec(x)?.[1]?.toLowerCase();
    if (art) for (const s of e.syn) if (/^[aeiou]/i.test(s) !== (art === 'an')) err(e, `Artikel „${art}“ passt nicht zu „${s}“: ${x}`);
  }
  if (new Set(e.syn).size !== e.syn.length) err(e, 'syn doppelt');
  for (const t of e.trap) {
    if (!isText(t.w) || !isText(t.de) || head(t.w) === h) err(e, `trap „${t.w}“`);
    if (e.syn.some((s) => head(s) === head(t.w))) err(e, `„${t.w}“ steht in syn und trap`);
  }
});

// Dazu jedes Paar, das die Einträge selbst nennen: Stichwort als Verwechslung (`trap`) oder als gleichwertige Antwort (`syn`) eines anderen.
const pairs = new Map(NEAR.map(([a, b]) => [[a, b].sort().join('|'), [a, b]]));
for (const e of items) for (const x of [...e.syn, ...e.trap.map((t) => t.w)]) if (heads.has(head(x))) pairs.set([e.w, x].sort().join('|'), [e.w, x]);
for (const [a, b] of pairs.values()) {
  const [ra, rb] = [heads.get(a.toLowerCase()), heads.get(b.toLowerCase())];
  if (!ra || !rb) errors.push(`Paar unbekannt: ${a} / ${b}`);
  else if (Math.abs(ra - rb) < GAP) errors.push(`Paar zu nah: ${a} #${ra} / ${b} #${rb}`);
}
for (const [d, es] of senses) {
  for (const a of es) for (const b of es) {
    if (a.r < b.r && !a.syn.includes(b.w) && !b.syn.includes(a.w)) hints.push(`gleiche Bedeutung „${d}“: ${a.w} #${a.r} / ${b.w} #${b.r}`);
  }
}
const at = process.argv.indexOf('--vorhanden');
if (at > 0) {
  const have = readFileSync(process.argv[at + 1], 'utf8').split('\n').map((l) => head(l.split('\t')[0])).filter(Boolean);
  for (const w of have) if (heads.has(w)) errors.push(`Karte gibt es schon: ${w}`);
  console.log(`Vorhandene Karten verglichen: ${have.length}`);
}

const tally = (k) => Object.entries(items.reduce((m, e) => ({ ...m, [e[k]]: (m[e[k]] ?? 0) + 1 }), {})).map(([a, n]) => `${a} ${n}`).join(', ');
console.log(`${pairs.size} verwechselbare Paare, Abstand mindestens ${GAP}`);
console.log(`${items.length} Einträge · ${tally('k')} · ${tally('lvl')} · ${tally('p')} · ${sentences.size} Sätze · ${items.filter((e) => e.trap.length).length} mit Verwechslung · ${items.filter((e) => e.syn.length).length} mit Gleichwertigen`);
if (hints.length) console.log(`\nHinweise (${hints.length}):\n${hints.join('\n')}`);
if (errors.length) {
  console.error(`\nFehler (${errors.length}):\n${errors.join('\n')}`);
  process.exit(1);
}
console.log('\nPrüfung ohne Fehler.');
