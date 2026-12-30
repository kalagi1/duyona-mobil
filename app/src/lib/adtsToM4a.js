// ADTS (.aac) kayıtlarını, sesi yeniden kodlamadan .m4a kutusuna taşır.
// ADTS'de zaman tablosu yoktur; Android oynatıcısı bu yüzden her sarmada başa döner.
const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
const FRAME_SAMPLES = 1024;

const u16 = (n) => [(n >>> 8) & 255, n & 255];
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (value) => Array.from(value, (char) => char.charCodeAt(0));
const zeros = (count) => new Array(count).fill(0);
const box = (type, ...parts) => {
  const body = [].concat(...parts);
  return [...u32(body.length + 8), ...text(type), ...body];
};
const MATRIX = [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824].flatMap(u32);

function readFrames(bytes) {
  let position = 0;
  // Bazı dosyaların başında ID3 etiketi bulunur.
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    position = 10 + ((bytes[6] & 127) << 21 | (bytes[7] & 127) << 14 | (bytes[8] & 127) << 7 | (bytes[9] & 127));
  }
  const frames = [];
  let format = null;
  while (position + 7 <= bytes.length) {
    if (bytes[position] !== 0xff || (bytes[position + 1] & 0xf6) !== 0xf0) return null;
    const headerSize = bytes[position + 1] & 1 ? 7 : 9;
    const profile = bytes[position + 2] >> 6;
    const rateIndex = (bytes[position + 2] >> 2) & 15;
    const channels = (bytes[position + 2] & 1) << 2 | bytes[position + 3] >> 6;
    const size = (bytes[position + 3] & 3) << 11 | bytes[position + 4] << 3 | bytes[position + 5] >> 5;
    const key = `${profile}:${rateIndex}:${channels}`;
    if (size <= headerSize || !RATES[rateIndex] || !channels || bytes[position + 6] & 3) return null;
    if (format && format.key !== key) return null;
    format = format || { key, profile, rateIndex, channels };
    if (position + size > bytes.length) break;
    frames.push([position + headerSize, size - headerSize]);
    position += size;
  }
  return frames.length ? { frames, ...format } : null;
}

export function adtsToM4a(bytes) {
  const audio = readFrames(bytes);
  if (!audio) return null;
  const { frames, profile, rateIndex, channels } = audio;
  const rate = RATES[rateIndex];
  const duration = frames.length * FRAME_SAMPLES;
  const dataSize = frames.reduce((total, frame) => total + frame[1], 0);
  const sizes = new Array(frames.length * 4);
  frames.forEach((frame, index) => u32(frame[1]).forEach((value, offset) => { sizes[index * 4 + offset] = value; }));

  const config = u16((profile + 1) << 11 | rateIndex << 7 | channels << 3);
  const decoder = [0x40, 0x15, 0, 0, 0, ...u32(0), ...u32(0), 5, config.length, ...config];
  const descriptor = [...u16(1), 0, 4, decoder.length, ...decoder, 6, 1, 2];
  const esds = box('esds', u32(0), [3, descriptor.length, ...descriptor]);
  const mp4a = box('mp4a', zeros(6), u16(1), zeros(8), u16(channels), u16(16), zeros(4), u16(rate), u16(0), esds);

  const ftyp = box('ftyp', text('M4A '), u32(0), text('M4A mp42isom'));
  const moov = (offset) => box('moov',
    box('mvhd', zeros(12), u32(rate), u32(duration), u32(65536), u16(256), zeros(10), MATRIX, zeros(24), u32(2)),
    box('trak',
      box('tkhd', u32(7), zeros(8), u32(1), zeros(4), u32(duration), zeros(12), u16(256), zeros(2), MATRIX, zeros(8)),
      box('mdia',
        box('mdhd', zeros(12), u32(rate), u32(duration), u16(0x55c4), zeros(2)),
        box('hdlr', zeros(8), text('soun'), zeros(13)),
        box('minf',
          box('smhd', zeros(8)),
          box('dinf', box('dref', zeros(4), u32(1), box('url ', u32(1)))),
          box('stbl',
            box('stsd', zeros(4), u32(1), mp4a),
            box('stts', zeros(4), u32(1), u32(frames.length), u32(FRAME_SAMPLES)),
            box('stsc', zeros(4), u32(1), u32(1), u32(frames.length), u32(1)),
            box('stsz', zeros(8), u32(frames.length), sizes),
            box('stco', zeros(4), u32(1), u32(offset)))))));

  const offset = ftyp.length + moov(0).length + 8;
  const head = [...ftyp, ...moov(offset), ...u32(dataSize + 8), ...text('mdat')];
  const output = new Uint8Array(head.length + dataSize);
  output.set(head);
  let position = head.length;
  frames.forEach(([start, size]) => {
    output.set(bytes.subarray(start, start + size), position);
    position += size;
  });
  return output;
}
