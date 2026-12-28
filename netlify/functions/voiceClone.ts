import { GoogleGenAI } from '@google/genai';

/**
 * Shared Gemini Voice Replication helpers used by both the Netlify
 * functions and the local Express server. The API key stays server-side.
 * Audio payloads are never logged.
 */

export const CUSTOM_VOICE_ID_PATTERN = /^voice_[A-Za-z0-9_-]+$/;
export const CLONE_MODEL = 'gemini-3.8-flash-tts';
// 30s of 24kHz mono 16-bit WAV is ~1.44 MB -> ~1.92 MB base64. Allow headroom.
const MAX_AUDIO_BASE64_LENGTH = 3_000_000;

export function isCustomVoiceId(voice: unknown): voice is string {
  return typeof voice === 'string' && CUSTOM_VOICE_ID_PATTERN.test(voice);
}

function geminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: 'v1beta',
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

export interface VoiceCloneError {
  status: number;
  code:
    | 'paid_tier_required'
    | 'consent_mismatch'
    | 'speaker_mismatch'
    | 'quota_exceeded'
    | 'voice_not_found'
    | 'not_authentic'
    | 'voice_clone_failed';
  message: string;
}

/** Map Google errors to clear, actionable messages (never echo audio). */
export function mapVoiceCloneError(error: any, action: 'create' | 'synthesize' | 'delete'): VoiceCloneError {
  const raw = String(error?.message || '');
  const status = Number(error?.status) || 0;

  if (/paid tier|paid plan|tier 1|tier-1|billing|upgrade your|free tier|not available on the free/i.test(raw)) {
    return {
      status: 403,
      code: 'paid_tier_required',
      message:
        'Voice cloning requires a Paid Tier 1 or higher Gemini project. A free-tier API key cannot create or use cloned voices. Enable billing on the Google project behind GEMINI_API_KEY, then try again.',
    };
  }
  if (/consent/i.test(raw)) {
    return {
      status: 400,
      code: 'consent_mismatch',
      message:
        'Google could not verify the consent recording. Re-record it in a quiet room, reading the exact consent sentence word for word, in the same voice, microphone and room as the reference clip.',
    };
  }
  if (/speaker|mismatch|same (person|speaker)|verif/i.test(raw)) {
    return {
      status: 400,
      code: 'speaker_mismatch',
      message:
        'The two recordings do not sound like the same speaker, or the audio quality is too low. Re-record both clips yourself, on the same microphone, in the same quiet room.',
    };
  }
  if (status === 429 || /429|quota|RESOURCE_EXHAUSTED/i.test(raw)) {
    return {
      status: 429,
      code: 'quota_exceeded',
      message: 'Gemini quota limit reached for voice cloning. Please wait a little and try again.',
    };
  }
  if (status === 404 || /not found/i.test(raw)) {
    return {
      status: 404,
      code: 'voice_not_found',
      message:
        action === 'delete'
          ? 'This cloned voice was not found in your Google project (it may already be deleted or expired).'
          : 'This cloned voice was not found in your Google project. It may have expired (stored voices expire 1 year after last use) or been deleted — please create it again.',
    };
  }
  if (/synthid|watermark|synthetic|authentic/i.test(raw)) {
    return {
      status: 400,
      code: 'not_authentic',
      message:
        'Google rejected the recording because it does not sound like an authentic human recording. Record your real voice live; do not upload AI-generated speech.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    code: 'voice_clone_failed',
    message: raw
      ? `Voice cloning failed: ${raw.slice(0, 300)}`
      : 'Voice cloning failed. Please try again.',
  };
}

function validateAudioBase64(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value) {
    throw Object.assign(new Error(`${label} recording is missing. Please record or upload it first.`), { status: 400 });
  }
  if (value.length > MAX_AUDIO_BASE64_LENGTH) {
    throw Object.assign(new Error(`${label} recording is too large. Keep it under 30 seconds.`), { status: 400 });
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(value)) {
    throw Object.assign(new Error(`${label} recording is not valid audio data.`), { status: 400 });
  }
  return value;
}

export async function createClonedVoice(
  apiKey: string,
  input: { name?: unknown; sourceAudioBase64?: unknown; consentAudioBase64?: unknown },
): Promise<{ id: string; name: string; expireTime?: string }> {
  const name =
    typeof input.name === 'string' && input.name.trim()
      ? input.name.trim().slice(0, 80)
      : 'My Voice';
  const source = validateAudioBase64(input.sourceAudioBase64, 'Reference');
  const consent = validateAudioBase64(input.consentAudioBase64, 'Consent');

  const ai = geminiClient(apiKey);
  const voice = await ai.voices.create({
    store: true,
    voice: {
      model: CLONE_MODEL,
      type: 'replicated',
      display_name: name,
      replicated: {
        source_audio: { mime_type: 'audio/wav', data: source },
        consent_audio: { mime_type: 'audio/wav', data: consent },
      },
    },
  });

  if (!voice.id || !isCustomVoiceId(voice.id)) {
    throw Object.assign(new Error('Google did not return a voice ID. Please try creating the voice again.'), { status: 502 });
  }
  return { id: voice.id, name: voice.display_name || name, expireTime: voice.expire_time };
}

export async function deleteClonedVoice(apiKey: string, id: string): Promise<void> {
  if (!isCustomVoiceId(id)) {
    throw Object.assign(new Error('Invalid voice ID.'), { status: 400 });
  }
  const ai = geminiClient(apiKey);
  await ai.voices.delete(id);
}

/** Synthesize one chunk with a cloned voice via the Interactions API. */
export async function synthesizeWithClonedVoice(
  apiKey: string,
  input: { text: string; voiceId: string; style: string },
): Promise<string> {
  const ai = geminiClient(apiKey);
  const interaction = await ai.interactions.create({
    model: CLONE_MODEL,
    input: [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text: input.text,
            annotations: [{ type: 'speech_metadata', style: input.style }],
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: input.voiceId }],
    },
  });
  const data = interaction.output_audio?.data;
  if (!data) {
    throw Object.assign(new Error('The cloned-voice model did not return audio. Please try again.'), { status: 502 });
  }
  return data;
}
