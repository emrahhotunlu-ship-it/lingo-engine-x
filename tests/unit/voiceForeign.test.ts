import { describe, expect, it, vi } from 'vitest';

// Polierrunde 2 Q4 Punkt 7: Die Weiche der neuen Stimme fragt nie eine fremde Adresse an (kein Netz-Rückfall, A6 Nr. 8).
vi.mock('@huggingface/transformers', () => ({ env: {} }));
vi.mock('kokoro-js', () => ({ KokoroTTS: {} }));
const { foreign } = await import('../../src/platform/voice/engine');

describe('Stimme: fremde Adressen', () => {
  it('mit eigenem Host: alles auf anderen Hosts ist fremd, eigene Dateien nicht', () => {
    expect(foreign('https://huggingface.co/onnx-community/x/resolve/main/config.json', 'abc.claudeusercontent.com')).toBe(true);
    expect(foreign('https://cdn.jsdelivr.net/npm/onnxruntime-web/dist/x.wasm', 'abc.claudeusercontent.com')).toBe(true);
    expect(foreign('https://abc.claudeusercontent.com/voice-p01.txt', 'abc.claudeusercontent.com')).toBe(false);
    expect(foreign('voice-p01.txt', 'abc.claudeusercontent.com')).toBe(false);
    expect(foreign('blob:https://abc/123', 'abc')).toBe(false);
  });
  it('ohne eigenen Host (Hintergrund-Rechner): nur die Hosts der Bibliothek', () => {
    expect(foreign('https://huggingface.co/x', '')).toBe(true);
    expect(foreign('https://cdn.jsdelivr.net/npm/x', '')).toBe(true);
    expect(foreign('https://abc.claudeusercontent.com/voice-p01.txt', '')).toBe(false);
  });
});
