# Voice-Maker

Voice-Maker is an AI-powered voice studio for turning text into speech, built for 1–2 minute story voices — including Bengali funny and mystery/horror stories for short videos. It combines text-to-speech with background music mixing, local history, script/subtitle export, and an Ask AI help assistant.

## Features

- Generate speech from English, Bengali and other-language scripts with 5 selectable voices.
- **My Voice tab — clone your own voice:** in its own tab (TTS Studio stays uncluttered), record or upload a 10–30 second reference clip plus a short consent recording (exact sentence shown in the app, in English by default with Bengali/Hindi/Arabic/Spanish options), then use the studio in the same tab — script editor, expression chips, background music, the 31-emotion dropdown with intensity, player and script/subtitle export, the same options as TTS Studio — to generate speech only with your cloned voice (never a prebuilt voice). Cloned voices also appear in TTS Studio. Uses Gemini Voice Replication; **requires a Paid Tier 1 or higher Gemini project** — voice cloning is not available on the free tier, and the app shows a toast saying so while keeping your recordings ready to retry. Cloned voice profiles are stored in your Google project for up to 1 year from last use and can be deleted in the My Voice tab.
- **Expression dropdown with 31 emotions** in 6 groups (General, Joy & Laughter, Sadness & Crying, Fear & Mystery, Anger & Power, Calm & Love) — including Funny Comedy, Laughing, Crying, Sorrow & Pain, Mystery/Horror, Angry, Whisper, and Romantic — with a Mild/Normal/Strong intensity control. The website UI is in English; scripts in English, Bengali and other languages are supported.
- Long scripts are split into parts automatically, generated part by part with progress (e.g. part 2/4), and merged into one downloadable audio. Finished parts are cached, so retrying after a quota limit resumes instead of starting over.
- Script editor shows character count, word count, estimated duration, and how many parts a long script will use.
- Add expressive speech cues such as laughter, breaths, and backchannel responses.
- Generate or upload background music, mix it under the speech, and preview the result.
- Export the script as `.txt` and estimated-timing subtitles as `.srt`, ready to hand to a video editor together with the downloaded audio.
- Keep generated speech in local History (browser IndexedDB).
- **Ask AI** help assistant: ask how to use Voice-Maker, which voice/style to pick, or get funny/mystery story ideas and ready-to-paste scripts. It also supports image attachments, image generation, voice-message transcription, and spoken replies.
- Use browser speech as a fallback when AI speech generation is unavailable (Bengali text uses a Bengali browser voice when available).

## Tech Stack

- React 19, TypeScript, and Vite
- Express server for local development and API routing
- Netlify Functions for deployed API endpoints
- Google Gemini APIs for speech and music workflows
- Google Gemini API for the Ask AI assistant too (chat, image analysis and generation, transcription, spoken replies) — same GEMINI_API_KEY as speech
- IndexedDB for local audio history

## Requirements

- Node.js and npm
- A Google Gemini API key for speech and music features (Paid Tier 1 or higher if you want My Voice cloning; the free tier cannot clone voices)

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file in the project root and add your API key:

   ```env
   GEMINI_API_KEY=your_gemini_api_key
   ```

   The key must stay on the server. If a key has been shared publicly or in a chat, revoke it and create a replacement before adding it to `.env`.

3. Start the local development server:

   ```bash
   npm run dev
   ```

4. Open the local URL printed in the terminal, usually `http://localhost:3000`.

Never commit your `.env` file or expose your API key in client-side code.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Express and Vite development server. |
| `npm run lint` | Run the TypeScript check. |
| `npm run build` | Build the production frontend into `dist/`. |
| `npm run preview` | Preview the production frontend locally. |

## Deploying to Netlify

Connect the repository to Netlify. The included `netlify.toml` configures the build command, publish directory, functions directory, and API redirects. Add `GEMINI_API_KEY` in the site's environment variables — it powers speech, music, My Voice cloning, and the Ask AI assistant. (Ask AI image generation additionally needs a billing-enabled Gemini project.)

## Privacy

Generated audio history is stored in the browser. Text, prompts, and audio submitted to AI features are sent to the service providers needed to fulfill those requests. See the in-app Privacy Policy for details.

## Copyright

Copyright (c) 2026 Kausar Mia. All rights reserved. See [COPYRIGHT.md](COPYRIGHT.md).


## Accounts and community features

The home page (`/`) is a landing page with Most Popular User Voices and
user reviews. The studio lives at `/app`; guests can create 3 voices,
while signed-in users get unlimited generations and cloud history.
Accounts run on Supabase — see [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)
and run [supabase/schema.sql](supabase/schema.sql) once in the Supabase
SQL editor.
