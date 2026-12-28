/**
 * Merge several generated speech parts into one WAV file.
 *
 * Fast path: parse each part as a RIFF/WAVE container, verify every
 * part shares the same format (audio format, channels, sample rate,
 * bits per sample), and concatenate the `data` chunks under one
 * canonical 44-byte header.
 *
 * Fallback (browser only): if a part is not a plain WAV container,
 * decode each part with WebAudio and re-encode as 16-bit PCM WAV.
 */

interface ParsedWav {
  audioFormat: number;
  channelCount: number;
  sampleRate: number;
  bitsPerSample: number;
  data: Uint8Array;
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode(...bytes.subarray(index, index + step));
  }
  return btoa(binary);
}

function readTag(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
}

export function parseWav(bytes: Uint8Array): ParsedWav {
  if (bytes.length < 44 || readTag(bytes, 0) !== 'RIFF' || readTag(bytes, 8) !== 'WAVE') {
    throw new Error('Audio part is not a WAV file.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fmt: Omit<ParsedWav, 'data'> | null = null;
  let data: Uint8Array | null = null;

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const tag = readTag(bytes, offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (tag === 'fmt ' && size >= 16) {
      fmt = {
        audioFormat: view.getUint16(start, true),
        channelCount: view.getUint16(start + 2, true),
        sampleRate: view.getUint32(start + 4, true),
        bitsPerSample: view.getUint16(start + 14, true),
      };
    } else if (tag === 'data') {
      data = bytes.subarray(start, Math.min(start + size, bytes.length));
    }
    // RIFF chunks are word-aligned.
    offset = start + size + (size % 2);
  }

  if (!fmt || !data || data.length === 0) {
    throw new Error('Audio part is missing WAV format or data.');
  }
  return { ...fmt, data };
}

function buildWav(format: Omit<ParsedWav, 'data'>, data: Uint8Array): Uint8Array {
  const bytesPerSample = Math.ceil(format.bitsPerSample / 8);
  const blockAlign = format.channelCount * bytesPerSample;
  const buffer = new ArrayBuffer(44 + data.length);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const writeTag = (offset: number, tag: string) => {
    for (let index = 0; index < 4; index += 1) view.setUint8(offset + index, tag.charCodeAt(index));
  };

  writeTag(0, 'RIFF');
  view.setUint32(4, 36 + data.length, true);
  writeTag(8, 'WAVE');
  writeTag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format.audioFormat, true);
  view.setUint16(22, format.channelCount, true);
  view.setUint32(24, format.sampleRate, true);
  view.setUint32(28, format.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, format.bitsPerSample, true);
  writeTag(36, 'data');
  view.setUint32(40, data.length, true);
  bytes.set(data, 44);
  return bytes;
}

/** Pure WAV concatenation. Throws a clear error on format mismatch. */
export function mergeWavBytes(parts: Uint8Array[]): Uint8Array {
  if (parts.length === 0) throw new Error('No audio parts to merge.');
  const parsed = parts.map(parseWav);
  const first = parsed[0];
  for (const part of parsed.slice(1)) {
    if (
      part.audioFormat !== first.audioFormat
      || part.channelCount !== first.channelCount
      || part.sampleRate !== first.sampleRate
      || part.bitsPerSample !== first.bitsPerSample
    ) {
      throw new Error(
        `Audio parts have different formats (${first.sampleRate}Hz/${first.channelCount}ch vs ${part.sampleRate}Hz/${part.channelCount}ch) and cannot be merged directly.`
      );
    }
  }
  const totalLength = parsed.reduce((sum, part) => sum + part.data.length, 0);
  const data = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parsed) {
    data.set(part.data, offset);
    offset += part.data.length;
  }
  return buildWav(first, data);
}

async function mergeWithWebAudio(parts: Uint8Array[]): Promise<Uint8Array> {
  const decoder = new AudioContext();
  try {
    const buffers: AudioBuffer[] = [];
    for (const part of parts) {
      const copy = part.slice().buffer as ArrayBuffer;
      buffers.push(await decoder.decodeAudioData(copy));
    }
    const sampleRate = buffers[0].sampleRate;
    const channelCount = Math.min(2, Math.max(...buffers.map((buffer) => buffer.numberOfChannels)));
    const totalFrames = buffers.reduce(
      (sum, buffer) => sum + Math.round(buffer.duration * sampleRate),
      0
    );
    const offline = new OfflineAudioContext(channelCount, totalFrames, sampleRate);
    let cursor = 0;
    for (const buffer of buffers) {
      const source = offline.createBufferSource();
      source.buffer = buffer;
      source.connect(offline.destination);
      source.start(cursor);
      cursor += buffer.duration;
    }
    const rendered = await offline.startRendering();

    const frameCount = rendered.length;
    const data = new Uint8Array(frameCount * channelCount * 2);
    const view = new DataView(data.buffer);
    const channels = Array.from({ length: channelCount }, (_, index) =>
      rendered.getChannelData(Math.min(index, rendered.numberOfChannels - 1))
    );
    let offset = 0;
    for (let frame = 0; frame < frameCount; frame += 1) {
      for (let channel = 0; channel < channelCount; channel += 1) {
        const sample = Math.max(-1, Math.min(1, channels[channel][frame]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    return buildWav(
      { audioFormat: 1, channelCount, sampleRate, bitsPerSample: 16 },
      data
    );
  } finally {
    await decoder.close();
  }
}

/** Merge base64 audio parts into one base64 WAV string. */
export async function mergeAudioPartsBase64(partsBase64: string[]): Promise<string> {
  if (partsBase64.length === 0) throw new Error('No audio parts to merge.');
  if (partsBase64.length === 1) return partsBase64[0];
  const parts = partsBase64.map(base64ToBytes);
  try {
    return bytesToBase64(mergeWavBytes(parts));
  } catch (wavError) {
    if (typeof AudioContext === 'undefined') throw wavError;
    return bytesToBase64(await mergeWithWebAudio(parts));
  }
}
