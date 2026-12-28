/**
 * Convert any browser-decodable audio (webm/opus recording, mp3, m4a, wav…)
 * to the format Gemini Voice Replication recommends: 24 kHz mono 16-bit WAV.
 */

export const CLONE_SAMPLE_RATE = 24000;

export interface ConvertedClip {
  blob: Blob;
  base64: string;
  durationSeconds: number;
}

/** Encode mono Float32 samples (-1..1) as a 16-bit PCM WAV blob. Pure + testable. */
export function encodeWavPcm16(samples: Float32Array, sampleRate = CLONE_SAMPLE_RATE): Blob {
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true); // byte rate
  view.setUint16(32, bytesPerSample, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * bytesPerSample, Math.round(clamped * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function validateClipDuration(
  kind: 'reference' | 'consent',
  durationSeconds: number,
): string | null {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return 'Could not read this audio. Please record or upload it again.';
  }
  if (kind === 'reference') {
    if (durationSeconds < 10) {
      return `Reference clip is ${durationSeconds.toFixed(1)}s — it must be at least 10 seconds. Please record a little longer.`;
    }
    if (durationSeconds > 30) {
      return `Reference clip is ${durationSeconds.toFixed(1)}s — it must be 30 seconds or shorter. Please trim or re-record it.`;
    }
  } else {
    if (durationSeconds < 3) {
      return `Consent clip is ${durationSeconds.toFixed(1)}s — too short. Please read the full consent sentence slowly.`;
    }
    if (durationSeconds > 30) {
      return `Consent clip is ${durationSeconds.toFixed(1)}s — it must be 30 seconds or shorter. Please read only the consent sentence.`;
    }
  }
  return null;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decode an audio blob/file, downmix to mono, resample to 24 kHz and
 * re-encode as 16-bit WAV. Throws a clear English error on unreadable audio.
 */
export async function convertAudioToWav24k(input: Blob): Promise<ConvertedClip> {
  const arrayBuffer = await input.arrayBuffer();
  const decodeContext = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeContext.decodeAudioData(arrayBuffer);
  } catch {
    throw new Error('This audio file could not be read. Please use a WAV, MP3, M4A or WebM recording.');
  } finally {
    await decodeContext.close().catch(() => undefined);
  }

  const durationSeconds = decoded.duration;
  const frameCount = Math.max(1, Math.ceil(durationSeconds * CLONE_SAMPLE_RATE));
  const offline = new OfflineAudioContext(1, frameCount, CLONE_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);

  const blob = encodeWavPcm16(samples, CLONE_SAMPLE_RATE);
  return { blob, base64: await blobToBase64(blob), durationSeconds };
}
