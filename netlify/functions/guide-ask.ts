import { GoogleGenAI } from '@google/genai';

type NetlifyEvent = { httpMethod: string; body: string | null };
type NetlifyResponse = { statusCode: number; headers: Record<string, string>; body: string };
type ChatInputMessage = { role: 'user' | 'assistant'; content: string; imageDataUrl?: string };

// Ask AI runs on the same Gemini key as TTS/music (GEMINI_API_KEY).
// It previously used OPENAI_API_KEY, which expired in the Netlify env and
// could not be rotated (the site lives in another team's account).
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.8-flash';
const CHAT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';
const SPEECH_MODEL = process.env.GEMINI_SPEECH_MODEL || 'gemini-3.8-flash-tts';

const SYSTEM_PROMPT = "You are the built-in Ask AI assistant inside Voice-Maker, a text-to-speech studio by Kausar Mia. Your main job is helping the user use Voice-Maker and giving content ideas. Voice-Maker features: type or paste a script (Bengali or English) in TTS Studio; long 1-2 minute scripts are automatically split into parts, generated part by part, and merged into one downloadable audio; 5 voices (Kore female warm, Puck male energetic, Zephyr clear, Fenrir deep male, Charon cinematic male); an expression dropdown with 31 emotions grouped as General, Joy & Laughter, Sadness & Crying, Fear & Mystery, Anger & Power, and Calm & Love (including Funny Comedy, laughing, crying, sorrow/pain, heartbroken, angry, whisper, villain, romantic), plus an intensity control (mild/normal/strong); expression chips like <laugh> and <breath>; My Voice cloning lives in its own My Voice tab (separate from TTS Studio): record/upload a 10-30 second reference clip of your own voice plus a consent recording reading the exact sentence shown in the app (English by default: \"I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model.\"; Bengali/Hindi/Arabic/Spanish options available), same microphone and quiet room for both, tick the own-voice consent checkbox, then Create my voice — this requires a Paid Tier 1 or higher Gemini project and does not work on the free tier (the app shows a toast and keeps the recordings for retry); the My Voice tab also has its own Create Audio With Your Voice studio below the saved voices — same script editor, expression chips, background music, 31-emotion dropdown with intensity, player and script/subtitle export as TTS Studio, but it generates only with a cloned voice (with no cloned voice yet, Generate shows a toast to create one first); cloned voices also appear in Choose a Voice in TTS Studio with a My Voice badge and in the saved voices list, work with every expression/intensity, are stored in the Google project up to 1 year from last use, and can be deleted in the My Voice tab; optional AI or uploaded background music mixed under the voice; History keeps generated audio in the browser; Export buttons download the script as .txt and estimated-timing subtitles as .srt for video making. There is no video generation inside Voice-Maker. Recommend Fenrir or Charon with the Mystery/Horror expression for mystery stories, Puck with Funny Comedy or Laughing for comedy, and Kore or Charon with Sad, Sorrow & Pain, Crying or Heartbroken for emotional stories; suggest strong intensity for dramatic scenes and mild for natural narration. When asked for a story idea or script, give an original 1-2 minute script (about 130-260 Bengali words) with a strong first-line hook and a twist ending, ready to paste into TTS Studio. Answer in the same language as the user; if they write Bengali or Roman Bangla, reply in Bengali script. You can also analyze attached images. Be clear about uncertainty and never claim to have generated an image unless an image-generation result is provided.";

function jsonResponse(statusCode: number, payload: Record<string, unknown>): NetlifyResponse {
  return { statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(payload) };
}

function createClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

class AskAiError extends Error {
  status: number;
  detail?: string;
  constructor(status: number, message: string, detail?: string) { super(message); this.status = status; this.detail = detail; }
}

function sanitizedDetail(error: any): string {
  const status = Number(error?.status || error?.code || 0);
  const message = String(error?.message || '').slice(0, 300)
    .replace(/AIza[0-9A-Za-z_-]+/g, '[redacted]')
    .replace(/\b\d{9,}\b/g, '[redacted]');
  return status ? `${status}: ${message}` : message;
}

/** Map Gemini provider errors to clear English messages. Never leaks keys. */
function mapGeminiError(error: any, feature: string): AskAiError {
  const status = Number(error?.status || error?.code || 0);
  const message = String(error?.message || '');
  if (status === 429 || /429|quota|RESOURCE_EXHAUSTED|rate.?limit/i.test(message)) {
    if (feature === 'image') {
      return new AskAiError(429, 'Image generation needs a billing-enabled (paid) Gemini project — it is not available on the free tier. Chat and voice features still work.');
    }
    return new AskAiError(429, 'Ask AI request limit reached. Please wait a little and try again.');
  }
  if (status === 401 || status === 403 || /API key|api_key|permission|unauthenticated/i.test(message)) {
    return new AskAiError(503, 'The Gemini API key on the server is invalid, expired, or not allowed for this feature. Ask the site owner to check GEMINI_API_KEY.');
  }
  if (status === 404 || /not found|not supported/i.test(message)) {
    return new AskAiError(503, 'The configured Gemini model is not available for this API key. Ask the site owner to check the model settings.');
  }
  if (status === 400) {
    return new AskAiError(400, 'Gemini could not process that request. Try a shorter message or a different attachment.');
  }
  return new AskAiError(502, 'Ask AI could not reach Gemini. Please try again in a moment.', sanitizedDetail(error));
}

function responseText(response: any): string {
  const parts = response?.candidates?.[0]?.content?.parts || [];
  return parts.filter((p: any) => typeof p?.text === 'string' && !p.thought).map((p: any) => p.text).join('').trim();
}

async function generateChat(ai: GoogleGenAI, contents: any[], systemInstruction?: string, preferredModels?: string[]) {
  const models = preferredModels || (process.env.GEMINI_CHAT_MODEL ? [CHAT_MODEL] : [CHAT_MODEL, CHAT_FALLBACK_MODEL]);
  let lastError: any;
  for (const model of models) {
    try {
      return await ai.models.generateContent({
        model,
        contents,
        config: { ...(systemInstruction ? { systemInstruction } : {}), maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: 'low' as any } },
      });
    } catch (error: any) {
      lastError = error;
      const status = Number(error?.status || error?.code || 0);
      const retryable = status !== 401 && status !== 403;
      if (!retryable) throw error;
    }
  }
  throw lastError;
}

async function handleChat(ai: GoogleGenAI, body: Record<string, any>): Promise<NetlifyResponse> {
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return jsonResponse(400, { error: 'Send a message to start the conversation.' });
  }
  const messages: ChatInputMessage[] = body.messages.slice(-12).map((message: any) => {
    if ((message.role !== 'user' && message.role !== 'assistant') || typeof message.content !== 'string') {
      throw new AskAiError(400, 'Conversation contains an invalid message.');
    }
    if (message.content.length > 12000) throw new AskAiError(400, 'Messages must be 12,000 characters or shorter.');
    if (message.imageDataUrl !== undefined && (
      message.role !== 'user' || typeof message.imageDataUrl !== 'string'
      || !/^data:image\/(jpeg|png|webp|gif);base64,/i.test(message.imageDataUrl)
      || message.imageDataUrl.length > 3_500_000
    )) {
      throw new AskAiError(400, 'The attached image is not supported or is too large.');
    }
    return { role: message.role, content: message.content, imageDataUrl: message.imageDataUrl };
  });

  // Gemini roles are user/model; history must not start with a model turn.
  const trimmed = [...messages];
  while (trimmed.length > 1 && trimmed[0].role === 'assistant') trimmed.shift();

  const contents = trimmed.map((message) => {
    const parts: any[] = [{ text: message.content || ' ' }];
    if (message.imageDataUrl) {
      const match = message.imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/i);
      if (match) parts.push({ inlineData: { mimeType: match[1].toLowerCase(), data: match[2] } });
    }
    return { role: message.role === 'assistant' ? 'model' : 'user', parts };
  });

  let response;
  try { response = await generateChat(ai, contents, SYSTEM_PROMPT); }
  catch (error) { throw mapGeminiError(error, 'chat'); }
  const answer = responseText(response);
  if (!answer) return jsonResponse(502, { error: 'Ask AI returned an empty response. Please try again.' });
  return jsonResponse(200, { answer });
}

async function handleImage(ai: GoogleGenAI, body: Record<string, any>): Promise<NetlifyResponse> {
  if (typeof body.prompt !== 'string' || !body.prompt.trim()) {
    return jsonResponse(400, { error: 'Describe the image you want to create.' });
  }
  if (body.prompt.length > 4000) return jsonResponse(400, { error: 'Image prompts must be 4,000 characters or shorter.' });
  let response;
  try {
    response = await ai.models.generateContent({
      model: IMAGE_MODEL,
      contents: [{ role: 'user', parts: [{ text: body.prompt.trim() }] }],
      config: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '1:1' } },
    });
  } catch (error) { throw mapGeminiError(error, 'image'); }
  const parts = response?.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find((p: any) => p?.inlineData?.data && !p.thought);
  if (!imagePart) return jsonResponse(502, { error: 'Gemini did not return an image. Try describing it differently.' });
  return jsonResponse(200, { imageBase64: imagePart.inlineData!.data, mimeType: imagePart.inlineData!.mimeType || 'image/png' });
}

async function handleTranscription(ai: GoogleGenAI, body: Record<string, any>): Promise<NetlifyResponse> {
  if (typeof body.audioBase64 !== 'string' || !body.audioBase64 || body.audioBase64.length > 5_600_000) {
    return jsonResponse(400, { error: 'Record a shorter voice message and try again.' });
  }
  const allowed = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav']);
  const mimeType = allowed.has(body.mimeType) ? body.mimeType : 'audio/webm';
  let response;
  try {
    response = await generateChat(ai, [{
      role: 'user',
      parts: [
        { inlineData: { mimeType, data: body.audioBase64 } },
        { text: 'Transcribe this audio exactly, in the same language the speaker uses (Bengali speech must be transcribed in Bengali script). Return only the transcript text, with no explanation, labels, or quotation marks. If there is no speech, return an empty response.' },
      ],
    }], undefined, [CHAT_FALLBACK_MODEL, CHAT_MODEL]);
  } catch (error) { throw mapGeminiError(error, 'transcribe'); }
  return jsonResponse(200, { text: responseText(response) });
}

async function handleSpeech(ai: GoogleGenAI, body: Record<string, any>): Promise<NetlifyResponse> {
  if (typeof body.text !== 'string' || !body.text.trim()) {
    return jsonResponse(400, { error: 'There is no text to speak.' });
  }
  if (body.text.length > 2000) {
    return jsonResponse(400, { error: 'This response is too long to read aloud. Try Listen on a shorter reply.' });
  }
  let response;
  try {
    response = await ai.models.generateContent({
      model: SPEECH_MODEL,
      contents: [{
        role: 'user',
        parts: [{ text: body.text.trim(), speechMetadata: { style: 'Speak naturally and conversationally in the same language as the text.' } }],
      }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
      },
    });
  } catch (error) { throw mapGeminiError(error, 'speak'); }
  const audioPart = (response?.candidates?.[0]?.content?.parts || []).find((p: any) => p?.inlineData?.data);
  if (!audioPart) return jsonResponse(502, { error: 'Could not create spoken audio. Please try again.' });
  return jsonResponse(200, { audioBase64: audioPart.inlineData!.data, mimeType: audioPart.inlineData!.mimeType || 'audio/wav' });
}

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'Method not allowed.' });
  const ai = createClient();
  if (!ai) return jsonResponse(503, { error: 'Ask AI is not configured. Set GEMINI_API_KEY on the server.' });
  try {
    const body = JSON.parse(event.body || '{}') as Record<string, any>;
    switch (body.action || 'chat') {
      case 'chat': return await handleChat(ai, body);
      case 'image': return await handleImage(ai, body);
      case 'transcribe': return await handleTranscription(ai, body);
      case 'speak': return await handleSpeech(ai, body);
      default: return jsonResponse(400, { error: 'Unknown Ask AI action.' });
    }
  } catch (error: unknown) {
    if (error instanceof AskAiError) return jsonResponse(error.status, { error: error.message, ...(error.detail ? { detail: error.detail } : {}) });
    console.error('Ask AI request failed:', error instanceof Error ? error.message : error);
    return jsonResponse(502, { error: 'Ask AI request failed. Please try again in a moment.' });
  }
}
