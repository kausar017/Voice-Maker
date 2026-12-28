type NetlifyEvent = {
  httpMethod: string;
  body: string | null;
};

type NetlifyResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
};

type ChatInputMessage = {
  role: 'user' | 'assistant';
  content: string;
  imageDataUrl?: string;
};

function jsonResponse(statusCode: number, payload: Record<string, unknown>): NetlifyResponse {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  };
}

async function openAIRequest(path: string, apiKey: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${apiKey}`);
  return fetch(`https://api.openai.com/v1/${path}`, { ...init, headers });
}

async function readOpenAIResponse(response: Response): Promise<Record<string, any>> {
  const data = await response.json().catch(() => ({})) as Record<string, any>;
  if (!response.ok) throw new Error(data.error?.message || 'The OpenAI request failed.');
  return data;
}

function jsonRequest(body: Record<string, unknown>): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function handleChat(body: Record<string, any>, apiKey: string): Promise<NetlifyResponse> {
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return jsonResponse(400, { error: 'Send a message to start the conversation.' });
  }

  const messages: ChatInputMessage[] = body.messages.slice(-12).map((message: any) => {
    if ((message.role !== 'user' && message.role !== 'assistant') || typeof message.content !== 'string') {
      throw new Error('Conversation contains an invalid message.');
    }
    if (message.content.length > 12000) throw new Error('Messages must be 12,000 characters or shorter.');
    if (message.imageDataUrl !== undefined && (
      message.role !== 'user'
      || typeof message.imageDataUrl !== 'string'
      || !/^data:image\/(jpeg|png|webp|gif);base64,/i.test(message.imageDataUrl)
      || message.imageDataUrl.length > 3_500_000
    )) {
      throw new Error('The attached image is not supported or is too large.');
    }
    return {
      role: message.role,
      content: message.content,
      imageDataUrl: message.imageDataUrl,
    };
  });

  const openAIMessages = [
    {
      role: 'system',
      content: 'You are the built-in Ask AI assistant inside Voice-Maker, a text-to-speech studio by Kausar Mia. Your main job is helping the user use Voice-Maker and giving content ideas. Voice-Maker features: type or paste a script (Bengali or English) in TTS Studio; long 1-2 minute scripts are automatically split into parts, generated part by part, and merged into one downloadable audio; 5 voices (Kore female warm, Puck male energetic, Zephyr clear, Fenrir deep male, Charon cinematic male); an expression dropdown with 31 emotions grouped as General, Joy & Laughter, Sadness & Crying, Fear & Mystery, Anger & Power, and Calm & Love (including Funny Comedy, laughing, crying, sorrow/pain, heartbroken, angry, whisper, villain, romantic), plus an intensity control (mild/normal/strong); expression chips like <laugh> and <breath>; My Voice cloning lives in its own My Voice tab (separate from TTS Studio): record/upload a 10-30 second reference clip of your own voice plus a consent recording reading the exact sentence shown in the app (English by default: "I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model."; Bengali/Hindi/Arabic/Spanish options available), same microphone and quiet room for both, tick the own-voice consent checkbox, then Create my voice — this requires a Paid Tier 1 or higher Gemini project and does not work on the free tier (the app shows a toast and keeps the recordings for retry); the My Voice tab also has its own Create Audio With Your Voice studio below the saved voices — same script editor, expression chips, background music, 31-emotion dropdown with intensity, player and script/subtitle export as TTS Studio, but it generates only with a cloned voice (with no cloned voice yet, Generate shows a toast to create one first); cloned voices also appear in Choose a Voice in TTS Studio with a My Voice badge and in the saved voices list, work with every expression/intensity, are stored in the Google project up to 1 year from last use, and can be deleted in the My Voice tab; optional AI or uploaded background music mixed under the voice; History keeps generated audio in the browser; Export buttons download the script as .txt and estimated-timing subtitles as .srt for video making. There is no video generation inside Voice-Maker. Recommend Fenrir or Charon with the Mystery/Horror expression for mystery stories, Puck with Funny Comedy or Laughing for comedy, and Kore or Charon with Sad, Sorrow & Pain, Crying or Heartbroken for emotional stories; suggest strong intensity for dramatic scenes and mild for natural narration. When asked for a story idea or script, give an original 1-2 minute script (about 130-260 Bengali words) with a strong first-line hook and a twist ending, ready to paste into TTS Studio. Answer in the same language as the user; if they write Bengali or Roman Bangla, reply in Bengali script. You can also analyze attached images. Be clear about uncertainty and never claim to have generated an image unless an image-generation result is provided.',
    },
    ...messages.map((message) => ({
      role: message.role,
      content: message.imageDataUrl
        ? [
            { type: 'text', text: message.content },
            { type: 'image_url', image_url: { url: message.imageDataUrl, detail: 'auto' } },
          ]
        : message.content,
    })),
  ];

  const response = await openAIRequest('chat/completions', apiKey, jsonRequest({
    model: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
    messages: openAIMessages,
    max_completion_tokens: 1600,
  }));
  const data = await readOpenAIResponse(response);
  const answer = data.choices?.[0]?.message?.content;
  if (typeof answer !== 'string' || !answer.trim()) {
    return jsonResponse(502, { error: 'OpenAI returned an empty response.' });
  }
  return jsonResponse(200, { answer });
}

async function handleImage(body: Record<string, any>, apiKey: string): Promise<NetlifyResponse> {
  if (typeof body.prompt !== 'string' || !body.prompt.trim()) {
    return jsonResponse(400, { error: 'Describe the image you want to create.' });
  }
  if (body.prompt.length > 4000) {
    return jsonResponse(400, { error: 'Image prompts must be 4,000 characters or shorter.' });
  }

  const response = await openAIRequest('images/generations', apiKey, jsonRequest({
    model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1',
    prompt: body.prompt.trim(),
    size: '1024x1024',
  }));
  const data = await readOpenAIResponse(response);
  const imageBase64 = data.data?.[0]?.b64_json;
  if (typeof imageBase64 !== 'string') {
    return jsonResponse(502, { error: 'OpenAI did not return an image.' });
  }
  return jsonResponse(200, { imageBase64, mimeType: 'image/png' });
}

async function handleTranscription(body: Record<string, any>, apiKey: string): Promise<NetlifyResponse> {
  if (typeof body.audioBase64 !== 'string' || body.audioBase64.length > 5_600_000) {
    return jsonResponse(400, { error: 'Record a shorter voice message and try again.' });
  }
  const audioBytes = Buffer.from(body.audioBase64, 'base64');
  if (audioBytes.length === 0 || audioBytes.length > 4 * 1024 * 1024) {
    return jsonResponse(400, { error: 'Record a shorter voice message and try again.' });
  }

  const allowedMimeTypes = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav']);
  const mimeType = allowedMimeTypes.has(body.mimeType) ? body.mimeType : 'audio/webm';
  const audioBuffer = new Uint8Array(audioBytes.length);
  audioBuffer.set(audioBytes);
  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: mimeType }), mimeType === 'audio/mp4' ? 'voice.m4a' : 'voice.webm');
  form.append('model', 'gpt-4o-mini-transcribe');

  const response = await openAIRequest('audio/transcriptions', apiKey, {
    method: 'POST',
    body: form,
  });
  const data = await readOpenAIResponse(response);
  return jsonResponse(200, { text: typeof data.text === 'string' ? data.text : '' });
}

async function handleSpeech(body: Record<string, any>, apiKey: string): Promise<NetlifyResponse> {
  if (typeof body.text !== 'string' || !body.text.trim()) {
    return jsonResponse(400, { error: 'There is no text to speak.' });
  }
  if (body.text.length > 4000) {
    return jsonResponse(400, { error: 'Responses over 4,000 characters cannot be read aloud.' });
  }

  const response = await openAIRequest('audio/speech', apiKey, jsonRequest({
    model: 'gpt-4o-mini-tts',
    voice: 'coral',
    input: body.text,
    instructions: 'Speak naturally and conversationally in the same language as the text.',
    response_format: 'mp3',
  }));
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as Record<string, any>;
    throw new Error(data.error?.message || 'Could not create spoken audio.');
  }
  const audioBase64 = Buffer.from(await response.arrayBuffer()).toString('base64');
  return jsonResponse(200, { audioBase64, mimeType: 'audio/mpeg' });
}

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return jsonResponse(503, { error: 'OpenAI is not configured. Set OPENAI_API_KEY on the server.' });
  }

  try {
    const body = JSON.parse(event.body || '{}') as Record<string, any>;
    switch (body.action || 'chat') {
      case 'chat':
        return await handleChat(body, apiKey);
      case 'image':
        return await handleImage(body, apiKey);
      case 'transcribe':
        return await handleTranscription(body, apiKey);
      case 'speak':
        return await handleSpeech(body, apiKey);
      default:
        return jsonResponse(400, { error: 'Unknown Ask AI action.' });
    }
  } catch (error: unknown) {
    console.error('OpenAI Ask AI request failed:', error);
    return jsonResponse(502, {
      error: error instanceof Error ? error.message : 'The OpenAI request failed.',
    });
  }
}