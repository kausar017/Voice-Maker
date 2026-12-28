/**
 * Helpers for 1–2 minute story scripts: chunking for TTS requests,
 * duration estimation, and a simple sentence-timed SRT export.
 * Timing is an estimate based on speaking rate — it is a starting
 * point for video editing, not frame-accurate alignment.
 */

export const MAX_CHUNK_CHARS = 550;

const BENGALI_RANGE = /[\u0980-\u09FF]/;

export function containsBengali(text: string): boolean {
  return BENGALI_RANGE.test(text);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/** Rough spoken duration: ~130 words/min Bengali, ~150 words/min English. */
export function estimateDurationSeconds(text: string): number {
  const words = countWords(text);
  if (words === 0) return 0;
  const wordsPerMinute = containsBengali(text) ? 130 : 150;
  return Math.max(1, Math.round((words / wordsPerMinute) * 60));
}

export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

/**
 * Split a long script into TTS-sized chunks on sentence boundaries
 * (Bengali danda ।, ., !, ?, … and line breaks). A single sentence
 * longer than the limit is split on spaces as a last resort.
 */
export function splitScriptIntoChunks(text: string, maxChars = MAX_CHUNK_CHARS): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const sentences = normalized
    .split(/(?<=[।.!?…])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      pushCurrent();
      let rest = sentence;
      while (rest.length > maxChars) {
        let cut = rest.lastIndexOf(' ', maxChars);
        if (cut < maxChars * 0.4) cut = maxChars;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) current = rest;
      continue;
    }
    if (current && current.length + 1 + sentence.length > maxChars) {
      pushCurrent();
    }
    current = current ? `${current} ${sentence}` : sentence;
  }
  pushCurrent();
  return chunks;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[।.!?…])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function formatSrtTime(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = Math.floor(safe % 60);
  const millis = Math.round((safe - Math.floor(safe)) * 1000);
  const pad = (value: number, length = 2) => String(value).padStart(length, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(millis, 3)}`;
}

/**
 * Build an SRT subtitle file from the script. Each sentence gets a
 * share of the estimated total duration proportional to its length.
 */
export function buildSrtSubtitles(text: string, totalSeconds?: number): string {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return '';
  const duration = totalSeconds && totalSeconds > 0 ? totalSeconds : estimateDurationSeconds(text);
  const totalChars = sentences.reduce((sum, sentence) => sum + sentence.length, 0) || 1;

  let cursor = 0;
  const blocks = sentences.map((sentence, index) => {
    const share = (sentence.length / totalChars) * duration;
    const start = cursor;
    const end = index === sentences.length - 1 ? duration : cursor + share;
    cursor = end;
    return `${index + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(Math.max(end, start + 0.4))}\n${sentence}`;
  });
  return `${blocks.join('\n\n')}\n`;
}
