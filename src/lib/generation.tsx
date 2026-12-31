import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Loader2 } from "lucide-react";
import {
  VOICE_EXPRESSIONS,
  composeExpressionStyle,
  type ExpressionIntensity,
} from "../data/voiceData";
import { splitScriptIntoChunks } from "../utils/scriptTools";
import { mergeAudioPartsBase64 } from "../utils/wavMerge";
import { postJson } from "../utils/api";
import { audioBlobToBase64, mixSpeechWithMusic } from "../utils/audioMix";
import { getCachedAudio, setCachedAudio } from "../utils/speechFallback";
import type { GeneratedAudioHistoryItem } from "../utils/audioHistory";
import type { MyVoiceProfile } from "../utils/myVoices";
import { ToastStack, useToasts, type ToastItem } from "../components/Toast";

export interface BackgroundTrack {
  blob: Blob;
  name: string;
  mimeType: string;
  url: string;
  duration?: number;
}

export interface CurrentAudio {
  id: string;
  base64: string;
  text: string;
  voice: string;
  createdAt: number;
  modelUsed?: string;
}

export interface StudioState {
  inputText: string;
  selectedStyle: string;
  intensity: ExpressionIntensity;
  musicMode: "ai" | "upload";
  musicPrompt: string;
  musicVolume: number;
  musicTrimStart: number;
  musicTrimEnd: number | null;
  backgroundTrack: BackgroundTrack | null;
  mixedAudioUrl: string | null;
  isGeneratingMusic: boolean;
  isMixingAudio: boolean;
  musicError: string | null;
  currentAudio: CurrentAudio | null;
  errorMsg: string | null;
  quotaCountdown: number | null;
  isGenerating: boolean;
  generationProgress: { current: number; total: number } | null;
}

const DEFAULT_SCRIPTS: Record<string, string> = {
  tts: "At midnight, footsteps echoed from the old house in the village. But nobody had lived in that house for twenty years!",
  "my-voice":
    "Hello! This is my own voice. Today I will tell you a short story with a surprising ending.",
};

const storageKey = (id: string) => `voicemaker-studio-${id}`;

function loadStudio(id: string): StudioState {
  const base: StudioState = {
    inputText: DEFAULT_SCRIPTS[id] ?? "",
    selectedStyle: "mystery-horror",
    intensity: "normal",
    musicMode: "ai",
    musicPrompt:
      "Soft cinematic piano and warm ambient strings, calm and unobtrusive",
    musicVolume: 18,
    musicTrimStart: 0,
    musicTrimEnd: null,
    backgroundTrack: null,
    mixedAudioUrl: null,
    isGeneratingMusic: false,
    isMixingAudio: false,
    musicError: null,
    currentAudio: null,
    errorMsg: null,
    quotaCountdown: null,
    isGenerating: false,
    generationProgress: null,
  };
  try {
    const raw = window.localStorage.getItem(storageKey(id));
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<StudioState>;
    return {
      ...base,
      // A saved empty string means the user cleared the script on purpose.
      inputText:
        typeof saved.inputText === "string" ? saved.inputText : base.inputText,
      selectedStyle: saved.selectedStyle ?? base.selectedStyle,
      intensity: saved.intensity ?? base.intensity,
      musicMode: saved.musicMode ?? base.musicMode,
      musicPrompt: saved.musicPrompt ?? base.musicPrompt,
      musicVolume:
        typeof saved.musicVolume === "number"
          ? saved.musicVolume
          : base.musicVolume,
    };
  } catch {
    return base;
  }
}

interface GenerateOptions {
  voice: string;
  myVoices: MyVoiceProfile[];
  canGenerate: boolean;
  onGenerateBlocked?: () => void;
}

interface GenerationContextValue {
  studios: Record<string, StudioState>;
  updateStudio: (
    id: string,
    patch: Partial<StudioState> | ((prev: StudioState) => Partial<StudioState>),
  ) => void;
  generate: (id: string, options: GenerateOptions) => Promise<void>;
  anyGenerating: boolean;
  showToast: (
    kind: ToastItem["kind"],
    message: string,
    durationMs?: number,
  ) => void;
  registerAudioGeneratedHandler: (
    handler: ((item: GeneratedAudioHistoryItem) => void) | null,
  ) => void;
}

const GenerationContext = createContext<GenerationContextValue | null>(null);

export function useGeneration(): GenerationContextValue {
  const ctx = useContext(GenerationContext);
  if (!ctx) throw new Error("useGeneration must be used within GenerationProvider");
  return ctx;
}

/**
 * App-level generation store. It lives above the router, so switching tabs
 * or going to the home page never unmounts an in-flight generation or
 * resets the script/settings. Studio settings persist in localStorage
 * until the user clears them manually.
 */
export function GenerationProvider({ children }: { children: React.ReactNode }) {
  const [studios, setStudios] = useState<Record<string, StudioState>>(() => ({
    tts: loadStudio("tts"),
    "my-voice": loadStudio("my-voice"),
  }));
  const studiosRef = useRef(studios);
  studiosRef.current = studios;
  const handlerRef = useRef<
    ((item: GeneratedAudioHistoryItem) => void) | null
  >(null);
  const { toasts, showToast, dismissToast } = useToasts();

  const updateStudio = useCallback<GenerationContextValue["updateStudio"]>(
    (id, patch) => {
      setStudios((prev) => {
        const current = prev[id] ?? loadStudio(id);
        const next = {
          ...current,
          ...(typeof patch === "function" ? patch(current) : patch),
        };
        return { ...prev, [id]: next };
      });
    },
    [],
  );

  // Persist script + settings (never audio blobs) so a reload or route
  // change restores exactly what the user left. Only an explicit Clear
  // (or choosing a sample) empties the script.
  useEffect(() => {
    for (const [id, studio] of Object.entries(studios)) {
      try {
        window.localStorage.setItem(
          storageKey(id),
          JSON.stringify({
            inputText: studio.inputText,
            selectedStyle: studio.selectedStyle,
            intensity: studio.intensity,
            musicMode: studio.musicMode,
            musicPrompt: studio.musicPrompt,
            musicVolume: studio.musicVolume,
          }),
        );
      } catch {
        // Persistence is best-effort.
      }
    }
  }, [studios]);

  // Rate-limit countdown ticks at app level.
  useEffect(() => {
    const interval = window.setInterval(() => {
      setStudios((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [id, studio] of Object.entries(prev)) {
          if (studio.quotaCountdown !== null && studio.quotaCountdown > 0) {
            changed = true;
            next[id] = {
              ...studio,
              quotaCountdown:
                studio.quotaCountdown > 1 ? studio.quotaCountdown - 1 : null,
            };
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const reportGenerated = useCallback((item: GeneratedAudioHistoryItem) => {
    handlerRef.current?.(item);
  }, []);

  // Music mixing runs here so leaving the studio mid-mix does not cancel it.
  const mixKeyRef = useRef<Record<string, string>>({});
  const mixTimerRef = useRef<Record<string, number>>({});
  useEffect(() => {
    for (const [id, studio] of Object.entries(studios)) {
      const audio = studio.currentAudio;
      if (!audio) continue;
      const expression =
        VOICE_EXPRESSIONS.find((item) => item.id === studio.selectedStyle)
          ?.label ?? "";
      if (!studio.backgroundTrack) {
        const key = `${audio.id}:plain`;
        if (mixKeyRef.current[id] !== key) {
          mixKeyRef.current[id] = key;
          reportGenerated({
            id: audio.id,
            text: audio.text,
            voice: audio.voice,
            expression,
            base64: audio.base64,
            mimeType: "audio/wav",
            createdAt: audio.createdAt,
          });
        }
        continue;
      }
      const key = `${audio.id}:${studio.backgroundTrack.name}:${studio.musicVolume}:${studio.musicTrimStart}:${studio.musicTrimEnd ?? "full"}`;
      if (mixKeyRef.current[id] === key) continue;
      mixKeyRef.current[id] = key;
      const track = studio.backgroundTrack;
      const volume = studio.musicVolume;
      const trimStart = studio.musicTrimStart;
      const trimEnd = studio.musicTrimEnd;
      updateStudio(id, { isMixingAudio: true });
      // Debounce: dragging crop/level sliders should not remix + re-upload
      // on every tick. Wait until the user settles, then mix once.
      window.clearTimeout(mixTimerRef.current[id]);
      mixTimerRef.current[id] = window.setTimeout(() => {
      mixSpeechWithMusic(audio.base64, track.blob, volume / 100, trimStart, trimEnd)
        .then(async (mixedBlob) => {
          const url = URL.createObjectURL(mixedBlob);
          const mixedBase64 = await audioBlobToBase64(mixedBlob);
          const prevUrl = studiosRef.current[id]?.mixedAudioUrl;
          if (prevUrl) URL.revokeObjectURL(prevUrl);
          updateStudio(id, { mixedAudioUrl: url, isMixingAudio: false });
          reportGenerated({
            id: audio.id,
            text: audio.text,
            voice: audio.voice,
            expression,
            base64: mixedBase64,
            mimeType: mixedBlob.type || "audio/wav",
            createdAt: audio.createdAt,
          });
        })
        .catch((error: unknown) => {
          updateStudio(id, {
            mixedAudioUrl: null,
            isMixingAudio: false,
            musicError:
              error instanceof Error
                ? error.message
                : "Could not mix this audio track.",
          });
        });
      }, 800);
    }
  }, [studios, reportGenerated, updateStudio]);

  const generate = useCallback(
    async (id: string, options: GenerateOptions) => {
      const studio = studiosRef.current[id];
      if (!studio) return;
      if (Object.values(studiosRef.current).some((s) => s.isGenerating)) {
        showToast("info", "A voice is already generating — please wait for it to finish.");
        return;
      }
      if (!options.canGenerate) {
        options.onGenerateBlocked?.();
        return;
      }
      const script = studio.inputText.trim();
      if (!script) {
        updateStudio(id, { errorMsg: "Please enter some text to generate audio." });
        return;
      }
      const activeExpression =
        VOICE_EXPRESSIONS.find((item) => item.id === studio.selectedStyle) ||
        VOICE_EXPRESSIONS[0];
      const composedStyle = composeExpressionStyle(
        activeExpression,
        studio.intensity,
      );

      const generateChunk = async (chunkText: string): Promise<string> => {
        const cacheKey = `${options.voice}::${activeExpression.id}::${studio.intensity}::${chunkText}::${composedStyle}`;
        const cached = getCachedAudio(cacheKey);
        if (cached) return cached;
        let lastError: Error | null = null;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const { response, data } = await postJson("/api/tts", {
              text: chunkText,
              voice: options.voice,
              style: composedStyle,
            });
            if (!response.ok) {
              if (response.status === 429 || data.isQuotaExceeded) {
                const waitTime = data.retrySeconds || 56;
                updateStudio(id, { quotaCountdown: waitTime });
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
          } catch (err) {
            lastError =
              err instanceof Error ? err : new Error("Unable to generate audio.");
            if (/free tier limit/i.test(lastError.message)) throw lastError;
            if (attempt === 0)
              await new Promise((resolve) => setTimeout(resolve, 2000));
          }
        }
        throw lastError || new Error("Unable to generate audio. Please try again.");
      };

      updateStudio(id, { errorMsg: null, isGenerating: true });
      const chunks = splitScriptIntoChunks(script);
      try {
        const parts: string[] = [];
        for (let index = 0; index < chunks.length; index += 1) {
          updateStudio(id, {
            generationProgress:
              chunks.length > 1
                ? { current: index + 1, total: chunks.length }
                : null,
          });
          parts.push(await generateChunk(chunks[index]));
        }
        const mergedBase64 = await mergeAudioPartsBase64(parts);
        const voiceLabel =
          options.myVoices.find((voice) => voice.id === options.voice)?.name ||
          options.voice;
        const audio: CurrentAudio = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          base64: mergedBase64,
          text: script,
          voice: voiceLabel,
          createdAt: Date.now(),
          modelUsed:
            chunks.length > 1
              ? `gemini-tts (${chunks.length} parts merged)`
              : "gemini-tts",
        };
        updateStudio(id, { currentAudio: audio });
        reportGenerated({
          id: audio.id,
          text: script,
          voice: voiceLabel,
          expression: activeExpression.label,
          base64: mergedBase64,
          mimeType: "audio/wav",
          createdAt: audio.createdAt,
        });
        if (window.location.pathname !== "/app") {
          showToast(
            "success",
            "Your voice is ready — open the studio to listen.",
            10000,
          );
        }
      } catch (err) {
        console.error("TTS Generation error:", err);
        const message =
          err instanceof Error
            ? err.message
            : "Unable to generate audio. Please try again.";
        updateStudio(id, { errorMsg: message });
        if (window.location.pathname !== "/app") {
          showToast("error", message, 10000);
        }
      } finally {
        updateStudio(id, { isGenerating: false, generationProgress: null });
      }
    },
    [reportGenerated, showToast, updateStudio],
  );

  const registerAudioGeneratedHandler = useCallback(
    (handler: ((item: GeneratedAudioHistoryItem) => void) | null) => {
      handlerRef.current = handler;
    },
    [],
  );

  const generatingStudio = Object.values(studios).find((s) => s.isGenerating);

  return (
    <GenerationContext.Provider
      value={{
        studios,
        updateStudio,
        generate,
        anyGenerating: Boolean(generatingStudio),
        showToast,
        registerAudioGeneratedHandler,
      }}
    >
      {children}
      {generatingStudio && (
        <button
          type="button"
          onClick={() => {
            window.history.pushState(null, "", "/app");
            window.dispatchEvent(new PopStateEvent("popstate"));
          }}
          className="fixed bottom-24 right-4 z-[55] flex items-center gap-2.5 rounded-2xl border border-line-strong bg-surface px-4 py-3 text-sm font-medium text-zinc-100 shadow-lg sm:bottom-8"
          aria-live="polite"
        >
          <Loader2 className="h-4 w-4 animate-spin text-accent-text" />
          <span>
            {generatingStudio.generationProgress
              ? `Generating part ${generatingStudio.generationProgress.current}/${generatingStudio.generationProgress.total}…`
              : "Generating voice…"}{" "}
            <span className="text-zinc-400">You can keep browsing.</span>
          </span>
        </button>
      )}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </GenerationContext.Provider>
  );
}
