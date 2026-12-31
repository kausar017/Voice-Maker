import React, { useState } from "react";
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
  Scissors,
  Play,
} from "lucide-react";
import {
  VOICE_EXPRESSIONS,
  EXPRESSION_GROUPS,
  INTENSITY_OPTIONS,
  QUICK_PROMPTS,
} from "../data/voiceData";
import {
  buildSrtSubtitles,
  containsBengali,
  countWords,
  estimateDurationSeconds,
  formatDuration,
  splitScriptIntoChunks,
} from "../utils/scriptTools";
import { AudioPlayer } from "./AudioPlayer";
import type { ToastItem } from "./Toast";
import type { MyVoiceProfile } from "../utils/myVoices";
import { postJson } from "../utils/api";
import { base64AudioToBlob } from "../utils/audioMix";
import type { GeneratedAudioHistoryItem } from "../utils/audioHistory";
import { playBrowserSpeech } from "../utils/speechFallback";
import { useGeneration } from "../lib/generation";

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

/**
 * Shared script-to-audio studio used by TTS Studio and the My Voice tab:
 * script editor, expression chips, background music, the 31-emotion
 * dropdown with intensity, chunked generation, player and export.
 * Each instance keeps its own script/music state.
 */
export const VoiceStudio: React.FC<VoiceStudioProps> = ({
  idPrefix,
  initialText: _initialText,
  selectedVoice,
  myVoices,
  voicePicker,
  onAudioGenerated: _onAudioGenerated,
  showToast: _showToast,
  canGenerate = true,
  onGenerateBlocked,
  showBrowserFallback = true,
  generateLabel = "Generate Voice Audio",
  onInfoClick,
}) => {
  const { studios, updateStudio, generate, anyGenerating } = useGeneration();
  const studio = studios[idPrefix];
  const {
    inputText,
    selectedStyle,
    intensity,
    isGenerating,
    generationProgress,
    currentAudio,
    errorMsg,
    quotaCountdown,
    musicMode,
    musicPrompt,
    musicVolume,
    musicTrimStart,
    musicTrimEnd,
    backgroundTrack,
    mixedAudioUrl,
    isGeneratingMusic,
    isMixingAudio,
    musicError,
  } = studio;
  const [isBrowserSpeaking, setIsBrowserSpeaking] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const setInputText = (value: string | ((prev: string) => string)) =>
    updateStudio(idPrefix, (prev) => ({
      inputText: typeof value === "function" ? value(prev.inputText) : value,
    }));
  const setSelectedStyle = (selectedStyle: string) =>
    updateStudio(idPrefix, { selectedStyle });
  const setIntensity = (intensity: typeof studio.intensity) =>
    updateStudio(idPrefix, { intensity });
  const setMusicMode = (musicMode: "ai" | "upload") =>
    updateStudio(idPrefix, { musicMode });
  const setMusicPrompt = (musicPrompt: string) =>
    updateStudio(idPrefix, { musicPrompt });
  const setMusicVolume = (musicVolume: number) =>
    updateStudio(idPrefix, { musicVolume });
  const setMusicError = (musicError: string | null) =>
    updateStudio(idPrefix, { musicError });
  const setIsGeneratingMusic = (isGeneratingMusic: boolean) =>
    updateStudio(idPrefix, { isGeneratingMusic });

  const activeExpression =
    VOICE_EXPRESSIONS.find((item) => item.id === selectedStyle) ||
    VOICE_EXPRESSIONS[0];

  const handleGenerateTTS = () =>
    generate(idPrefix, {
      voice: selectedVoice,
      myVoices,
      canGenerate,
      onGenerateBlocked,
    });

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
    if (backgroundTrack) URL.revokeObjectURL(backgroundTrack.url);
    const url = URL.createObjectURL(blob);
    updateStudio(idPrefix, {
      backgroundTrack: { blob, name, mimeType, url },
      musicTrimStart: 0,
      musicTrimEnd: null,
      mixedAudioUrl: null,
    });
    // Load duration so the crop sliders know the full length.
    const probe = new Audio();
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        updateStudio(idPrefix, (prev) =>
          prev.backgroundTrack?.url === url
            ? {
                backgroundTrack: {
                  ...prev.backgroundTrack,
                  duration: probe.duration,
                },
                musicTrimEnd: prev.musicTrimEnd ?? probe.duration,
              }
            : {},
        );
      }
    };
    probe.src = url;
    setMusicError(null);
  };

  const musicDuration = backgroundTrack?.duration ?? 0;
  const trimStart = Math.min(musicTrimStart, Math.max(0, musicDuration - 1));
  const trimEnd = Math.min(
    musicTrimEnd ?? musicDuration,
    musicDuration || Number.MAX_SAFE_INTEGER,
  );
  const setTrim = (start: number, end: number) => {
    const preview = document.getElementById(
      `${idPrefix}-music-preview`,
    ) as HTMLAudioElement | null;
    preview?.pause();
    const safeStart = Math.max(0, Math.min(start, Math.max(0, end - 1)));
    const safeEnd = Math.min(
      musicDuration || end,
      Math.max(end, safeStart + 1),
    );
    updateStudio(idPrefix, {
      musicTrimStart: safeStart,
      musicTrimEnd: safeEnd,
    });
  };
  const previewTrim = () => {
    if (!backgroundTrack) return;
    const player = document.getElementById(
      `${idPrefix}-music-preview`,
    ) as HTMLAudioElement | null;
    if (!player) return;
    player.currentTime = trimStart;
    void player.play();
    const stopAtEnd = () => {
      if (player.currentTime >= trimEnd) {
        player.pause();
        player.removeEventListener("timeupdate", stopAtEnd);
      }
    };
    player.addEventListener("timeupdate", stopAtEnd);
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
          <div className="relative bg-surface rounded-2xl border border-line p-4 shadow-sm focus-within:border-accent transition-all">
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
              <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setInputText("")}
                disabled={!inputText}
                className="rounded-md px-2 py-1 text-[11px] font-semibold text-zinc-400 transition-colors hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Clear
              </button>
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
              </span>
            </div>
          </div>

          {/* Special Expressions & Backchanneling Card matching mockup */}
          <div className="bg-surface rounded-2xl border border-line p-4 space-y-2.5 shadow-md">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <Sparkles className="w-3.5 h-3.5 text-accent-soft" />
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
                  className="px-2.5 py-1.5 rounded-xl bg-surface-raised hover:bg-surface-hover border border-line-strong text-xs text-zinc-300 transition-all active:scale-95 shadow-xs"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <section
            className="relative rounded-2xl border border-line bg-surface p-3 shadow-md"
            aria-labelledby={`${idPrefix}-background-music-heading`}
          >
            <div className="flex items-center gap-2">
              <Music2 className="h-4 w-4 shrink-0 text-zinc-400" />
              <h2 id={`${idPrefix}-background-music-heading`} className="shrink-0 text-sm font-semibold text-white">
                Background Music
              </h2>
              <button
                type="button"
                onClick={() => backgroundTrack && setCropOpen((open) => !open)}
                disabled={!backgroundTrack}
                aria-expanded={cropOpen}
                className="min-w-0 flex-1 truncate rounded-md border border-line-strong bg-panel px-2 py-1 text-center text-[11px] font-semibold text-zinc-200 transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50"
              >
                {backgroundTrack ? "Edit music — crop" : "Add music first"}
              </button>
              {backgroundTrack && (
                <button
                  type="button"
                  onClick={() => { URL.revokeObjectURL(backgroundTrack.url); setCropOpen(false); updateStudio(idPrefix, { backgroundTrack: null, mixedAudioUrl: null, musicTrimStart: 0, musicTrimEnd: null }); }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  title="Remove background music"
                  aria-label="Remove background music"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mt-2 space-y-2">
            <div
              className="grid grid-cols-2 rounded-xl border border-line-strong bg-panel p-1"
              role="group"
              aria-label="Background music source"
            >
              <button
                type="button"
                onClick={() => setMusicMode("ai")}
                aria-pressed={musicMode === "ai"}
                className={`flex min-h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${musicMode === "ai" ? "bg-line-strong text-white" : "text-zinc-400 hover:text-white"}`}
              >
                <Sparkles className="h-3.5 w-3.5" /> AI music
              </button>
              <button
                type="button"
                onClick={() => setMusicMode("upload")}
                aria-pressed={musicMode === "upload"}
                className={`flex min-h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${musicMode === "upload" ? "bg-line-strong text-white" : "text-zinc-400 hover:text-white"}`}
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
                  rows={1}
                  placeholder="e.g. Gentle piano and soft strings, calm mood"
                  className="w-full resize-y rounded-lg border border-line-strong bg-panel px-2.5 py-1.5 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-accent"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-zinc-400">
                    Lyria generates a 30-second instrumental clip.
                  </span>
                  <button
                    type="button"
                    onClick={handleGenerateMusic}
                    disabled={isGeneratingMusic || !musicPrompt.trim()}
                    className="flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-white px-3 text-xs font-semibold text-app transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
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
              <label className="flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-700 bg-panel px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-surface-raised">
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
              <div className="space-y-1.5 rounded-lg border border-line-strong bg-panel p-2">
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
                  className="h-8 w-full"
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
                className="h-2 w-full cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-40"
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
            </div>
            {cropOpen && backgroundTrack && musicDuration > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Close crop editor"
                  onClick={() => setCropOpen(false)}
                  className="fixed inset-0 z-40 cursor-default bg-black/40"
                />
                <div className="absolute inset-x-0 top-12 z-50 space-y-2 rounded-2xl border border-line-strong bg-surface p-3 shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Scissors className="h-3.5 w-3.5 text-zinc-400" /> Edit music — crop
                    </span>
                    <button
                      type="button"
                      onClick={() => setCropOpen(false)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-white"
                      aria-label="Close crop editor"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <audio
                    id={`${idPrefix}-music-preview`}
                    controls
                    preload="metadata"
                    src={backgroundTrack.url}
                    className="h-8 w-full"
                  />
                  <div className="space-y-1 border-t border-line pt-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                        <Scissors className="h-3.5 w-3.5 text-zinc-400" />
                        Crop
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {formatDuration(trimStart)} – {formatDuration(trimEnd)}
                        {" "}({formatDuration(Math.max(0, trimEnd - trimStart))})
                      </span>
                    </div>
                    <label className="flex items-center gap-2">
                      <span className="w-8 shrink-0 text-[11px] text-zinc-400">Start</span>
                      <input
                        type="range"
                        min="0"
                        max={Math.max(0, musicDuration - 1)}
                        step="0.1"
                        value={trimStart}
                        onChange={(e) => setTrim(Number(e.target.value), trimEnd)}
                        className="h-2 w-full cursor-pointer accent-accent"
                        aria-label="Music crop start"
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      <span className="w-8 shrink-0 text-[11px] text-zinc-400">End</span>
                      <input
                        type="range"
                        min="1"
                        max={musicDuration}
                        step="0.1"
                        value={trimEnd}
                        onChange={(e) => setTrim(trimStart, Number(e.target.value))}
                        className="h-2 w-full cursor-pointer accent-accent"
                        aria-label="Music crop end"
                      />
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={previewTrim}
                        className="flex min-h-7 flex-1 items-center justify-center gap-1.5 rounded-md border border-line-strong bg-surface px-2 text-xs font-semibold text-zinc-100 hover:bg-surface-raised"
                      >
                        <Play className="h-3.5 w-3.5" /> Play crop
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrim(0, musicDuration)}
                        className="flex min-h-7 items-center justify-center rounded-md border border-line-strong bg-surface px-3 text-xs font-semibold text-zinc-300 hover:bg-surface-raised"
                      >
                        Full
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
        <div className="space-y-5 min-w-0">
          {voicePicker}

          {/* Voice Expression dropdown: every emotion in one place */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-white px-1">
              <Drama className="h-4 w-4 text-accent-text" />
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
                className="w-full appearance-none rounded-2xl border border-zinc-700 bg-surface px-4 py-3.5 pr-11 text-sm font-semibold text-white outline-none transition-colors focus:border-accent-text [&>optgroup]:bg-surface-hover [&>optgroup>option]:bg-surface"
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
              <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-text" />
            </div>

            <p className="px-1 text-xs leading-relaxed text-zinc-300">
              {activeExpression.description}
            </p>

            <div className="space-y-1.5">
              <span className="px-1 text-xs font-semibold text-zinc-300">
                Emotion intensity
              </span>
              <div
                className="grid grid-cols-3 rounded-2xl border border-line-strong bg-panel p-1"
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
                        ? "bg-accent hover:bg-accent-hover text-fixed-white shadow-sm"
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
              className="px-2.5 py-1 bg-rose-900/60 hover:bg-rose-800 text-fixed-white font-medium rounded-lg text-xs shrink-0"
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
          anyGenerating ||
          !inputText.trim() ||
          (quotaCountdown !== null && quotaCountdown > 0)
        }
        className="w-full py-4 rounded-2xl bg-accent hover:bg-accent-hover text-fixed-white font-semibold text-base transition-all transform active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
      >
        {isGenerating || anyGenerating ? (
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
        autoPlayKey={currentAudio?.id ?? null}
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
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FileText className="h-4 w-4 text-zinc-400" /> Script (.txt)
        </button>
        <button
          type="button"
          onClick={handleDownloadSubtitles}
          disabled={!inputText.trim()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-40"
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
