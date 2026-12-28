import React, { useState, useEffect } from "react";
import {
  Sparkles,
  Loader2,
  Info,
  Keyboard,
  Clock,
  Radio,
  Music2,
  Upload,
  X,
  Drama,
  ChevronDown,
  FileText,
  Captions,
} from "lucide-react";
import {
  VOICE_EXPRESSIONS,
  EXPRESSION_GROUPS,
  INTENSITY_OPTIONS,
  composeExpressionStyle,
  QUICK_PROMPTS,
  type ExpressionIntensity,
} from "../data/voiceData";
import {
  buildSrtSubtitles,
  containsBengali,
  countWords,
  estimateDurationSeconds,
  formatDuration,
  splitScriptIntoChunks,
} from "../utils/scriptTools";
import { mergeAudioPartsBase64 } from "../utils/wavMerge";
import { AudioPlayer } from "./AudioPlayer";
import type { ToastItem } from "./Toast";
import type { MyVoiceProfile } from "../utils/myVoices";
import { postJson } from "../utils/api";
import {
  audioBlobToBase64,
  base64AudioToBlob,
  mixSpeechWithMusic,
} from "../utils/audioMix";
import type { GeneratedAudioHistoryItem } from "../utils/audioHistory";
import {
  getCachedAudio,
  setCachedAudio,
  playBrowserSpeech,
} from "../utils/speechFallback";

export interface VoiceStudioProps {
  /** Prefix for element ids so two studios can be mounted at once. */
  idPrefix: string;
  initialText: string;
  /** Voice id used for generation (prebuilt name or cloned voice_... id). */
  selectedVoice: string;
  myVoices: MyVoiceProfile[];
  /** Voice picker rendered at the top of the right column. */
  voicePicker: React.ReactNode;
  onAudioGenerated?: (item: GeneratedAudioHistoryItem) => void;
  showToast: (
    kind: ToastItem["kind"],
    message: string,
    durationMs?: number,
  ) => void;
  /** When false, Generate shows onGenerateBlocked instead of generating. */
  canGenerate?: boolean;
  onGenerateBlocked?: () => void;
  /** Device browser-voice fallback (prebuilt) — off for own-voice studio. */
  showBrowserFallback?: boolean;
  generateLabel?: string;
  onInfoClick?: () => void;
}

interface BackgroundTrack {
  blob: Blob;
  name: string;
  mimeType: string;
  url: string;
}

/**
 * Shared script-to-audio studio used by TTS Studio and the My Voice tab:
 * script editor, expression chips, background music, the 31-emotion
 * dropdown with intensity, chunked generation, player and export.
 * Each instance keeps its own script/music state.
 */
export const VoiceStudio: React.FC<VoiceStudioProps> = ({
  idPrefix,
  initialText,
  selectedVoice,
  myVoices,
  voicePicker,
  onAudioGenerated,
  showToast,
  canGenerate = true,
  onGenerateBlocked,
  showBrowserFallback = true,
  generateLabel = "Generate Voice Audio",
  onInfoClick,
}) => {
  const [inputText, setInputText] = useState(initialText);
  const [selectedStyle, setSelectedStyle] = useState("mystery-horror");
  const [intensity, setIntensity] = useState<ExpressionIntensity>("normal");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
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
  const [musicMode, setMusicMode] = useState<"ai" | "upload">("ai");
  const [musicPrompt, setMusicPrompt] = useState(
    "Soft cinematic piano and warm ambient strings, calm and unobtrusive",
  );
  const [musicVolume, setMusicVolume] = useState(18);
  const [backgroundTrack, setBackgroundTrack] =
    useState<BackgroundTrack | null>(null);
  const [mixedAudioUrl, setMixedAudioUrl] = useState<string | null>(null);
  const [isGeneratingMusic, setIsGeneratingMusic] = useState(false);
  const [isMixingAudio, setIsMixingAudio] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);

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
        expression: activeExpression.label,
        base64: currentAudio.base64,
        mimeType: "audio/wav",
        createdAt: currentAudio.createdAt,
      });
      return;
    }

    let cancelled = false;
    setIsMixingAudio(true);
    mixSpeechWithMusic(
      currentAudio.base64,
      backgroundTrack.blob,
      musicVolume / 100,
    )
      .then(async (mixedBlob) => {
        if (cancelled) return;
        setMixedAudioUrl(URL.createObjectURL(mixedBlob));
        const mixedBase64 = await audioBlobToBase64(mixedBlob);
        if (!cancelled) {
          onAudioGenerated?.({
            id: currentAudio.id,
            text: currentAudio.text,
            voice: currentAudio.voice,
        expression: activeExpression.label,
            base64: mixedBase64,
            mimeType: mixedBlob.type || "audio/wav",
            createdAt: currentAudio.createdAt,
          });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMixedAudioUrl(null);
          setMusicError(
            error instanceof Error
              ? error.message
              : "Could not mix this audio track.",
          );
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
    VOICE_EXPRESSIONS.find((item) => item.id === selectedStyle) ||
    VOICE_EXPRESSIONS[0];
  const composedStyle = composeExpressionStyle(activeExpression, intensity);

  const generateChunk = async (
    chunkText: string,
    voiceToUse: string,
  ): Promise<string> => {
    const cacheKey = `${voiceToUse}::${activeExpression.id}::${intensity}::${chunkText}::${composedStyle}`;
    const cachedBase64 = getCachedAudio(cacheKey);
    if (cachedBase64) return cachedBase64;

    let lastError: Error | null = null;
    // One automatic retry for transient failures; quota errors stop at once
    // so the countdown can take over. Finished parts stay cached, so
    // pressing Generate again resumes instead of starting over.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const { response, data } = await postJson("/api/tts", {
          text: chunkText,
          voice: voiceToUse,
          style: composedStyle,
        });
        if (!response.ok) {
          if (response.status === 429 || data.isQuotaExceeded) {
            const waitTime = data.retrySeconds || 56;
            setQuotaCountdown(waitTime);
            throw new Error(
              `Gemini TTS free tier limit reached. Please wait ${waitTime}s, then press Generate again — finished parts are kept.`,
            );
          }
          if (data.code === "paid_tier_required") {
            showToast(
              "error",
              "Voice cloning needs a paid Gemini API plan — it's not available on the free tier. Add a paid API key to use My Voice.",
              10000,
            );
          }
          throw new Error(data.error || "Failed to generate speech audio.");
        }
        if (!data.audioBase64)
          throw new Error("No audio data received from the speech model.");
        setCachedAudio(cacheKey, data.audioBase64);
        return data.audioBase64 as string;
      } catch (err: any) {
        lastError =
          err instanceof Error ? err : new Error("Unable to generate audio.");
        if (
          quotaCountdown !== null ||
          /free tier limit/i.test(lastError.message)
        )
          throw lastError;
        if (attempt === 0)
          await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
    throw lastError || new Error("Unable to generate audio. Please try again.");
  };

  const handleGenerateTTS = async (
    textToSpeak = inputText,
    voiceToUse = selectedVoice,
  ) => {
    if (!canGenerate) {
      onGenerateBlocked?.();
      return;
    }
    const script = textToSpeak.trim();
    if (!script) {
      setErrorMsg("Please enter some text to generate audio.");
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);
    const chunks = splitScriptIntoChunks(script);
    setGenerationProgress(
      chunks.length > 1 ? { current: 1, total: chunks.length } : null,
    );

    try {
      const parts: string[] = [];
      for (let index = 0; index < chunks.length; index += 1) {
        setGenerationProgress(
          chunks.length > 1
            ? { current: index + 1, total: chunks.length }
            : null,
        );
        parts.push(await generateChunk(chunks[index], voiceToUse));
      }
      const mergedBase64 = await mergeAudioPartsBase64(parts);
      const voiceLabel =
        myVoices.find((voice) => voice.id === voiceToUse)?.name || voiceToUse;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const createdAt = Date.now();
      setCurrentAudio({
        id,
        base64: mergedBase64,
        text: script,
        voice: voiceLabel,
        createdAt,
        modelUsed:
          chunks.length > 1
            ? `gemini-tts (${chunks.length} parts merged)`
            : "gemini-tts",
      });
      onAudioGenerated?.({
        id,
        text: script,
        voice: voiceLabel,
        expression: activeExpression.label,
        base64: mergedBase64,
        mimeType: "audio/wav",
        createdAt,
      });
    } catch (err: any) {
      console.error("TTS Generation error:", err);
      setErrorMsg(err.message || "Unable to generate audio. Please try again.");
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const handleBrowserFallbackSpeak = (text = inputText) => {
    setIsBrowserSpeaking(true);
    playBrowserSpeech(text, {
      lang: containsBengali(text) ? "bn-BD" : "en-US",
      onEnd: () => setIsBrowserSpeaking(false),
      onError: () => setIsBrowserSpeaking(false),
    });
  };

  const insertBackchannel = (token: string) => {
    setInputText((prev) => `${prev} ${token} `);
  };

  const selectBackgroundTrack = (
    blob: Blob,
    name: string,
    mimeType: string,
  ) => {
    setBackgroundTrack({
      blob,
      name,
      mimeType,
      url: URL.createObjectURL(blob),
    });
    setMusicError(null);
  };

  const handleMusicUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      setMusicError("Choose an audio file such as MP3, WAV, M4A, or OGG.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setMusicError("Audio files must be 20 MB or smaller.");
      return;
    }
    selectBackgroundTrack(file, file.name, file.type);
  };

  const handleGenerateMusic = async () => {
    if (!musicPrompt.trim()) return;
    setIsGeneratingMusic(true);
    setMusicError(null);
    try {
      const { response, data } = await postJson("/api/music", {
        prompt: musicPrompt.trim(),
      });
      if (!response.ok)
        throw new Error(data.error || "Music generation failed.");
      selectBackgroundTrack(
        base64AudioToBlob(data.audioBase64, data.mimeType || "audio/mp3"),
        "AI background music",
        data.mimeType || "audio/mp3",
      );
    } catch (error: any) {
      setMusicError(error.message || "Could not generate background music.");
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

  const downloadTextFile = (
    filename: string,
    content: string,
    type: string,
  ) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadScript = () => {
    if (!inputText.trim()) return;
    downloadTextFile(
      "voice-maker-script.txt",
      `${inputText.trim()}\n`,
      "text/plain;charset=utf-8",
    );
  };

  const handleDownloadSubtitles = () => {
    if (!inputText.trim()) return;
    downloadTextFile(
      "voice-maker-subtitles.srt",
      buildSrtSubtitles(inputText, scriptStats.durationSeconds),
      "text/plain;charset=utf-8",
    );
  };

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:items-start">
        <div className="space-y-5 min-w-0">
          {/* Textarea Input Card matching mockup */}
          <div className="relative bg-[#101013] rounded-2xl border border-[#232329] p-4 shadow-sm focus-within:border-[#7C72E8] transition-all">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Write or paste your story script here..."
              rows={8}
              className="w-full bg-transparent text-white text-sm placeholder:text-zinc-500 outline-none resize-none font-sans leading-relaxed"
            />

            <div className="flex items-center justify-between pt-2 border-t border-zinc-800 text-xs">
              <span className="text-[11px] text-zinc-400 font-mono">
                {scriptStats.characters} characters · {scriptStats.words} words
                · ≈{formatDuration(scriptStats.durationSeconds)}
                {scriptStats.parts > 1 ? ` · ${scriptStats.parts} parts` : ""}
              </span>
              <button
                onClick={() =>
                  setInputText(
                    QUICK_PROMPTS[
                      Math.floor(Math.random() * QUICK_PROMPTS.length)
                    ],
                  )
                }
                title="Load sample sentence"
                className="text-zinc-400 hover:text-zinc-300 p-1 rounded-md"
              >
                <Keyboard className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Special Expressions & Backchanneling Card matching mockup */}
          <div className="bg-[#101013] rounded-2xl border border-[#232329] p-4 space-y-2.5 shadow-md">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <Sparkles className="w-3.5 h-3.5 text-[#8B7FF0]" />
                <span>Special Expressions & Backchanneling</span>
              </div>
              <button
                onClick={onInfoClick}
                className="text-zinc-400 hover:text-zinc-400"
                title="Learn more about vocal bursts"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Backchanneling Chips matching mockup */}
            <div className="flex flex-wrap gap-2 pt-0.5">
              {[
                { token: "|mhm|", label: "+ |mhm| (Mhm)" },
                { token: "|yeah|", label: "+ |yeah| (Yeah)" },
                { token: "<laugh>", label: "+ <laugh> (Laugh)" },
                { token: "<breath>", label: "+ <breath> (Breath)" },
                { token: "<gasp>", label: "+ <gasp> (Gasp)" },
              ].map(({ token, label }) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => insertBackchannel(token)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#16161A] hover:bg-[#1F1F24] border border-[#2A2A31] text-xs text-zinc-300 transition-all active:scale-95 shadow-xs"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <section
            className="space-y-3 rounded-2xl border border-[#232329] bg-[#101013] p-4 shadow-md"
            aria-labelledby={`${idPrefix}-background-music-heading`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Music2 className="h-4 w-4 text-zinc-400" />
                <h2 id={`${idPrefix}-background-music-heading`}>
                  Background Music
                </h2>
              </div>
              {backgroundTrack && (
                <button
                  type="button"
                  onClick={() => setBackgroundTrack(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  title="Remove background music"
                  aria-label="Remove background music"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div
              className="grid grid-cols-2 rounded-xl border border-[#2A2A31] bg-[#0C0C0E] p-1"
              role="group"
              aria-label="Background music source"
            >
              <button
                type="button"
                onClick={() => setMusicMode("ai")}
                aria-pressed={musicMode === "ai"}
                className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold transition-colors ${musicMode === "ai" ? "bg-[#2A2A31] text-white" : "text-zinc-400 hover:text-white"}`}
              >
                <Sparkles className="h-3.5 w-3.5" /> AI music
              </button>
              <button
                type="button"
                onClick={() => setMusicMode("upload")}
                aria-pressed={musicMode === "upload"}
                className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold transition-colors ${musicMode === "upload" ? "bg-[#2A2A31] text-white" : "text-zinc-400 hover:text-white"}`}
              >
                <Upload className="h-3.5 w-3.5" /> Upload audio
              </button>
            </div>

            {musicMode === "ai" ? (
              <div className="space-y-2.5">
                <label
                  htmlFor={`${idPrefix}-music-prompt`}
                  className="text-xs font-medium text-zinc-300"
                >
                  Describe the instrumental
                </label>
                <textarea
                  id={`${idPrefix}-music-prompt`}
                  value={musicPrompt}
                  onChange={(event) =>
                    setMusicPrompt(event.target.value.slice(0, 500))
                  }
                  maxLength={500}
                  rows={2}
                  placeholder="e.g. Gentle piano and soft strings, calm mood"
                  className="w-full resize-y rounded-xl border border-[#2A2A31] bg-[#0C0C0E] px-3 py-2.5 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#7C72E8]"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-zinc-400">
                    Lyria generates a 30-second instrumental clip.
                  </span>
                  <button
                    type="button"
                    onClick={handleGenerateMusic}
                    disabled={isGeneratingMusic || !musicPrompt.trim()}
                    className="flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-white px-3 text-xs font-semibold text-[#09090B] transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isGeneratingMusic ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {isGeneratingMusic ? "Creating..." : "Generate"}
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-[#0C0C0E] px-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-[#16161A]">
                <Upload className="h-4 w-4 text-zinc-400" />
                {backgroundTrack
                  ? "Choose a different audio file"
                  : "Choose audio file"}
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleMusicUpload}
                  className="sr-only"
                />
              </label>
            )}

            {backgroundTrack && (
              <div className="space-y-2 rounded-xl border border-[#2A2A31] bg-[#0C0C0E] p-3">
                <div
                  className="truncate text-xs font-medium text-white"
                  title={backgroundTrack.name}
                >
                  {backgroundTrack.name}
                </div>
                <audio
                  controls
                  preload="metadata"
                  src={backgroundTrack.url}
                  className="h-9 w-full"
                />
              </div>
            )}

            <label
              className="block space-y-1.5"
              htmlFor={`${idPrefix}-music-volume`}
            >
              <span className="flex items-center justify-between text-xs text-zinc-300">
                <span>Music level</span>
                <span className="font-mono text-zinc-400">{musicVolume}%</span>
              </span>
              <input
                id={`${idPrefix}-music-volume`}
                type="range"
                min="0"
                max="40"
                step="1"
                value={musicVolume}
                onChange={(event) => setMusicVolume(Number(event.target.value))}
                disabled={!backgroundTrack}
                className="h-2 w-full cursor-pointer accent-[#7C72E8] disabled:cursor-not-allowed disabled:opacity-40"
              />
            </label>

            {isMixingAudio && (
              <p className="text-xs text-zinc-400">
                Mixing music with your generated voice...
              </p>
            )}
            {musicError && (
              <p role="alert" className="text-xs text-rose-300">
                {musicError}
              </p>
            )}
          </section>
        </div>
        <div className="space-y-5 min-w-0">
          {voicePicker}

          {/* Voice Expression dropdown: every emotion in one place */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-white px-1">
              <Drama className="h-4 w-4 text-[#A79DF5]" />
              <label htmlFor={`${idPrefix}-voice-expression`}>
                Voice Expression
              </label>
              <span className="text-[11px] font-medium text-zinc-400">
                ({VOICE_EXPRESSIONS.length} emotions)
              </span>
            </div>

            <div className="relative">
              <select
                id={`${idPrefix}-voice-expression`}
                value={selectedStyle}
                onChange={(event) => setSelectedStyle(event.target.value)}
                className="w-full appearance-none rounded-2xl border border-zinc-700 bg-[#101013] px-4 py-3.5 pr-11 text-sm font-semibold text-white outline-none transition-colors focus:border-[#A79DF5] [&>optgroup]:bg-[#1A1A20] [&>optgroup>option]:bg-[#101013]"
              >
                {EXPRESSION_GROUPS.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {VOICE_EXPRESSIONS.filter(
                      (item) => item.group === group.id,
                    ).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A79DF5]" />
            </div>

            <p className="px-1 text-xs leading-relaxed text-zinc-300">
              {activeExpression.description}
            </p>

            <div className="space-y-1.5">
              <span className="px-1 text-xs font-semibold text-zinc-300">
                Emotion intensity
              </span>
              <div
                className="grid grid-cols-3 rounded-2xl border border-[#2A2A31] bg-[#0C0C0E] p-1"
                role="group"
                aria-label="Expression intensity"
              >
                {INTENSITY_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setIntensity(option.id)}
                    aria-pressed={intensity === option.id}
                    className={`flex min-h-10 items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${
                      intensity === option.id
                        ? "bg-[#7C72E8] hover:bg-[#6B61D6] text-white shadow-sm"
                        : "text-zinc-400 hover:text-white"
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

      {/* Quota Exceeded / Rate Limit Alert with Live Countdown */}
      {quotaCountdown !== null && quotaCountdown > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-950/40 border border-amber-600/50 text-amber-200 text-xs flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
            <div>
              <p className="font-semibold text-amber-300">
                API free tier cooling down ({quotaCountdown}s remaining)
              </p>
              {showBrowserFallback && (
                <p className="text-[11px] text-amber-400/80">
                  You can listen instantly using your device browser speech
                  engine.
                </p>
              )}
            </div>
          </div>
          {showBrowserFallback && (
            <button
              onClick={() => handleBrowserFallbackSpeak()}
              disabled={isBrowserSpeaking}
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shadow-xs"
            >
              <Radio
                className={`w-3.5 h-3.5 ${isBrowserSpeaking ? "animate-pulse" : ""}`}
              />
              <span>
                {isBrowserSpeaking ? "Speaking..." : "Play Browser Voice"}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Error message */}
      {errorMsg && quotaCountdown === null && (
        <div className="p-3.5 rounded-2xl bg-rose-950/50 border border-rose-600/50 text-rose-200 text-xs flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          {showBrowserFallback && (
            <button
              onClick={() => handleBrowserFallbackSpeak()}
              className="px-2.5 py-1 bg-rose-900/60 hover:bg-rose-800 text-white font-medium rounded-lg text-xs shrink-0"
            >
              Browser Voice
            </button>
          )}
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
        className="w-full py-4 rounded-2xl bg-[#7C72E8] hover:from-[#6558D3] hover:to-[#6558D3] text-white font-semibold text-base transition-all transform active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
      >
        {isGenerating ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>
              {generationProgress
                ? `Generating part ${generationProgress.current}/${generationProgress.total}...`
                : "Generating speech audio..."}
            </span>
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
            <span>{generateLabel}</span>
          </>
        )}
      </button>

      {/* Bottom Audio Player Bar matching mockup */}
      <AudioPlayer
        audioBase64={backgroundTrack ? null : currentAudio?.base64 || null}
        audioUrl={mixedAudioUrl}
        title={currentAudio ? currentAudio.text : "Your audio will appear here"}
        voiceName={
          currentAudio
            ? myVoices.find((voice) => voice.id === currentAudio.voice)?.name ||
              currentAudio.voice
            : undefined
        }
        autoPlay={true}
      />

      {/* Export package: script + estimated subtitles for video making */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-zinc-300">
          Export for video:
        </span>
        <button
          type="button"
          onClick={handleDownloadScript}
          disabled={!inputText.trim()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#2A2A31] bg-[#101013] px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-[#7C72E8] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FileText className="h-4 w-4 text-zinc-400" /> Script (.txt)
        </button>
        <button
          type="button"
          onClick={handleDownloadSubtitles}
          disabled={!inputText.trim()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#2A2A31] bg-[#101013] px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-[#7C72E8] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Captions className="h-4 w-4 text-zinc-400" /> Subtitles (.srt,
          estimated timing)
        </button>
        <span className="text-[11px] text-zinc-400">
          Download the audio above, then hand audio + script to your video
          editor.
        </span>
      </div>
    </>
  );
};
