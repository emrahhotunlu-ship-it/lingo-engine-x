// Ton in 1–2-Minuten-Stücke zerlegen, damit nie die ganze Stunde entpackt im Speicher liegt (iPhone).
const RATE = 16000;
const mono = (b) => { if (b.numberOfChannels < 2) return b.getChannelData(0).slice(); const a = b.getChannelData(0), c = b.getChannelData(1), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = (a[i] + c[i]) / 2; return o; };
const dec = async (ab) => mono(await new OfflineAudioContext(1, 1, RATE).decodeAudioData(ab));
/** Länge des mp3-Rahmens an Stelle i, 0 = kein Rahmen. */
function frame(u, i) {
  if (u[i] !== 0xff || (u[i + 1] & 0xe0) !== 0xe0) return 0;
  const ver = (u[i + 1] >> 3) & 3, lay = (u[i + 1] >> 1) & 3, br = u[i + 2] >> 4, sr = (u[i + 2] >> 2) & 3;
  if (ver === 1 || lay !== 1 || br === 0 || br === 15 || sr === 3) return 0;
  const k = (ver === 3 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[br];
  const hz = [44100, 48000, 32000][sr] / (ver === 3 ? 1 : ver === 2 ? 2 : 4);
  return Math.floor(((ver === 3 ? 144 : 72) * k * 1000) / hz) + ((u[i + 2] >> 1) & 1);
}
const sync = (u, i) => { for (; i < u.length - 4; i++) { const n = frame(u, i); if (n && i + n < u.length - 4 && frame(u, i + n)) return i; } return -1; };
/** Liefert der Reihe nach { x, at, of } (Ton 16 kHz mono, Beginn in s, Anteil 0–1). */
export async function* pieces(file) {
  const head = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  const tag = String.fromCharCode(...head.slice(0, 12));
  let at = 0;
  let id3 = tag.startsWith('ID3') ? 10 + ((head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9]) : 0;
  const mp3 = !tag.startsWith('RIFF') && !tag.includes('ftyp') && sync(new Uint8Array(await file.slice(id3, id3 + 65536).arrayBuffer()), 0) >= 0;
  if (mp3) {
    const STEP = 1 << 20;
    let pos = id3;
    while (pos < file.size) {
      const u = new Uint8Array(await file.slice(pos, pos + STEP + 8192).arrayBuffer());
      const a = sync(u, 0); if (a < 0) break;
      let z = a; while (z < STEP) { const n = frame(u, z); if (!n || z + n > u.length) break; z += n; }
      if (z === a) break;
      const x = await dec(u.slice(a, z).buffer);
      const n = x.length / RATE; // vor dem Weitergeben: der Puffer wandert in den Rechner
      yield { x, at, of: Math.min(1, (pos + z) / file.size) };
      at += n; pos += z;
      if (u.length < STEP) break;
    }
    return;
  }
  if (tag.startsWith('RIFF')) {
    const v = new DataView(head.buffer); let i = 12, ch = 1, hz = RATE, bits = 16, off = 0, len = 0;
    while (i < head.length - 8) { const id = String.fromCharCode(...head.slice(i, i + 4)), n = v.getUint32(i + 4, true); if (id === 'fmt ') { ch = v.getUint16(i + 10, true); hz = v.getUint32(i + 12, true); bits = v.getUint16(i + 22, true); } if (id === 'data') { off = i + 8; len = n; break; } i += 8 + n + (n & 1); }
    if (off && bits === 16) {
      const step = hz * ch * 2 * 60; len = Math.min(len || Infinity, file.size - off);
      for (let p = 0; p < len; p += step) {
        const d = await file.slice(off + p, off + Math.min(len, p + step)).arrayBuffer(); const h = new Uint8Array(head.slice(0, 44)); const w = new DataView(h.buffer);
        h.set([82, 73, 70, 70], 0); w.setUint32(4, 36 + d.byteLength, true); h.set([87, 65, 86, 69, 102, 109, 116, 32], 8); w.setUint32(16, 16, true); w.setUint16(20, 1, true); w.setUint16(22, ch, true); w.setUint32(24, hz, true); w.setUint32(28, hz * ch * 2, true); w.setUint16(32, ch * 2, true); w.setUint16(34, 16, true); h.set([100, 97, 116, 97], 36); w.setUint32(40, d.byteLength, true);
        const x = await dec(await new Blob([h, d]).arrayBuffer()); const n = x.length / RATE; yield { x, at, of: Math.min(1, (p + step) / len) }; at += n;
      }
      return;
    }
  }
  // m4a und andere: muss in einem Stück entpackt werden (viel Speicher bei langen Dateien).
  const x = await dec(await file.arrayBuffer());
  for (let p = 0; p < x.length; p += 60 * RATE) yield { x: x.slice(p, p + 60 * RATE), at: p / RATE, of: Math.min(1, (p + 60 * RATE) / x.length) };
}
