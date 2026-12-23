// Prototyp „Stunde zu Text“: rechnet nur auf diesem Gerät, schickt nichts weg.
import { env, AutoTokenizer, AutoProcessor, AutoModelForAudioFrameClassification, AutoModel, MoonshineForConditionalGeneration } from './lib.js';
const base = new URL('./', self.location.href).href;
const RATE = 16000;
let files = null, M = null;

const b64 = (t) => (Uint8Array.fromBase64 ? Uint8Array.fromBase64(t.trim()) : Uint8Array.from(atob(t.trim()), (c) => c.charCodeAt(0)));
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('stunde-asr', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = (db, mode, fn) => new Promise((ok, no) => { const t = db.transaction('p', mode); const q = fn(t.objectStore('p')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });

async function pack() {
  const man = await (await fetch(base + 'asr-manifest.json')).json();
  const SL = 32 << 20, n = Math.ceil(man.total / SL), all = new Uint8Array(man.total);
  let db = null;
  try {
    db = await idb();
    let hit = true;
    for (let i = 0; i < n && hit; i++) { const p = await tx(db, 'readonly', (s) => s.get(man.v + '-' + i)); if (p instanceof Uint8Array) all.set(p, i * SL); else hit = false; }
    if (hit) return { man, all, cached: true };
  } catch (e) { postMessage({ t: 'log', m: 'Speicher: ' + e }); }
  const ds = new DecompressionStream('gzip'), w = ds.writable.getWriter(), r = ds.readable.getReader();
  let off = 0;
  const pump = (async () => { for (;;) { const { done, value } = await r.read(); if (done) break; all.set(value, off); off += value.length; } })();
  for (let i = 0; i < man.parts.length; i++) {
    const res = await fetch(base + man.parts[i]);
    if (!res.ok) throw new Error('Teil ' + i + ': ' + res.status);
    await w.write(b64(await res.text()));
    postMessage({ t: 'load', pct: Math.round((100 * (i + 1)) / man.parts.length) });
  }
  await w.close(); await pump;
  if (off !== man.total) throw new Error('Paket unvollständig');
  try { for (let i = 0; i < n; i++) await tx(db, 'readwrite', (s) => s.put(all.slice(i * SL, Math.min(man.total, (i + 1) * SL)), man.v + '-' + i)); } catch (e) { postMessage({ t: 'log', m: 'Speichern: ' + e }); }
  return { man, all, cached: false };
}

async function load() {
  if (M) return M;
  const t0 = performance.now();
  const { man, all, cached } = await pack();
  files = new Map(man.files.map((f) => [f.path, all.subarray(f.off, f.off + f.len)]));
  const real = self.fetch.bind(self);
  self.fetch = (u, o) => {
    const url = String(u?.url ?? u);
    const m = /huggingface\.co\/([mpw])\/resolve\/main\/([^?]+)/.exec(url);
    const key = m ? m[1] + '/' + m[2] : null;
    if (key) { const b = files.get(key); return Promise.resolve(b ? new Response(b, { status: 200, headers: { 'Content-Length': String(b.length) } }) : new Response(null, { status: 404 })); }
    return /^https?:/.test(url) && !url.startsWith(self.location.origin) ? Promise.resolve(new Response(null, { status: 404 })) : real(u, o);
  };
  env.allowLocalModels = false; env.useBrowserCache = false;
  const W = env.backends.onnx.wasm;
  W.wasmBinary = files.get('ort.wasm').slice().buffer;
  W.wasmPaths = { mjs: base + 'voice-ort.js' };
  W.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const o = { device: 'wasm', dtype: 'q8' };
  M = {
    segP: await AutoProcessor.from_pretrained('p'), seg: await AutoModelForAudioFrameClassification.from_pretrained('p', o),
    spkP: await AutoProcessor.from_pretrained('w'), spk: await AutoModel.from_pretrained('w', o),
    tok: await AutoTokenizer.from_pretrained('m'), asrP: await AutoProcessor.from_pretrained('m'), asr: await MoonshineForConditionalGeneration.from_pretrained('m', o),
  };
  files.clear();
  postMessage({ t: 'ready', ms: performance.now() - t0, cached, threads: W.numThreads });
  return M;
}

const WIN = 10 * RATE;
/** Leiseste Stelle (100-ms-Fenster) zwischen a und b: dort wird ein langer Beitrag geteilt, nie mitten im Wort. */
function quiet(x, a, b) {
  let best = b, low = Infinity;
  for (let i = a; i + 1600 <= b; i += 400) { let e = 0; for (let j = i; j < i + 1600; j += 4) e += x[j] * x[j]; if (e < low) { low = e; best = i + 800; } }
  return best;
}
/** Ein Fenster ab `x`: Sprachstücke (Abtastwerte) und wie weit es verbraucht ist. Ein am Fensterende angeschnittener Satz kommt ganz ins nächste Fenster. */
async function windowAt(x, last) {
  const w = x.subarray(0, WIN);
  const { logits } = await M.seg(await M.segP(w));
  const segs = [];
  for (const s of M.segP.post_process_speaker_diarization(logits, w.length)[0]) {
    if (s.id === 0 || s.end - s.start < 0.12) continue;
    const p = segs.at(-1);
    if (p && p.id === s.id && s.start * RATE - p.e < 0.5 * RATE) p.e = s.end * RATE; else segs.push({ id: s.id, s: s.start * RATE, e: s.end * RATE });
  }
  let used = w.length;
  const z = segs.at(-1);
  if (!last && z && z.e > w.length - 0.25 * RATE) {
    if (z.s > 1.5 * RATE) { used = Math.floor(z.s - 0.05 * RATE); segs.pop(); }
    else { used = quiet(x, 6 * RATE, w.length); z.e = used; z.cut = true; }
  }
  return { segs, used };
}
const unit = (v) => { let n = 0; for (const a of v) n += a * a; n = Math.sqrt(n) || 1; return Float32Array.from(v, (a) => a / n); };
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/** Zwei Stimmen: Startpaar = die zwei unähnlichsten langen Stücke, dann k-means (Kosinus). */
function twoVoices(list) {
  const big = list.filter((s) => s.v && s.e - s.s > 1.2).sort((a, b) => b.e - b.s - (a.e - a.s)).slice(0, 60);
  if (big.length < 2) { list.forEach((s) => (s.w = 0)); return 1; }
  let lo = 2, A = big[0].v, B = big[1].v;
  for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) { const d = dot(big[i].v, big[j].v); if (d < lo) { lo = d; A = big[i].v; B = big[j].v; } }
  const S = list.filter((s) => s.v);
  for (let it = 0; it < 12; it++) {
    const a = new Float32Array(A.length), b = new Float32Array(A.length);
    for (const s of S) { s.w = dot(s.v, A) >= dot(s.v, B) ? 0 : 1; const t = s.w ? b : a; const g = Math.min(6, s.e - s.s); for (let i = 0; i < t.length; i++) t[i] += s.v[i] * g; }
    A = unit(a); B = unit(b);
  }
  for (let i = 0; i < list.length; i++) if (!list[i].v) list[i].w = list[i - 1]?.w ?? list[i + 1]?.w ?? 0;
  return dot(A, B);
}

const all = [];
const T = { seg: 0, spk: 0, asr: 0 };
let rest = new Float32Array(0), restAt = 0;
async function chunk(add, last) {
  let x = new Float32Array(rest.length + add.length); x.set(rest); x.set(add, rest.length);
  while (x.length >= WIN || (last && x.length > 0.3 * RATE)) {
    let t = performance.now();
    const { segs, used } = await windowAt(x, last && x.length <= WIN);
    T.seg += performance.now() - t;
    for (const g of segs) {
      const a = x.subarray(Math.max(0, Math.floor(g.s - 0.08 * RATE)), Math.min(x.length, Math.ceil(g.e + (g.cut ? 0 : 0.12 * RATE))));
      const s = { s: restAt + g.s / RATE, e: restAt + g.e / RATE };
      t = performance.now();
      if (a.length > 0.5 * RATE) { const r = await M.spk(await M.spkP(a.slice(0, 2.5 * RATE))); s.v = unit((r.last_hidden_state ?? r.embeddings ?? Object.values(r)[0]).data); }
      T.spk += performance.now() - t; t = performance.now();
      let y = a; if (a.length < RATE) { y = new Float32Array(RATE); y.set(a); }
      const inp = await M.asrP(y);
      const ids = await M.asr.generate({ ...inp, max_new_tokens: Math.max(8, Math.ceil((y.length / RATE) * 6.5)), no_repeat_ngram_size: 5 });
      s.x = M.tok.batch_decode(ids, { skip_special_tokens: true })[0].trim();
      T.asr += performance.now() - t;
      if (!/[a-z]/i.test(s.x)) continue;
      all.push(s);
      postMessage({ t: 'seg', s: s.s, e: s.e, x: s.x });
    }
    x = x.slice(used); restAt += used / RATE;
  }
  rest = x;
}
let q = Promise.resolve();
onmessage = ({ data: d }) => {
  q = q.then(async () => {
    if (d.t === 'load') await load();
    if (d.t === 'reset') { all.length = 0; rest = new Float32Array(0); restAt = 0; T.seg = T.spk = T.asr = 0; }
    if (d.t === 'chunk') { await load(); await chunk(d.x, false); postMessage({ t: 'did', at: d.at }); }
    if (d.t === 'end') { await chunk(new Float32Array(0), true); const sim = twoVoices(all); postMessage({ t: 'done', sim, T, list: all.map(({ s, e, x, w }) => ({ s, e, x, w })) }); }
  }).catch((e) => postMessage({ t: 'err', m: String(e?.stack ?? e) }));
};
