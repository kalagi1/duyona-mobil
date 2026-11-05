// Parse timing from the downloaded GIF, not a guessed playback duration.
export function gifMetadata(bytes: Uint8Array): { width: number; height: number; durationMs: number; frames: number } {
  let at = 0;
  const byte = () => { if (at >= bytes.length) throw new Error('GIF dosyası eksik.'); return bytes[at++]; };
  const word = () => byte() | (byte() << 8);
  const skip = (count: number) => { at += count; if (at > bytes.length) throw new Error('GIF dosyası eksik.'); };
  const blocks = () => { for (let size = byte(); size; size = byte()) skip(size); };
  const signature = String.fromCharCode(...bytes.slice(0, 6));
  if (signature !== 'GIF89a' && signature !== 'GIF87a') throw new Error('Geçerli bir GIF değil.');
  at = 6; const width = word(), height = word(), packed = byte(); skip(2);
  if (!width || !height || width * height > 16000000) throw new Error('GIF boyutu desteklenmiyor.');
  if (packed & 128) skip(3 * (2 ** ((packed & 7) + 1)));
  let frames = 0, durationMs = 0, delay = 100;
  for (;;) {
    const marker = byte();
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      const label = byte();
      if (label === 0xf9) {
        if (byte() !== 4) throw new Error('GIF kontrol bloğu geçersiz.');
        byte(); const rawDelay = word() * 10; delay = rawDelay < 20 ? 100 : rawDelay; byte();
        if (byte() !== 0) throw new Error('GIF kontrol bloğu geçersiz.');
      } else blocks();
    } else if (marker === 0x2c) {
      skip(8); const flags = byte(); if (flags & 128) skip(3 * (2 ** ((flags & 7) + 1)));
      byte(); blocks(); frames++; durationMs += delay; delay = 100;
      if (frames > 3000) throw new Error('GIF çok uzun.');
    } else throw new Error('GIF verisi geçersiz.');
  }
  if (frames < 2) throw new Error('Hareketli bir GIF seç.');
  return { width, height, durationMs, frames };
}
export function decodeBase64(value: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const output = new Uint8Array(Math.floor(value.length * 3 / 4)); let count = 0;
  let buffer = 0, bits = 0;
  for (const char of value) { const n = alphabet.indexOf(char); if (n < 0) continue; buffer = (buffer << 6) | n; bits += 6; if (bits >= 8) { bits -= 8; output[count++] = (buffer >> bits) & 255; } }
  return output.slice(0, count);
}
export function giphyMediaUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !/(^|\.)giphy\.com$/.test(url.hostname) || !url.pathname.endsWith('.gif')) throw new Error('GIF kaynağı geçersiz.');
  return url.toString();
}
