// Prüft src/content/wt/alltag*.json (Alltagswortschatz A2–B2+, alle Portionen). Schreibregeln: docs/umbau/alltag/regeln.md.
//   node scripts/wt/check-alltag.mjs [--vorhanden <Datei>]
//   node scripts/wt/check-alltag.mjs --teil <Datei.json> [--liste <Auftrag.tsv>]   eine Schreib-Portion (Liste von Einträgen ohne `r` und `k`);
//     --liste: Spalten w, p, lvl; jedes Wort genau einmal, Wortart und Niveau wie im Auftrag.
// --vorhanden: Liste der vorhandenen Karten, je Zeile ein Wort (alles ab dem ersten Tabulator wird ignoriert). Die Liste enthält Nutzerdaten
// und gehört deshalb nie ins Repository. Fehler beenden den Lauf mit 1, Hinweise nur anzeigen.
import { readdirSync, readFileSync } from 'node:fs';
import process from 'node:process';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
/** Mindestabstand verwechselbarer Einträge (Lehrer-Prüfung 28.12.2026: 15 war zu wenig, sonst kämen beide am selben Tag). */
const GAP = 40;
/** Grenzen, die auch die App beim Einlesen setzt (`src/modules/vocab/data/alltag.ts`). */
const MAX = { d: 120, g: 200, syn: 8, trap: 3, trapDe: 140 };
const LEVELS = new Set(['A2', 'B1', 'B2']);
const POS = new Set(['noun', 'verb', 'adjective', 'adverb', 'preposition', 'conjunction', 'pronoun', 'phrase']);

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

/** Unregelmäßige Formen (Verben, dazu Mehrzahlen). */
const IRREGULAR = Object.fromEntries(
  `takes:took;sneak:snuck;speed:sped;shed:shed;grind:ground;sew:sewn;swell:swollen;spring:sprang sprung;wring:wrung;weave:wove woven;knit:knit;wet:wet;babysit:babysat;proofread:proofread;overdo:overdid overdone;be:am is are was were been being;have:had has;do:did done does;go:went gone goes;leave:left;lend:lent;catch:caught;take:took taken;get:got gotten;run:ran;spend:spent
steal:stole stolen;hide:hid hidden;sweep:swept;tear:tore torn;bite:bit bitten;forgive:forgave forgiven;oversleep:overslept;sleep:slept;fall:fell fallen;give:gave given;make:made
come:came;break:broke broken;throw:threw thrown;stand:stood;keep:kept;hang:hung;grow:grew grown;pay:paid;repay:repaid;feel:felt;quit:quit;hurt:hurt;spread:spread;split:split;let:let
set:set;put:put;find:found;lie:lied lying;eat:ate eaten;become:became;begin:began begun;bend:bent;bet:bet;bind:bound;bleed:bled;blow:blew blown;bring:brought;broadcast:broadcast
build:built;burn:burnt;burst:burst;buy:bought;choose:chose chosen;cost:cost;cut:cut;deal:dealt;dig:dug;dive:dove;draw:drew drawn;dream:dreamt;drink:drank drunk;drive:drove driven
feed:fed;fight:fought;flee:fled;fly:flew flown;forbid:forbade forbidden;forget:forgot forgotten;freeze:froze frozen;hear:heard;hit:hit;hold:held;kneel:knelt;know:knew known;lay:laid
lead:led;lean:leant;leap:leapt;learn:learnt;light:lit;lose:lost;mean:meant;meet:met;mislead:misled;overcome:overcame;prove:proven;read:read;rid:rid;ride:rode ridden;ring:rang rung;rise:rose risen
say:said;see:saw seen;seek:sought;sell:sold;send:sent;sew:sewn;shake:shook shaken;shine:shone;shoot:shot;show:shown;shrink:shrank shrunk;shut:shut;sing:sang sung;sink:sank sunk;sit:sat
slide:slid;speak:spoke spoken;speed:sped;spin:spun;stick:stuck;sting:stung;strike:struck;swear:swore sworn;swell:swollen;swim:swam swum;swing:swung;teach:taught;tell:told;think:thought
undergo:underwent undergone;understand:understood;undo:undid undone;upset:upset;wake:woke woken;wear:wore worn;weave:wove woven;wind:wound;win:won;withdraw:withdrew withdrawn;write:wrote written
knit:knit;criterion:criteria;foot:feet;tooth:teeth;child:children;man:men;woman:women;thief:thieves;knife:knives;half:halves;shelf:shelves;leaf:leaves;loaf:loaves;life:lives;wife:wives;scarf:scarves;mouse:mice
arise:arose arisen;panic:panicked panicking;can:could;can't:couldn't;will:would`
    .split(/[;\n]/)
    .map((x) => x.split(':'))
    .map(([k, v]) => [k, v]),
);
const POSS = 'my your his her our their'.split(' ');
const OBJ = 'me you him her us them yourself myself'.split(' ');
const SELF = 'myself yourself himself herself itself ourselves yourselves themselves'.split(' ');

const forms = (w) => {
  // „open-minded“ und Ähnliches: gebeugt wird nur der Schluss.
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
    if (t === 'yourself') return SELF.includes(b[j]) && step(i + 1, j + 1);
    if (t === "someone's") return (POSS.includes(b[j]) && step(i + 1, j + 1)) || (/'s$/.test(b[j]) && step(i + 1, j + 1));
    return forms(t).has(b[j]) && step(i + 1, j + 1);
  };
  return step(0, 0);
};

const head = (w) => w.toLowerCase().replace(/^to (?!be |some |make matters )/, '').trim();
const british = () => {
  const py = read('scripts/atlas/british.py');
  const spell = [...py.slice(py.indexOf('SPELL = {'), py.indexOf('KEEP_US_OK')).matchAll(/'([a-z]+)': '([a-z]+)'/g)].map((m) => m[1]);
  const keep = new Set([...(/KEEP_US_OK = \{([^}]*)\}/.exec(py)?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((m) => m[1]));
  const lex = [...(/LEX_SAFE = \{([^}]*)\}/.exec(py)?.[1] ?? '').matchAll(/'([a-z ]+)'/g)].map((m) => m[1]);
  return new Set([...spell.filter((x) => !keep.has(x)), ...lex]);
};

const errors = [];
const hints = [];
const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : null;
};
const TEIL = arg('--teil');
const LISTE = arg('--liste');
const num = (n) => Number(/-(\d+)/.exec(n)?.[1] ?? 1);
const files = readdirSync(new URL('src/content/wt/', ROOT)).filter((n) => /^alltag(-\d+)?\.json$/.test(n)).sort((a, b) => num(a) - num(b));
const banks = TEIL ? [] : files.map((n) => JSON.parse(read(`src/content/wt/${n}`)));
const teil = () => {
  const raw = JSON.parse(readFileSync(TEIL, 'utf8'));
  return raw.map((e, i) => ({ r: i + 1, w: e.w, k: e.p === 'phrase' ? 'ch' : 'w', p: e.p, d: e.d, g: e.g, s: e.s, syn: e.syn, trap: e.trap, lvl: e.lvl, ...Object.fromEntries(Object.entries(e).filter(([k]) => !['w', 'p', 'd', 'g', 's', 'syn', 'trap', 'lvl'].includes(k))) }));
};
const items = TEIL ? teil() : banks.flatMap((b) => b.items);
const brit = british();
const err = (e, m) => errors.push(`#${e.r} ${e.w}: ${m}`);
const isText = (v) => typeof v === 'string' && v.trim() === v && v.length > 0;

for (const [i, b] of banks.entries()) if (b.v !== 1 || !isText(b.src)) errors.push(`Kopf ${files[i]}: v oder src fehlt`);
if (LISTE) {
  const [top, ...rows] = readFileSync(LISTE, 'utf8').trim().split('\n').map((l) => l.split('\t'));
  const col = (n) => top.indexOf(n);
  const want = new Map(rows.map((x) => [x[col('w')], x]));
  for (const e of items) {
    const x = want.get(e.w);
    if (!x) errors.push(`${e.w}: steht nicht im Auftrag`);
    else if (e.p !== x[col('p')] || e.lvl !== x[col('lvl')]) errors.push(`${e.w}: Auftrag sagt ${x[col('p')]} ${x[col('lvl')]}`);
    want.delete(e.w);
  }
  if (want.size) errors.push(`fehlt noch (${want.size}): ${[...want.keys()].join(', ')}`);
}
const heads = new Map();
const sentences = new Map();
const senses = new Map();
function checkSentences(e, list) {
  for (const { x, xd } of list) {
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
}
items.forEach((e, i) => {
  if (e.r !== i + 1) err(e, `Rang ${e.r} an Stelle ${i + 1}`);
  for (const k of ['w', 'd', 'g']) if (!isText(e[k])) err(e, `Feld ${k} fehlt`);
  if (Object.keys(e).filter((k) => k !== 'm2' && k !== 'also').join() !== 'r,w,k,p,d,g,s,syn,trap,lvl') err(e, `Felder: ${Object.keys(e).join()}`);
  if (!isText(e.d) || !isText(e.g) || !Array.isArray(e.s) || !Array.isArray(e.syn) || !Array.isArray(e.trap)) return;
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
  checkSentences(e, e.s);
  // Weitere wichtige Bedeutungen (höchstens zwei): eigene Bedeutung, Erklärung und zwei Sätze.
  if (e.m2 !== undefined) {
    if (!Array.isArray(e.m2) || !e.m2.length || e.m2.length > 2) err(e, 'm2: ein bis zwei weitere Bedeutungen oder Feld weglassen');
    else for (const m of e.m2) {
      if (Object.keys(m).join() !== 'p,d,g,s,syn' || !isText(m.d) || !isText(m.g) || !Array.isArray(m.s) || !Array.isArray(m.syn)) { err(e, `m2 braucht p, d, g, s, syn (in dieser Reihenfolge): ${JSON.stringify(m).slice(0, 80)}`); continue; }
      if (!POS.has(m.p) || (m.p === 'phrase') !== (e.p === 'phrase')) err(e, `m2 Wortart ${m.p}`);
      if (m.d === e.d || m.d.length > MAX.d || m.g.length > MAX.g) err(e, `m2 Bedeutung: ${m.d}`);
      if (m.s.length !== 2) err(e, `m2: ${m.s.length} statt 2 Sätze`);
      checkSentences(e, m.s);
    }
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
const pairs = new Map(TEIL ? [] : NEAR.map(([a, b]) => [[a, b].sort().join('|'), [a, b]]));
for (const e of items) for (const x of [...e.syn, ...e.trap.map((t) => t.w)]) if (heads.has(head(x))) pairs.set([e.w, x].sort().join('|'), [e.w, x]);
for (const [a, b] of pairs.values()) {
  const [ra, rb] = [heads.get(a.toLowerCase()), heads.get(b.toLowerCase())];
  if (!ra || !rb) errors.push(`Paar unbekannt: ${a} / ${b}`);
  else if (!TEIL && Math.abs(ra - rb) < GAP) errors.push(`Paar zu nah: ${a} #${ra} / ${b} #${rb}`);
}
for (const [d, es] of senses) {
  for (const a of es) for (const b of es) {
    if (a.r < b.r && !a.syn.includes(b.w) && !b.syn.includes(a.w)) hints.push(`gleiche Bedeutung „${d}“: ${a.w} #${a.r} / ${b.w} #${b.r}`);
  }
}
const HAVE = arg('--vorhanden');
if (HAVE) {
  const have = readFileSync(HAVE, 'utf8').split('\n').map((l) => head(l.split('\t')[0])).filter(Boolean);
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
