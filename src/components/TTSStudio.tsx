import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Loader2,
  Settings,
  Info,
  Keyboard,
  Clock,
  Radio,
  Music2,
  Upload,
  X,
  Drama,
  ChevronDown,
  Trash2,
  UserRound,
  FileText,
  Captions,
} from 'lucide-react';
import {
  VOICE_PROFILES,
  VOICE_EXPRESSIONS,
  EXPRESSION_GROUPS,
  INTENSITY_OPTIONS,
  composeExpressionStyle,
  QUICK_PROMPTS,
  type ExpressionIntensity,
} from '../data/voiceData';
import {
  buildSrtSubtitles,
  containsBengali,
  countWords,
  estimateDurationSeconds,
  formatDuration,
  splitScriptIntoChunks,
} from '../utils/scriptTools';
import { mergeAudioPartsBase64 } from '../utils/wavMerge';
import microphoneImage from '../assets/images/microphone_glow_violet_1790654219590.jpg';
import { AudioPlayer } from './AudioPlayer';
import { MyVoice } from './MyVoice';
import { ToastStack, useToasts } from './Toast';
import { loadMyVoices, saveMyVoices, type MyVoiceProfile } from '../utils/myVoices';
import { postJson } from '../utils/api';
import { audioBlobToBase64, base64AudioToBlob, mixSpeechWithMusic } from '../utils/audioMix';
import type { GeneratedAudioHistoryItem } from '../utils/audioHistory';
import {
  getCachedAudio,
  setCachedAudio,
  playBrowserSpeech,
} from '../utils/speechFallback';

interface TTSStudioProps {
  initialText?: string;
  onNavigateToHistory?: () => void;
  onAudioGenerated?: (item: GeneratedAudioHistoryItem) => void;
}

interface BackgroundTrack {
  blob: Blob;
  name: string;
  mimeType: string;
  url: string;
}

export const TTSStudio: React.FC<TTSStudioProps> = ({
  initialText = 'Welcome to Voice-Maker! Experience the next generation of realistic speech synthesis.',
  onNavigateToHistory,
  onAudioGenerated,
}) => {
  const [inputText, setInputText] = useState(initialText);
  const [selectedVoice, setSelectedVoice] = useState('Fenrir');
  const [selectedStyle, setSelectedStyle] = useState('mystery-horror');
  const [intensity, setIntensity] = useState<ExpressionIntensity>('normal');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{ current: number; total: number } | null>(null);
  const [currentAudio, setCurrentAudio] = useState<{
    id: string;
    base64: string;
    text: string;
    voice: string;
    createdAt: number;
    modelUsed?: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaCountdown, setQuotaCountdown] = useState<number | null>(null);
  const [isBrowserSpeaking, setIsBrowserSpeaking] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [musicMode, setMusicMode] = useState<'ai' | 'upload'>('ai');
  const [musicPrompt, setMusicPrompt] = useState('Soft cinematic piano and warm ambient strings, calm and unobtrusive');
  const [musicVolume, setMusicVolume] = useState(18);
  const [backgroundTrack, setBackgroundTrack] = useState<BackgroundTrack | null>(null);
  const [mixedAudioUrl, setMixedAudioUrl] = useState<string | null>(null);
  const [isGeneratingMusic, setIsGeneratingMusic] = useState(false);
  const [isMixingAudio, setIsMixingAudio] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [myVoices, setMyVoices] = useState<MyVoiceProfile[]>(() => loadMyVoices());
  const [deletingVoiceId, setDeletingVoiceId] = useState<string | null>(null);
  const { toasts, showToast, dismissToast } = useToasts();

  // Timer effect for rate-limit cooldown
  useEffect(() => {
    if (quotaCountdown === null || quotaCountdown <= 0) return;
    const interval = setInterval(() => {
      setQuotaCountdown((prev) => (prev && prev > 1 ? prev - 1 : null));
    }, 1000);
    return () => clearInterval(interval);
  }, [quotaCountdown]);

  useEffect(() => {
    if (!backgroundTrack) return;
    return () => URL.revokeObjectURL(backgroundTrack.url);
  }, [backgroundTrack]);

  useEffect(() => {
    if (!mixedAudioUrl) return;
    return () => URL.revokeObjectURL(mixedAudioUrl);
  }, [mixedAudioUrl]);

  useEffect(() => {
    if (!currentAudio) {
      setMixedAudioUrl(null);
      setIsMixingAudio(false);
      return;
    }

    if (!backgroundTrack) {
      setMixedAudioUrl(null);
      setIsMixingAudio(false);
      onAudioGenerated?.({
        id: currentAudio.id,
        text: currentAudio.text,
        voice: currentAudio.voice,
        base64: currentAudio.base64,
        mimeType: 'audio/wav',
        createdAt: currentAudio.createdAt,
      });
      return;
    }

    let cancelled = false;
    setIsMixingAudio(true);
    mixSpeechWithMusic(currentAudio.base64, backgroundTrack.blob, musicVolume / 100)
      .then(async (mixedBlob) => {
        if (cancelled) return;
        setMixedAudioUrl(URL.createObjectURL(mixedBlob));
        const mixedBase64 = await audioBlobToBase64(mixedBlob);
        if (!cancelled) {
          onAudioGenerated?.({
            id: currentAudio.id,
            text: currentAudio.text,
            voice: currentAudio.voice,
            base64: mixedBase64,
            mimeType: mixedBlob.type || 'audio/wav',
            createdAt: currentAudio.createdAt,
          });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMixedAudioUrl(null);
          setMusicError(error instanceof Error ? error.message : 'Could not mix this audio track.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsMixingAudio(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentAudio, backgroundTrack, musicVolume, onAudioGenerated]);

  const activeExpression =
    VOICE_EXPRESSIONS.find((item) => item.id === selectedStyle) || VOICE_EXPRESSIONS[0];
  const composedStyle = composeExpressionStyle(activeExpression, intensity);

  const handleMyVoiceCreated = (voice: MyVoiceProfile) => {
    setMyVoices((voices) => {
      const next = [voice, ...voices.filter((item) => item.id !== voice.id)];
      saveMyVoices(next);
      return next;
    });
    setSelectedVoice(voice.id);
  };

  const handleDeleteMyVoice = async (voice: MyVoiceProfile) => {
    if (!window.confirm(`Delete "${voice.name}"? This permanently removes the cloned voice from your Google project.`)) {
      return;
    }
    setDeletingVoiceId(voice.id);
    try {
      const response = await fetch(`/api/voices/${encodeURIComponent(voice.id)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok && data.code !== 'voice_not_found') {
        throw new Error(data.error || 'Could not delete this voice. Please try again.');
      }
      setMyVoices((voices) => {
        const next = voices.filter((item) => item.id !== voice.id);
        saveMyVoices(next);
        return next;
      });
      if (selectedVoice === voice.id) setSelectedVoice('Fenrir');
      showToast('success', `"${voice.name}" was deleted.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Could not delete this voice. Please try again.');
    } finally {
      setDeletingVoiceId(null);
    }
  };


  const generateChunk = async (chunkText: string, voiceToUse: string): Promise<string> => {
    const cacheKey = `${voiceToUse}::${activeExpression.id}::${intensity}::${chunkText}::${composedStyle}`;
    const cachedBase64 = getCachedAudio(cacheKey);
    if (cachedBase64) return cachedBase64;

    let lastError: Error | null = null;
    // One automatic retry for transient failures; quota errors stop at once
    // so the countdown can take over. Finished parts stay cached, so
    // pressing Generate again resumes instead of starting over.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const { response, data } = await postJson('/api/tts', {
          text: chunkText,
          voice: voiceToUse,
          style: composedStyle,
        });
        if (!response.ok) {
          if (response.status === 429 || data.isQuotaExceeded) {
            const waitTime = data.retrySeconds || 56;
            setQuotaCountdown(waitTime);
            throw new Error(
              `Gemini TTS free tier limit reached. Please wait ${waitTime}s, then press Generate again — finished parts are kept.`
            );
          }
          if (data.code === 'paid_tier_required') {
            showToast(
              'error',
              "Voice cloning needs a paid Gemini API plan — it's not available on the free tier. Add a paid API key to use My Voice.",
              10000,
            );
          }
          throw new Error(data.error || 'Failed to generate speech audio.');
        }
        if (!data.audioBase64) throw new Error('No audio data received from the speech model.');
        setCachedAudio(cacheKey, data.audioBase64);
        return data.audioBase64 as string;
      } catch (err: any) {
        lastError = err instanceof Error ? err : new Error('Unable to generate audio.');
        if (quotaCountdown !== null || /free tier limit/i.test(lastError.message)) throw lastError;
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
    throw lastError || new Error('Unable to generate audio. Please try again.');
  };

  const handleGenerateTTS = async (
    textToSpeak = inputText,
    voiceToUse = selectedVoice
  ) => {
    const script = textToSpeak.trim();
    if (!script) {
      setErrorMsg('Please enter some text to generate audio.');
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);
    const chunks = splitScriptIntoChunks(script);
    setGenerationProgress(chunks.length > 1 ? { current: 1, total: chunks.length } : null);

    try {
      const parts: string[] = [];
      for (let index = 0; index < chunks.length; index += 1) {
        setGenerationProgress(chunks.length > 1 ? { current: index + 1, total: chunks.length } : null);
        parts.push(await generateChunk(chunks[index], voiceToUse));
      }
      const mergedBase64 = await mergeAudioPartsBase64(parts);
      const voiceLabel = myVoices.find((voice) => voice.id === voiceToUse)?.name || voiceToUse;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const createdAt = Date.now();
      setCurrentAudio({
        id,
        base64: mergedBase64,
        text: script,
        voice: voiceLabel,
        createdAt,
        modelUsed: chunks.length > 1 ? `gemini-tts (${chunks.length} parts merged)` : 'gemini-tts',
      });
      onAudioGenerated?.({
        id,
        text: script,
        voice: voiceLabel,
        base64: mergedBase64,
        mimeType: 'audio/wav',
        createdAt,
      });
    } catch (err: any) {
      console.error('TTS Generation error:', err);
      setErrorMsg(err.message || 'Unable to generate audio. Please try again.');
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const handleBrowserFallbackSpeak = (text = inputText) => {
    setIsBrowserSpeaking(true);
    playBrowserSpeech(text, {
      lang: containsBengali(text) ? 'bn-BD' : 'en-US',
      onEnd: () => setIsBrowserSpeaking(false),
      onError: () => setIsBrowserSpeaking(false),
    });
  };

  const insertBackchannel = (token: string) => {
    setInputText((prev) => `${prev} ${token} `);
  };

  const selectBackgroundTrack = (blob: Blob, name: string, mimeType: string) => {
    setBackgroundTrack({ blob, name, mimeType, url: URL.createObjectURL(blob) });
    setMusicError(null);
  };

  const handleMusicUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setMusicError('Choose an audio file such as MP3, WAV, M4A, or OGG.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setMusicError('Audio files must be 20 MB or smaller.');
      return;
    }
    selectBackgroundTrack(file, file.name, file.type);
  };

  const handleGenerateMusic = async () => {
    if (!musicPrompt.trim()) return;
    setIsGeneratingMusic(true);
    setMusicError(null);
    try {
      const { response, data } = await postJson('/api/music', { prompt: musicPrompt.trim() });
      if (!response.ok) throw new Error(data.error || 'Music generation failed.');
      selectBackgroundTrack(
        base64AudioToBlob(data.audioBase64, data.mimeType || 'audio/mp3'),
        'AI background music',
        data.mimeType || 'audio/mp3'
      );
    } catch (error: any) {
      setMusicError(error.message || 'Could not generate background music.');
    } finally {
      setIsGeneratingMusic(false);
    }
  };

  const scriptStats = {
    characters: inputText.length,
    words: countWords(inputText),
    durationSeconds: estimateDurationSeconds(inputText),
    parts: splitScriptIntoChunks(inputText).length,
  };

  const downloadTextFile = (filename: string, content: string, type: string) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadScript = () => {
    if (!inputText.trim()) return;
    downloadTextFile('voice-maker-script.txt', `${inputText.trim()}\n`, 'text/plain;charset=utf-8');
  };

  const handleDownloadSubtitles = () => {
    if (!inputText.trim()) return;
    downloadTextFile(
      'voice-maker-subtitles.srt',
      buildSrtSubtitles(inputText, scriptStats.durationSeconds),
      'text/plain;charset=utf-8'
    );
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-5 text-white pb-24 sm:pb-10">
      {/* App Header: Waveform Logo + Voice-Maker + Settings Icon */}
      <div className="flex items-center justify-between pt-1 pb-2">
        <div className="flex items-center gap-2.5">
          {/* Waveform Bars matching mockup */}
          <div className="flex items-center gap-1 h-6">
            <span className="w-1 h-3.5 bg-pink-500 rounded-full animate-pulse" />
            <span className="w-1 h-6 bg-purple-500 rounded-full" />
            <span className="w-1 h-4 bg-indigo-400 rounded-full" />
            <span className="w-1 h-5 bg-purple-400 rounded-full" />
          </div>
          <div>
            <div className="flex items-center text-lg sm:text-xl font-bold tracking-tight">
              <span className="text-white">Voice</span>
              <span className="text-[#A855F7]">-Maker</span>
            </div>
            <p className="text-[10px] text-purple-300/70 font-medium -mt-0.5">
              Text to Speech
            </p>
          </div>
        </div>

        {/* Settings button */}
        <button
          onClick={() => setShowInfoModal(true)}
          className="w-9 h-9 rounded-full bg-[#180F33] hover:bg-[#231548] border border-purple-800/40 flex items-center justify-center text-purple-300 transition-colors shadow-sm"
          title="Voice model settings & details"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Hero Section: Text to Speech Converter + Subtitle + 3D Glowing Microphone */}
      <div className="relative flex items-center justify-between gap-4 pt-1">
        <div className="flex-1 z-10">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-none text-white">
            Text to Speech
          </h1>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-[#A855F7] mb-2">
            Converter
          </h2>
          <p className="text-xs sm:text-[13px] text-purple-200/80 leading-relaxed font-sans max-w-xs">
            Turn any script into a 1–2 minute voice — funny, mystery, emotional and more. Scripts in English, Bengali and other languages are supported; long scripts are generated part by part and merged into one audio.
          </p>
        </div>

        {/* 3D Glowing Retro Microphone Asset matching mockup */}
        <div className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center">
          <div className="absolute inset-0 bg-purple-600/25 rounded-full blur-2xl pointer-events-none" />
          <img
            src={microphoneImage}
            alt="3D Glowing Retro Microphone"
            className="w-full h-full object-contain relative z-10 drop-shadow-[0_10px_20px_rgba(168,85,247,0.4)] rounded-2xl"
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:items-start">
        <div className="space-y-5 min-w-0">
      {/* Textarea Input Card matching mockup */}
      <div className="relative bg-[#120B27] rounded-2xl border border-[#2B1A52] p-4 shadow-lg focus-within:border-[#8B5CF6] transition-all">
        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Write or paste your story script here..."
          rows={8}
          className="w-full bg-transparent text-white text-sm placeholder:text-purple-300/40 outline-none resize-none font-sans leading-relaxed"
        />

        <div className="flex items-center justify-between pt-2 border-t border-purple-900/20 text-xs">
          <span className="text-[11px] text-purple-300/70 font-mono">
            {scriptStats.characters} characters · {scriptStats.words} words · ≈{formatDuration(scriptStats.durationSeconds)}
            {scriptStats.parts > 1 ? ` · ${scriptStats.parts} parts` : ''}
          </span>
          <button
            onClick={() => setInputText(QUICK_PROMPTS[Math.floor(Math.random() * QUICK_PROMPTS.length)])}
            title="Load sample sentence"
            className="text-purple-300/70 hover:text-purple-200 p-1 rounded-md"
          >
            <Keyboard className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Special Expressions & Backchanneling Card matching mockup */}
      <div className="bg-[#120B27] rounded-2xl border border-[#2B1A52] p-4 space-y-2.5 shadow-md">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-bold text-white">
            <Sparkles className="w-3.5 h-3.5 text-[#A855F7]" />
            <span>Special Expressions & Backchanneling</span>
          </div>
          <button
            onClick={() => setShowInfoModal(true)}
            className="text-purple-400/70 hover:text-purple-300"
            title="Learn more about vocal bursts"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Backchanneling Chips matching mockup */}
        <div className="flex flex-wrap gap-2 pt-0.5">
          {[
            { token: '|mhm|', label: '+ |mhm| (Mhm)' },
            { token: '|yeah|', label: '+ |yeah| (Yeah)' },
            { token: '<laugh>', label: '+ <laugh> (Laugh)' },
            { token: '<breath>', label: '+ <breath> (Breath)' },
            { token: '<gasp>', label: '+ <gasp> (Gasp)' },
          ].map(({ token, label }) => (
            <button
              key={token}
              type="button"
              onClick={() => insertBackchannel(token)}
              className="px-2.5 py-1.5 rounded-xl bg-[#1A1038] hover:bg-[#251752] border border-[#392269] text-xs text-purple-200 transition-all active:scale-95 shadow-xs"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <section className="space-y-3 rounded-2xl border border-[#2B1A52] bg-[#120B27] p-4 shadow-md" aria-labelledby="background-music-heading">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Music2 className="h-4 w-4 text-emerald-300" />
            <h2 id="background-music-heading">Background Music</h2>
          </div>
          {backgroundTrack && (
            <button
              type="button"
              onClick={() => setBackgroundTrack(null)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-purple-300 hover:bg-purple-900/40 hover:text-white"
              title="Remove background music"
              aria-label="Remove background music"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 rounded-xl border border-[#392269] bg-[#0D081C] p-1" role="group" aria-label="Background music source">
          <button
            type="button"
            onClick={() => setMusicMode('ai')}
            aria-pressed={musicMode === 'ai'}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold transition-colors ${musicMode === 'ai' ? 'bg-[#35205E] text-white' : 'text-purple-300/70 hover:text-white'}`}
          >
            <Sparkles className="h-3.5 w-3.5" /> AI music
          </button>
          <button
            type="button"
            onClick={() => setMusicMode('upload')}
            aria-pressed={musicMode === 'upload'}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold transition-colors ${musicMode === 'upload' ? 'bg-[#35205E] text-white' : 'text-purple-300/70 hover:text-white'}`}
          >
            <Upload className="h-3.5 w-3.5" /> Upload audio
          </button>
        </div>

        {musicMode === 'ai' ? (
          <div className="space-y-2.5">
            <label htmlFor="music-prompt" className="text-xs font-medium text-purple-200">Describe the instrumental</label>
            <textarea
              id="music-prompt"
              value={musicPrompt}
              onChange={(event) => setMusicPrompt(event.target.value.slice(0, 500))}
              maxLength={500}
              rows={2}
              placeholder="e.g. Gentle piano and soft strings, calm mood"
              className="w-full resize-y rounded-xl border border-[#392269] bg-[#0D081C] px-3 py-2.5 text-sm text-white outline-none placeholder:text-purple-300/40 focus:border-emerald-400/70"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-purple-300/60">Lyria generates a 30-second instrumental clip.</span>
              <button
                type="button"
                onClick={handleGenerateMusic}
                disabled={isGeneratingMusic || !musicPrompt.trim()}
                className="flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-emerald-400 px-3 text-xs font-bold text-[#07120E] transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isGeneratingMusic ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {isGeneratingMusic ? 'Creating...' : 'Generate'}
              </button>
            </div>
          </div>
        ) : (
          <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-purple-500/50 bg-[#0D081C] px-3 text-sm font-semibold text-purple-100 transition-colors hover:border-emerald-300/70 hover:bg-[#17102A]">
            <Upload className="h-4 w-4 text-emerald-300" />
            {backgroundTrack ? 'Choose a different audio file' : 'Choose audio file'}
            <input type="file" accept="audio/*" onChange={handleMusicUpload} className="sr-only" />
          </label>
        )}

        {backgroundTrack && (
          <div className="space-y-2 rounded-xl border border-[#392269] bg-[#0D081C] p-3">
            <div className="truncate text-xs font-medium text-white" title={backgroundTrack.name}>{backgroundTrack.name}</div>
            <audio controls preload="metadata" src={backgroundTrack.url} className="h-9 w-full" />
          </div>
        )}

        <label className="block space-y-1.5" htmlFor="music-volume">
          <span className="flex items-center justify-between text-xs text-purple-200">
            <span>Music level</span>
            <span className="font-mono text-emerald-200">{musicVolume}%</span>
          </span>
          <input
            id="music-volume"
            type="range"
            min="0"
            max="40"
            step="1"
            value={musicVolume}
            onChange={(event) => setMusicVolume(Number(event.target.value))}
            disabled={!backgroundTrack}
            className="h-2 w-full cursor-pointer accent-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
          />
        </label>

        {isMixingAudio && <p className="text-xs text-emerald-200">Mixing music with your generated voice...</p>}
        {musicError && <p role="alert" className="text-xs text-rose-300">{musicError}</p>}
      </section>

        </div>
        <div className="space-y-5 min-w-0">
      {/* Choose a Voice Section matching mockup */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-bold text-white px-1">
          <div className="flex items-center gap-0.5 text-[#A855F7]">
            <span className="w-0.5 h-2 bg-current rounded-full" />
            <span className="w-0.5 h-3.5 bg-current rounded-full" />
            <span className="w-0.5 h-2 bg-current rounded-full" />
          </div>
          <span>Choose a Voice</span>
        </div>

        {/* 5 Voice Persona Cards */}
        <div className="space-y-2">
          {VOICE_PROFILES.map((voice) => {
            const isSelected = selectedVoice === voice.id;
            return (
              <button
                key={voice.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedVoice(voice.id)}
                className={`w-full p-3 rounded-2xl cursor-pointer text-left transition-all flex items-center justify-between border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] ${
                  isSelected
                    ? 'bg-[#191038] border-[#8B5CF6] shadow-[0_0_18px_rgba(139,92,246,0.35)]'
                    : 'bg-[#120B27] border-[#2B1A52] hover:bg-[#160E30]'
                }`}
              >
                {/* Left: Avatar Letter Badge + Photo Avatar + Name & Subtitle */}
                <div className="flex items-center gap-3">
                  {/* Avatar Letter circle */}
                  <div className="w-8 h-8 rounded-full bg-[#6D28D9] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-sm">
                    {voice.initial}
                  </div>

                  {/* Photo Avatar */}
                  <div className="w-10 h-10 rounded-full overflow-hidden border border-purple-500/40 shrink-0 bg-purple-950">
                    <img
                      src={voice.avatar}
                      alt={voice.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>

                  <div>
                    <h3 className="font-bold text-sm text-white leading-tight">
                      {voice.name}
                    </h3>
                    <p className="text-xs text-purple-300/70">{voice.subLabel}</p>
                  </div>
                </div>

                {/* Right: Tag Badge + Custom Radio Button matching mockup */}
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#2A1852] text-[#D8B4FE] border border-purple-700/30">
                    {voice.tag}
                  </span>

                  {/* Radio Indicator */}
                  <div className="text-purple-400">
                    {isSelected ? (
                      <div className="w-5 h-5 rounded-full border-2 border-[#A855F7] flex items-center justify-center">
                        <div className="w-2.5 h-2.5 rounded-full bg-[#A855F7]" />
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full border-2 border-purple-800/60" />
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {myVoices.map((voice) => {
            const isSelected = selectedVoice === voice.id;
            return (
              <div
                key={voice.id}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 transition-all ${
                  isSelected
                    ? 'border-emerald-400/70 bg-[#10251C] shadow-[0_0_18px_rgba(52,211,153,0.25)]'
                    : 'border-[#2B1A52] bg-[#120B27] hover:bg-[#160E30]'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedVoice(voice.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 rounded-xl"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                    <UserRound className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-white">{voice.name}</span>
                    <span className="block text-xs text-emerald-200/70">Your cloned voice</span>
                  </span>
                  <span className="ml-auto shrink-0 rounded-full border border-emerald-400/40 bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                    My Voice
                  </span>
                  <span className="shrink-0 text-emerald-300">
                    {isSelected ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-emerald-300">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
                      </span>
                    ) : (
                      <span className="block h-5 w-5 rounded-full border-2 border-emerald-800/70" />
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteMyVoice(voice)}
                  disabled={deletingVoiceId === voice.id}
                  title={`Delete ${voice.name}`}
                  aria-label={`Delete ${voice.name}`}
                  className="shrink-0 rounded-lg p-2 text-purple-300/60 transition-colors hover:bg-rose-950/60 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {deletingVoiceId === voice.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Voice Expression dropdown: every emotion in one place */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-sm font-bold text-white px-1">
          <Drama className="h-4 w-4 text-[#C084FC]" />
          <label htmlFor="voice-expression">Voice Expression</label>
          <span className="text-[11px] font-medium text-purple-300/60">
            ({VOICE_EXPRESSIONS.length} emotions)
          </span>
        </div>

        <div className="relative">
          <select
            id="voice-expression"
            value={selectedStyle}
            onChange={(event) => setSelectedStyle(event.target.value)}
            className="w-full appearance-none rounded-2xl border border-[#8B5CF6] bg-[#191038] px-4 py-3.5 pr-11 text-sm font-semibold text-white shadow-[0_0_18px_rgba(139,92,246,0.25)] outline-none transition-colors focus:border-[#C084FC] [&>optgroup]:bg-[#191038] [&>optgroup>option]:bg-[#120B27]"
          >
            {EXPRESSION_GROUPS.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {VOICE_EXPRESSIONS.filter((item) => item.group === group.id).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C084FC]" />
        </div>

        <p className="px-1 text-xs leading-relaxed text-purple-200/75">
          {activeExpression.description}
        </p>

        <div className="space-y-1.5">
          <span className="px-1 text-xs font-semibold text-purple-200/80">
            Emotion intensity
          </span>
          <div
            className="grid grid-cols-3 rounded-2xl border border-[#392269] bg-[#0D081C] p-1"
            role="group"
            aria-label="Expression intensity"
          >
            {INTENSITY_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setIntensity(option.id)}
                aria-pressed={intensity === option.id}
                className={`flex min-h-10 items-center justify-center rounded-xl px-2 py-1 text-xs font-bold transition-colors ${
                  intensity === option.id
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-sm'
                    : 'text-purple-300/70 hover:text-white'
                }`}
              >
                <span>{option.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

        </div>
      </div>

      <MyVoice onCreated={handleMyVoiceCreated} showToast={showToast} />

      {/* Quota Exceeded / Rate Limit Alert with Live Countdown */}
      {quotaCountdown !== null && quotaCountdown > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-950/40 border border-amber-600/50 text-amber-200 text-xs flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
            <div>
              <p className="font-bold text-amber-300">
                API free tier cooling down ({quotaCountdown}s remaining)
              </p>
              <p className="text-[11px] text-amber-400/80">
                You can listen instantly using your device browser speech engine.
              </p>
            </div>
          </div>
          <button
            onClick={() => handleBrowserFallbackSpeak()}
            disabled={isBrowserSpeaking}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shadow-xs"
          >
            <Radio
              className={`w-3.5 h-3.5 ${isBrowserSpeaking ? 'animate-pulse' : ''}`}
            />
            <span>
              {isBrowserSpeaking ? 'Speaking...' : 'Play Browser Voice'}
            </span>
          </button>
        </div>
      )}

      {/* Error message */}
      {errorMsg && quotaCountdown === null && (
        <div className="p-3.5 rounded-2xl bg-rose-950/50 border border-rose-600/50 text-rose-200 text-xs flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            onClick={() => handleBrowserFallbackSpeak()}
            className="px-2.5 py-1 bg-rose-900/60 hover:bg-rose-800 text-white font-medium rounded-lg text-xs shrink-0"
          >
            Browser Voice
          </button>
        </div>
      )}

      {/* Main CTA Button matching mockup */}
      <button
        onClick={() => handleGenerateTTS()}
        disabled={
          isGenerating ||
          !inputText.trim() ||
          (quotaCountdown !== null && quotaCountdown > 0)
        }
        className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#6366F1] hover:from-[#6D28D9] hover:to-[#4F46E5] text-white font-bold text-base shadow-[0_4px_25px_rgba(124,58,237,0.45)] transition-all transform active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
      >
        {isGenerating ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>{generationProgress ? `Generating part ${generationProgress.current}/${generationProgress.total}...` : 'Generating speech audio...'}</span>
          </>
        ) : quotaCountdown !== null && quotaCountdown > 0 ? (
          <>
            <Clock className="w-5 h-5 animate-spin" />
            <span>Please wait ({quotaCountdown}s)...</span>
          </>
        ) : (
          <>
            {/* Waveform mini icon inside button */}
            <div className="flex items-center gap-0.5">
              <span className="w-0.5 h-3 bg-white rounded-full" />
              <span className="w-0.5 h-4.5 bg-white rounded-full" />
              <span className="w-0.5 h-2.5 bg-white rounded-full" />
            </div>
            <span>Generate Voice Audio</span>
          </>
        )}
      </button>

      {/* Bottom Audio Player Bar matching mockup */}
      <AudioPlayer
        audioBase64={backgroundTrack ? null : currentAudio?.base64 || null}
        audioUrl={mixedAudioUrl}
        title={
          currentAudio
            ? currentAudio.text
            : 'Your audio will appear here'
        }
        voiceName={currentAudio ? myVoices.find((voice) => voice.id === currentAudio.voice)?.name || currentAudio.voice : undefined}
        autoPlay={true}
      />

      {/* Export package: script + estimated subtitles for video making */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-purple-200/80">Export for video:</span>
        <button
          type="button"
          onClick={handleDownloadScript}
          disabled={!inputText.trim()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#392269] bg-[#120B27] px-3 text-xs font-semibold text-purple-100 transition-colors hover:border-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FileText className="h-4 w-4 text-emerald-300" /> Script (.txt)
        </button>
        <button
          type="button"
          onClick={handleDownloadSubtitles}
          disabled={!inputText.trim()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#392269] bg-[#120B27] px-3 text-xs font-semibold text-purple-100 transition-colors hover:border-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Captions className="h-4 w-4 text-emerald-300" /> Subtitles (.srt, estimated timing)
        </button>
        <span className="text-[11px] text-purple-300/50">Download the audio above, then hand audio + script to your video editor.</span>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Information Modal */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#130C28] border border-purple-800/60 rounded-3xl p-6 max-w-sm w-full space-y-4 text-white shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-purple-900/30">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                Model & Speech Specifications
              </h3>
              <button
                onClick={() => setShowInfoModal(false)}
                className="text-stone-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-purple-200/80 leading-relaxed">
              Powered by Kausar Mia, Voice-Maker turns your text into expressive speech with a choice of natural-sounding voices.
            </p>
            <div className="text-xs text-purple-300/70 space-y-1.5 bg-[#1B113B] p-3 rounded-xl border border-purple-800/40">
              <div>• <strong>Kore:</strong> Calm, warm and soothing female persona</div>
              <div>• <strong>Puck:</strong> Cheerful, enthusiastic male persona</div>
              <div>• <strong>Zephyr:</strong> Modern, articulate and straightforward</div>
              <div>• <strong>Fenrir:</strong> Deep, resonant and authoritative</div>
              <div>• <strong>Charon:</strong> Cinematic storyteller and narrator</div>
              <div>• <strong>My Voice:</strong> Clone your own voice with two short recordings (paid Gemini API plan required)</div>
            </div>
            <button
              onClick={() => setShowInfoModal(false)}
              className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 rounded-xl text-white font-bold text-xs"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
