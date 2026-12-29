import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { handler as guideAskHandler } from './netlify/functions/guide-ask';
import { handler as voicesHandler } from './netlify/functions/voices';
import { handler as videoHandler } from './netlify/functions/video';
import { isCustomVoiceId, mapVoiceCloneError, synthesizeWithClonedVoice, CLONE_MODEL } from './netlify/functions/voiceClone';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '30mb' }));

// Initializing the server-side Gemini SDK instance with mandatory User-Agent
const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// In-memory cache to conserve API quota and provide instant replay
const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string; voice: string }>();

// Primary TTS endpoint powered by gemini-3.8-flash-tts with automatic fallback & caching
app.post('/api/tts', async (req, res) => {
  if (!ai) {
    return res.status(503).json({ error: 'Gemini API is not configured. Set GEMINI_API_KEY in a local .env file.' });
  }

  try {
    const {
      text,
      voice = 'Kore',
      style = 'Warm, natural, friendly and authentic conversational tone',
    } = req.body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text prompt is required.' });
    }
    if (text.length > 2000) {
      return res.status(400).json({ error: 'Send long scripts in smaller parts (the app does this automatically).' });
    }
    if (typeof style !== 'string' || style.length > 600) {
      return res.status(400).json({ error: 'Style instructions are too long.' });
    }

    const validVoices = ['Kore', 'Puck', 'Fenrir', 'Zephyr', 'Charon'];
    const isCustomVoice = isCustomVoiceId(voice);
    const selectedVoice = isCustomVoice || validVoices.includes(voice) ? voice : 'Kore';
    const cacheKey = `${selectedVoice}::${text.trim()}::${style}`;

    // Return cached audio if available
    if (ttsAudioCache.has(cacheKey)) {
      const cached = ttsAudioCache.get(cacheKey)!;
      return res.json({
        ...cached,
        cached: true,
      });
    }

    // Cloned voices: Interactions API on the creation model, no lite fallback.
    if (isCustomVoice) {
      try {
        const audioBase64 = await synthesizeWithClonedVoice(process.env.GEMINI_API_KEY!, {
          text: text.trim(),
          voiceId: selectedVoice,
          style,
        });
        const payload = { audioBase64, mimeType: 'audio/wav', voice: selectedVoice, modelUsed: CLONE_MODEL };
        if (ttsAudioCache.size > 100) {
          const firstKey = ttsAudioCache.keys().next().value;
          if (firstKey) ttsAudioCache.delete(firstKey);
        }
        ttsAudioCache.set(cacheKey, payload);
        return res.json(payload);
      } catch (error: any) {
        const mapped = mapVoiceCloneError(error, 'synthesize');
        return res.status(mapped.status).json({
          error: mapped.message,
          code: mapped.code,
          isQuotaExceeded: mapped.status === 429,
          retrySeconds: mapped.status === 429 ? 60 : undefined,
        });
      }
    }

    let base64Audio: string | undefined;
    let usedModel = 'gemini-3.8-flash-tts';

    // Step 1: Attempt generation with gemini-3.8-flash-tts
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.trim(),
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: selectedVoice } },
          },
        },
      });

      base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    } catch (primaryErr: any) {
      console.warn('gemini-3.8-flash-tts encountered error, checking fallback...', primaryErr?.status || primaryErr?.message);
      
      const isQuotaError =
        primaryErr?.status === 429 ||
        primaryErr?.message?.includes('429') ||
        primaryErr?.message?.includes('quota') ||
        primaryErr?.message?.includes('RESOURCE_EXHAUSTED');

      if (isQuotaError) {
        // Step 2: Try fallback to gemini-3.8-flash-lite-tts which has separate quota
        console.log('Attempting fallback to gemini-3.8-flash-lite-tts...');
        try {
          const fallbackRes = await ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: text.trim(),
                    speechMetadata: {
                      style,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: selectedVoice },
                },
              },
            },
          });
          base64Audio = fallbackRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          usedModel = 'gemini-3.8-flash-lite-tts';
        } catch (fallbackErr: any) {
          console.error('Fallback model also hit quota limit:', fallbackErr?.message);
          
          // Extract retry delay if available
          let retrySeconds = 60;
          const retryMatch = primaryErr?.message?.match(/retry in ([0-9.]+)s/i) || fallbackErr?.message?.match(/retry in ([0-9.]+)s/i);
          if (retryMatch && retryMatch[1]) {
            retrySeconds = Math.ceil(parseFloat(retryMatch[1]));
          }

          return res.status(429).json({
            error: 'Gemini TTS free tier request limit reached. Automatic retry in progress.',
            isQuotaExceeded: true,
            retrySeconds,
            canUseBrowserSpeech: true,
          });
        }
      } else {
        throw primaryErr;
      }
    }

    if (!base64Audio) {
      return res.status(500).json({
        error: 'No audio data received from Gemini TTS model.',
      });
    }

    const payload = {
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
      voice: selectedVoice,
      modelUsed: usedModel,
    };

    // Store in cache (limit to 100 items to prevent memory bloat)
    if (ttsAudioCache.size > 100) {
      const firstKey = ttsAudioCache.keys().next().value;
      if (firstKey) ttsAudioCache.delete(firstKey);
    }
    ttsAudioCache.set(cacheKey, payload);

    res.json(payload);
  } catch (error: any) {
    console.error('Error generating speech with TTS:', error);
    res.status(500).json({
      error: error.message || 'Failed to generate speech with TTS',
    });
  }
});

app.post('/api/voices', async (req, res) => {
  const result = await voicesHandler({
    httpMethod: req.method,
    body: JSON.stringify(req.body),
    path: req.path,
  });
  res.status(result.statusCode).set(result.headers).send(result.body);
});

app.delete('/api/voices/:id', async (req, res) => {
  const result = await voicesHandler({
    httpMethod: req.method,
    body: JSON.stringify({ id: req.params.id }),
    path: req.path,
  });
  res.status(result.statusCode).set(result.headers).send(result.body);
});

app.post('/api/video', async (req, res) => {
  const result = await videoHandler({
    httpMethod: req.method,
    body: JSON.stringify(req.body),
  });
  res.status(result.statusCode).set(result.headers).send(result.body);
});

app.post('/api/guide-ask', async (req, res) => {
  const result = await guideAskHandler({
    httpMethod: req.method,
    body: JSON.stringify(req.body),
  });
  res.status(result.statusCode).set(result.headers).send(result.body);
});

app.post('/api/music', async (req, res) => {
  if (!ai) {
    return res.status(503).json({ error: 'Gemini API is not configured. Set GEMINI_API_KEY in a local .env file.' });
  }

  try {
    const { prompt } = req.body;
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Describe the background music you want.' });
    }
    if (prompt.length > 500) {
      return res.status(400).json({ error: 'Keep the music description under 500 characters.' });
    }

    const interaction = await ai.interactions.create({
      model: 'lyria-3-clip-preview',
      input: `Create a 30-second instrumental background music clip for narration. No vocals, lyrics, or sound effects. Keep the arrangement unobtrusive and loop-friendly. Direction: ${prompt.trim()}`,
      response_format: { type: 'audio' },
    });
    const audio = interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({ error: 'The music model did not return an audio clip.' });
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/mp3',
      title: interaction.output_text || 'AI background music',
    });
  } catch (error: any) {
    console.error('Error generating background music:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate background music.' });
  }
});

// Vite middleware mounting in development or static hosting in production
const isProduction = process.env.NODE_ENV === 'production';

if (!isProduction) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  const distPath = path.resolve(__dirname, 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.resolve(distPath, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Voice-Maker] Full-stack TTS server running on http://0.0.0.0:${PORT}`);
});
