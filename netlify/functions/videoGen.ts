import { GoogleGenAI } from '@google/genai';

/**
 * Shared Gemini Omni video generation used by the Netlify function and the
 * local Express server. The API key stays server-side; image/video payloads
 * are never logged.
 *
 * Model: gemini-omni-1.2-flash via the Interactions API (v1beta).
 * Reference images go in the input list as {type:'image', data, mime_type};
 * aspect ratio / resolution / duration go in response_format; extension is
 * stateful via previous_interaction_id. The generated video returns inline
 * as interaction.output_video.data (base64).
 */

export const VIDEO_MODEL = 'gemini-omni-1.2-flash';

const MAX_IMAGES = 6;
const MAX_IMAGE_BASE64_LENGTH = 4_000_000; // ~3 MB per image
const MAX_SCRIPT_LENGTH = 4000;
const ASPECT_RATIOS = ['16:9', '9:16'] as const;
const RESOLUTIONS = ['360p', '720p', '1080p'] as const;
const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export interface VideoRequest {
  script?: unknown;
  images?: unknown;
  aspectRatio?: unknown;
  resolution?: unknown;
  durationSeconds?: unknown;
  previousInteractionId?: unknown;
}

export interface VideoResult {
  videoBase64: string;
  mimeType: string;
  interactionId: string;
  modelUsed: string;
}

export interface VideoError {
  status: number;
  code:
    | 'paid_tier_required'
    | 'quota_exceeded'
    | 'invalid_api_key'
    | 'bad_request'
    | 'video_generation_failed';
  message: string;
}

function badRequest(message: string): Error {
  return Object.assign(new Error(message), { status: 400, code: 'bad_request' });
}

/** Map Google errors to clear messages; never echo payloads or the key. */
export function mapVideoError(error: any): VideoError {
  const raw = String(error?.message || '');
  const status = Number(error?.status) || 0;

  if (
    /paid tier|paid plan|tier 1|tier-1|billing|upgrade your|free tier|not available on the free|PERMISSION_DENIED/i.test(raw) ||
    status === 403
  ) {
    return {
      status: 403,
      code: 'paid_tier_required',
      message:
        'Video generation requires a paid Gemini API plan. Enable billing on the Google project behind GEMINI_API_KEY, then try again.',
    };
  }
  if (/api key not valid|invalid api key|API_KEY_INVALID|UNAUTHENTICATED/i.test(raw) || status === 401) {
    return {
      status: 401,
      code: 'invalid_api_key',
      message: 'The Gemini API key is invalid. Check GEMINI_API_KEY and try again.',
    };
  }
  if (status === 429 || /429|quota|RESOURCE_EXHAUSTED/i.test(raw)) {
    return {
      status: 429,
      code: 'quota_exceeded',
      message: 'Gemini quota limit reached for video generation. Please wait a little and try again.',
    };
  }
  if (status === 400 || /INVALID_ARGUMENT/i.test(raw)) {
    return {
      status: 400,
      code: 'bad_request',
      message: raw
        ? `The video request was rejected: ${raw.slice(0, 300)}`
        : 'The video request was rejected. Check the script and settings, then try again.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    code: 'video_generation_failed',
    message: raw
      ? `Video generation failed: ${raw.slice(0, 300)}`
      : 'Video generation failed. Please try again.',
  };
}

function validateImages(value: unknown): { data: string; mimeType: string }[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw badRequest('Reference images must be a list.');
  if (value.length > MAX_IMAGES) {
    throw badRequest(`Use at most ${MAX_IMAGES} reference images.`);
  }
  return value.map((item: any, index: number) => {
    const data = item?.data;
    const mimeType = item?.mimeType;
    if (typeof data !== 'string' || !data) {
      throw badRequest(`Reference image ${index + 1} is missing.`);
    }
    if (data.length > MAX_IMAGE_BASE64_LENGTH) {
      throw badRequest(`Reference image ${index + 1} is too large. Keep each image under 3 MB.`);
    }
    if (!/^[A-Za-z0-9+/=\s]+$/.test(data)) {
      throw badRequest(`Reference image ${index + 1} is not valid image data.`);
    }
    if (typeof mimeType !== 'string' || !IMAGE_MIME_TYPES.includes(mimeType)) {
      throw badRequest(`Reference image ${index + 1} must be a PNG, JPEG or WebP image.`);
    }
    return { data, mimeType };
  });
}

/**
 * Wrap the user's scene script with consistency rules while keeping their
 * dialogue verbatim.
 */
export function buildVideoPrompt(script: string, hasReferences: boolean, isExtend: boolean): string {
  const lines: string[] = [];
  if (isExtend) {
    lines.push(
      'Extend the previous video seamlessly: the new part must start exactly where the previous clip ended — same characters, same faces, same outfits, same place, same lighting and camera direction. Nobody appears from nowhere and nobody disappears.',
    );
  }
  if (hasReferences) {
    lines.push(
      'The reference images show the exact characters. Keep every character\'s face, hairstyle and outfit identical to the reference images in every frame.',
    );
  }
  lines.push(
    'Keep the exact number of people the script describes — never add extra people, never duplicate a character, and never let anyone vanish. The person speaking must be seen speaking, with mouth movement matching the dialogue. Speak the dialogue exactly as written, word for word, in its original language. No text, no subtitles, no logo and no watermark in the video. Single continuous shot, no scene cuts.',
  );
  lines.push('Scene script:');
  lines.push(script.trim());
  return lines.join('\n');
}

export async function generateVideo(apiKey: string, input: VideoRequest): Promise<VideoResult> {
  const script = input.script;
  if (typeof script !== 'string' || !script.trim()) {
    throw badRequest('Write the scene script first.');
  }
  if (script.length > MAX_SCRIPT_LENGTH) {
    throw badRequest(`Keep the scene script under ${MAX_SCRIPT_LENGTH} characters.`);
  }
  const aspectRatio = ASPECT_RATIOS.includes(input.aspectRatio as any)
    ? (input.aspectRatio as string)
    : '16:9';
  const resolution = RESOLUTIONS.includes(input.resolution as any)
    ? (input.resolution as string)
    : '720p';
  const previousInteractionId =
    typeof input.previousInteractionId === 'string' && input.previousInteractionId.trim()
      ? input.previousInteractionId.trim().slice(0, 200)
      : undefined;
  const isExtend = Boolean(previousInteractionId);
  // Extension turns are capped at 10 seconds by the model.
  const maxDuration = isExtend ? 10 : 15;
  const durationSeconds = Math.min(
    maxDuration,
    Math.max(3, Math.round(Number(input.durationSeconds) || 10)),
  );
  const images = validateImages(input.images);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: 'v1beta',
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });

  const prompt = buildVideoPrompt(script, images.length > 0, isExtend);
  const interaction = await ai.interactions.create({
    model: VIDEO_MODEL,
    input: [
      ...images.map((image) => ({
        type: 'image' as const,
        data: image.data,
        mime_type: image.mimeType,
      })),
      { type: 'text' as const, text: prompt },
    ],
    ...(previousInteractionId
      ? { previous_interaction_id: previousInteractionId }
      : {}),
    response_format: {
      type: 'video',
      aspect_ratio: aspectRatio,
      resolution,
      duration: `${durationSeconds}s`,
    },
  } as any);

  const video = (interaction as any).output_video;
  if (!video?.data) {
    throw Object.assign(
      new Error('The video model did not return a video. Please try again.'),
      { status: 502, code: 'video_generation_failed' },
    );
  }
  return {
    videoBase64: video.data,
    mimeType: video.mime_type || 'video/mp4',
    interactionId: String((interaction as any).id || ''),
    modelUsed: VIDEO_MODEL,
  };
}
