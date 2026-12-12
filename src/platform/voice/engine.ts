// lx:voice-engine – Kennung für scripts/check-platform.mjs: nur dieses nachgeladene Stück (und voice-ort.js) darf
// WebAssembly, fetch() und Worker enthalten (Emrahs Auftrag 09.11.2026 „Gerätestimme durch die neue Stimme ersetzen“,
// docs/entscheidungen.md). Alles kommt aus dem eigenen Artefakt, nichts von außen (A6 Nr. 8):
// - Modell, Stimmen und Rechenkern liegen als Stimmen-Paket neben der App (voice-manifest.json + voice-pNN.txt,
//   gebaut von scripts/voice/build-pack.mjs), einmal geladen und danach im Browser-Speicher (IndexedDB) gehalten;
// - die Bibliothek fragt Hugging-Face-Adressen an – die beantwortet eine Weiche hier aus dem Paket, ohne Netz;
// - der Rechenkern-Lader (voice-ort.js) liegt neben der App (scripts/vite-voice.mjs).
import { env as hfEnv } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
import { logWarn } from '../diagnostics';

export const VOICE_ENGINE_MARK = 'lx:voice-engine';

const HF = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/';
const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const WASM_NAME = 'ort-wasm-simd-threaded.jsep.wasm';
const DB_NAME = 'lx-voice';
const STORE = 'pack';
/** Ein IndexedDB-Eintrag darf auf dem iPhone höchstens etwa 130 MB groß sein: das Paket liegt in Stücken. */
const SLICE = 32 * 1024 * 1024;

type PackManifest = { v: string; total: number; parts: string[]; files: { path: string; off: number; len: number }[] };

export type EngineProgress = (p: { phase: 'download' | 'cache' | 'start'; pct: number }) => void;

export type EngineDevice = 'webgpu' | 'wasm';

export type EngineOptions = {
  /** 'wasm': gleich auf dem Prozessor rechnen (der Grafikchip hat hier schon gehangen, z. B. Safari am Mac). Sonst Grafikchip, wenn da. */
  device?: EngineDevice;
  /** Adresse, gegen die Paket und Rechenkern-Lader aufgelöst werden (Stimme 2.0: im Hintergrund-Rechner gibt es kein `document`). */
  base?: string;
  /** Wird aufgerufen, sobald der Grafikchip verloren geht (Hintergrund-Rechner meldet das sofort an den Hauptfaden, 04.12.2026). */
  onLost?: () => void;
};

export type Engine = {
  device: EngineDevice;
  /** Stand des Stimmen-Pakets (`voice-manifest.json` › `v`): Teil des Schlüssels im Tonvorrat (Stimme 2.0). */
  version: string;
  /** Rechnet im Hintergrund-Rechner (Web Worker) statt im Hauptfaden (Stimme 2.0). */
  worker?: boolean;
  fromCache: boolean;
  /** Ladezeit in ms (aus dem Speicher bzw. mit Herunterladen). */
  loadMs: number;
  /** Grafikchip verloren (iPhone: nach dem Minimieren möglich) – dann neu laden. */
  lost(): boolean;
  /**
   * Meldet einen Grafikchip-Verlust sofort (nur der Hintergrund-Rechner; ist er schon verloren, gleich). Safari am Mac 04.12.2026: nach dem
   * Verlust kam `generate` nie zurück – ohne diese Meldung wartete die App jedes Mal 20 s auf den Hänger.
   */
  onLost?(cb: () => void): void;
  generate(text: string, voice: string, speed: number): Promise<{ audio: Float32Array; rate: number }>;
  dispose(): Promise<void>;
};

// ---------------------------------------------------------------- Browser-Speicher (IndexedDB)

function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error ?? new Error('idb open'));
  });
}

function idbGet(db: IDBDatabase, key: string): Promise<unknown> {
  return new Promise((res, rej) => {
    const q = db.transaction(STORE).objectStore(STORE).get(key);
    q.onsuccess = () => res(q.result ?? null);
    q.onerror = () => rej(q.error ?? new Error('idb get'));
  });
}

function idbWrite(db: IDBDatabase, fn: (s: IDBObjectStore) => void): Promise<void> {
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, 'readwrite');
    fn(t.objectStore(STORE));
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error ?? new Error('idb write'));
    t.onabort = () => rej(t.error ?? new Error('idb abort (Speicherplatz?)'));
  });
}

async function readCache(db: IDBDatabase, man: PackManifest): Promise<Uint8Array | null> {
  const n = Math.ceil(man.total / SLICE);
  const all = new Uint8Array(man.total);
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => idbGet(db, `${man.v}-${i}`)));
  for (let i = 0; i < n; i++) {
    const part = parts[i];
    if (!(part instanceof Uint8Array) || part.length !== Math.min(SLICE, man.total - i * SLICE)) return null;
    all.set(part, i * SLICE);
  }
  return all;
}

async function writeCache(db: IDBDatabase, man: PackManifest, all: Uint8Array): Promise<void> {
  // Älteren Stand vorher räumen (nur dieser Speicher, nur die Stimme).
  await idbWrite(db, (s) => s.clear());
  const n = Math.ceil(man.total / SLICE);
  for (let i = 0; i < n; i++) {
    const part = all.slice(i * SLICE, Math.min(man.total, (i + 1) * SLICE));
    await idbWrite(db, (s) => s.put(part, `${man.v}-${i}`));
  }
}

// ---------------------------------------------------------------- Paket laden

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const native = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> }).fromBase64;
  if (typeof native === 'function') return native(text.trim());
  const bin = atob(text.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function download(man: PackManifest, base: string, onProgress: EngineProgress): Promise<Uint8Array> {
  const all = new Uint8Array(man.total);
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();
  let off = 0;
  const pump = (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      all.set(value, off);
      off += value.length;
    }
  })();
  for (let i = 0; i < man.parts.length; i++) {
    const name = man.parts[i] as string;
    const r = await fetch(new URL(name, base).href);
    if (!r.ok) throw new Error(`voice part ${name}: ${r.status}`);
    await writer.write(fromBase64(await r.text()));
    onProgress({ phase: 'download', pct: Math.round(((i + 1) / man.parts.length) * 100) });
  }
  await writer.close();
  await pump;
  if (off !== man.total) throw new Error(`voice pack size ${off} != ${man.total}`);
  return all;
}

// ---------------------------------------------------------------- Weiche für die Anfragen der Bibliothek

let shimmed: Map<string, Uint8Array> | null = null;

/** Hosts, die die Stimmen-Bibliothek von sich aus anfragt (Modell, Rechenkern); sie werden nie über das Netz bedient. */
const LIB_HOSTS = /^(?:[a-z0-9-]+\.)*(?:huggingface\.co|hf\.co|jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)$/i;

/**
 * Fremde Adresse? `http(s)` auf einem anderen Host als die Seite – ist der eigene Host unbekannt (Hintergrund-Rechner aus `blob:`), nur die Hosts
 * der Bibliothek. Eigene Dateien, `blob:` und `data:` sind nie fremd.
 */
export function foreign(url: string, ownHost: string | undefined = (globalThis as { location?: { host?: string } }).location?.host): boolean {
  const m = /^https?:\/\/([^/?#]+)/i.exec(url);
  if (!m) return false;
  const host = (m[1] ?? '').toLowerCase();
  if (ownHost) return host !== ownHost.toLowerCase();
  return LIB_HOSTS.test(host.replace(/:\d+$/, ''));
}

function installFetch(files: Map<string, Uint8Array>): void {
  shimmed = files;
  // `globalThis`: Hauptfaden (window) und Hintergrund-Rechner (self) gleich.
  const w = globalThis as unknown as { __lxVoiceFetch?: string; fetch: typeof fetch };
  if (w.__lxVoiceFetch) return;
  // Trägt die Kennung ins gebaute Stück (scripts/check-platform.mjs erkennt das Stimmen-Stück daran).
  w.__lxVoiceFetch = VOICE_ENGINE_MARK;
  const real = w.fetch.bind(globalThis);
  w.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const map = shimmed;
    if (map) {
      const path = url.startsWith(HF) ? url.slice(HF.length).split('?')[0] : url.endsWith(WASM_NAME) ? WASM_NAME : null;
      const bytes = path ? map.get(path) : undefined;
      if (bytes) {
        const type = path?.endsWith('.json') ? 'application/json' : path === WASM_NAME ? 'application/wasm' : 'application/octet-stream';
        return Promise.resolve(new Response(bytes.slice(), { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(bytes.length) } }));
      }
    }
    // Polierrunde 2 Q4 Punkt 7 (platform-guard 13.11.2026): Kein Rückfall ins Netz. Fehlt eine Datei im Stimmen-Paket, antwortet die Weiche mit
    // „nicht gefunden“ (die Stimme meldet dann einen Ladefehler, die Gerätestimme springt ein), statt die fremde Adresse anzufragen (A6 Nr. 8).
    // Eigene Dateien (gleiche Herkunft, blob:, data:) gehen unverändert durch.
    if (foreign(url)) {
      logWarn('voice:fetch', { code: 'blocked', message: 'Datei nicht im Stimmen-Paket – keine Anfrage nach außen' }, url.slice(0, 160));
      return Promise.resolve(new Response(null, { status: 404, statusText: 'not in voice pack' }));
    }
    return real(input, init);
  };
}

async function hasGpu(): Promise<boolean> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return (await gpu.requestAdapter()) != null;
  } catch (err) {
    logWarn('voice:gpu', err);
    return false;
  }
}

/** Lädt Paket und Modell; wirft bei jedem Fehler (der Aufrufer bleibt dann bei der Gerätestimme). */
export async function loadEngine(onProgress: EngineProgress, opts: EngineOptions = {}): Promise<Engine> {
  const t0 = performance.now();
  const base = opts.base ?? (typeof document !== 'undefined' ? document.baseURI : String((globalThis as { location?: { href: string } }).location?.href ?? ''));
  // Bitte an den Browser, den Speicher nicht von selbst zu räumen (sonst lädt die Stimme wieder 210 MB herunter). Nur im Hauptfaden vorhanden.
  const st = (navigator as unknown as { storage?: { persist?: () => Promise<boolean> } }).storage;
  if (typeof st?.persist === 'function') void st.persist().catch((err: unknown) => logWarn('voice:persist', err));
  const mr = await fetch(new URL('voice-manifest.json', base).href);
  if (!mr.ok) throw new Error(`voice manifest: ${mr.status}`);
  const man = (await mr.json()) as PackManifest;
  let db: IDBDatabase | null;
  try {
    db = await openDb();
  } catch (err) {
    logWarn('voice:idb-open', err);
    db = null;
  }
  let all: Uint8Array | null = null;
  if (db) {
    try {
      all = await readCache(db, man);
    } catch (err) {
      logWarn('voice:idb-read', err);
      all = null;
    }
  }
  const fromCache = all !== null;
  if (all) onProgress({ phase: 'cache', pct: 100 });
  else {
    all = await download(man, base, onProgress);
    if (db) {
      try {
        await writeCache(db, man, all);
      } catch (err) {
        // Kein Platz im Browser-Speicher: die Stimme läuft trotzdem, beim nächsten Öffnen wird neu geladen.
        logWarn('voice:idb-write', err);
      }
    }
  }
  const files = new Map<string, Uint8Array>();
  for (const f of man.files) files.set(f.path, all.subarray(f.off, f.off + f.len));
  installFetch(files);
  hfEnv.useBrowserCache = false;
  hfEnv.allowLocalModels = false;
  const onnx = hfEnv.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } };
  if (onnx.wasm) {
    onnx.wasm.wasmPaths = { mjs: new URL('voice-ort.js', base).href, wasm: new URL(WASM_NAME, base).href };
    onnx.wasm.numThreads = 1;
  }
  onProgress({ phase: 'start', pct: 0 });
  let device: EngineDevice = opts.device === 'wasm' ? 'wasm' : (await hasGpu()) ? 'webgpu' : 'wasm';
  let tts: KokoroTTS;
  try {
    tts = await KokoroTTS.from_pretrained(MODEL_ID, { dtype: 'fp32', device });
  } catch (err) {
    // Grafikchip verweigert (z. B. zu wenig Speicher, während eine Übung läuft): dann auf dem Prozessor rechnen.
    if (device !== 'webgpu') throw err;
    logWarn('voice:webgpu-start', err);
    device = 'wasm';
    tts = await KokoroTTS.from_pretrained(MODEL_ID, { dtype: 'fp32', device });
  }
  // Grafikchip beobachten: iOS nimmt ihn beim Minimieren manchmal weg; danach rechnet die Sitzung nicht mehr.
  let lost = false;
  if (device === 'webgpu') {
    try {
      const gpu = (hfEnv.backends.onnx as { webgpu?: { device?: unknown } }).webgpu;
      const d = (await Promise.resolve(gpu?.device)) as { lost?: Promise<unknown> } | undefined;
      void d?.lost?.then((info) => {
        lost = true;
        logWarn('voice:gpu-lost', info);
        opts.onLost?.();
      });
    } catch (err) {
      logWarn('voice:gpu-watch', err);
    }
  }
  // Großes Modell und Rechenkern sind jetzt geladen: nur die kleinen Dateien (Stimmen, Einstellungen) bleiben in der Weiche.
  const keep = new Map<string, Uint8Array>();
  for (const [p, b] of files) if (!p.startsWith('onnx/') && p !== WASM_NAME) keep.set(p, b.slice());
  shimmed = keep;
  const loadMs = Math.round(performance.now() - t0);
  return {
    device,
    version: man.v,
    fromCache,
    loadMs,
    lost: () => lost,
    async dispose() {
      try {
        await (tts.model as unknown as { dispose?: () => Promise<unknown> }).dispose?.();
      } catch (err) {
        logWarn('voice:dispose', err);
      }
    },
    async generate(text, voice, speed) {
      const v: 'af_heart' | 'am_michael' = voice === 'am_michael' ? 'am_michael' : 'af_heart';
      const out = await tts.generate(text, { voice: v, speed });
      return { audio: out.audio, rate: out.sampling_rate };
    },
  };
}
