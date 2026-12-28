import React, { useState } from "react";
import { Sparkles, Loader2, Settings, Trash2, UserRound } from "lucide-react";
import { VOICE_PROFILES } from "../data/voiceData";
import { VoiceStudio } from "./VoiceStudio";
import type { ToastItem } from "./Toast";
import type { MyVoiceProfile } from "../utils/myVoices";
import type { GeneratedAudioHistoryItem } from "../utils/audioHistory";

interface TTSStudioProps {
  initialText?: string;
  onNavigateToHistory?: () => void;
  onNavigateToMyVoice?: () => void;
  onAudioGenerated?: (item: GeneratedAudioHistoryItem) => void;
  myVoices: MyVoiceProfile[];
  selectedVoice: string;
  onSelectVoice: (voiceId: string) => void;
  onDeleteMyVoice: (voice: MyVoiceProfile) => void;
  deletingVoiceId: string | null;
  showToast: (
    kind: ToastItem["kind"],
    message: string,
    durationMs?: number,
  ) => void;
  canGenerate?: boolean;
  onGenerateBlocked?: () => void;
}

export const TTSStudio: React.FC<TTSStudioProps> = ({
  initialText = "Welcome to Voice-Maker! Experience the next generation of realistic speech synthesis.",
  onNavigateToMyVoice,
  onAudioGenerated,
  myVoices,
  selectedVoice,
  onSelectVoice,
  onDeleteMyVoice,
  deletingVoiceId,
  showToast,
  canGenerate,
  onGenerateBlocked,
}) => {
  const [showInfoModal, setShowInfoModal] = useState(false);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-24 text-white sm:pb-10">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50 sm:text-2xl">
            Text to Speech
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-400">
            Turn any script into a 1–2 minute voice — funny, mystery, emotional
            and more. English, Bengali and other languages are supported; long
            scripts are generated part by part and merged into one audio.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowInfoModal(true)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-surface text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100"
          title="Voice model settings & details"
          aria-label="Voice model settings and details"
        >
          <Settings className="h-4 w-4" />
        </button>
      </header>

      <VoiceStudio
        idPrefix="tts"
        initialText={initialText}
        selectedVoice={selectedVoice}
        myVoices={myVoices}
        onAudioGenerated={onAudioGenerated}
        showToast={showToast}
        canGenerate={canGenerate}
        onGenerateBlocked={onGenerateBlocked}
        onInfoClick={() => setShowInfoModal(true)}
        voicePicker={
          <>
            {/* Choose a Voice Section matching mockup */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white px-1">
                <div className="flex items-center gap-0.5 text-accent-soft">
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
                      onClick={() => onSelectVoice(voice.id)}
                      className={`w-full p-3 rounded-2xl cursor-pointer text-left transition-all flex items-center justify-between border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isSelected
                          ? "bg-surface-hover border-accent "
                          : "bg-surface border-line hover:bg-surface-raised"
                      }`}
                    >
                      {/* Left: Avatar Letter Badge + Photo Avatar + Name & Subtitle */}
                      <div className="flex items-center gap-3">
                        {/* Avatar Letter circle */}
                        <div className="w-8 h-8 rounded-full bg-zinc-800 text-zinc-200 font-semibold text-xs flex items-center justify-center shrink-0 shadow-sm">
                          {voice.initial}
                        </div>

                        {/* Photo Avatar */}
                        <div className="w-10 h-10 rounded-full overflow-hidden border border-zinc-700 shrink-0 bg-zinc-800">
                          <img
                            src={voice.avatar}
                            alt={voice.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>

                        <div>
                          <h3 className="font-semibold text-sm text-white leading-tight">
                            {voice.name}
                          </h3>
                          <p className="text-xs text-zinc-400">
                            {voice.subLabel}
                          </p>
                        </div>
                      </div>

                      {/* Right: Tag Badge + Custom Radio Button matching mockup */}
                      <div className="flex items-center gap-3">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-line text-accent-chip border border-zinc-700">
                          {voice.tag}
                        </span>

                        {/* Radio Indicator */}
                        <div className="text-zinc-400">
                          {isSelected ? (
                            <div className="w-5 h-5 rounded-full border-2 border-accent-soft flex items-center justify-center">
                              <div className="w-2.5 h-2.5 rounded-full bg-accent-soft" />
                            </div>
                          ) : (
                            <div className="w-5 h-5 rounded-full border-2 border-zinc-800" />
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
                          ? "border-accent bg-surface-hover "
                          : "border-line bg-surface hover:bg-surface-raised"
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onSelectVoice(voice.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-zinc-400">
                          <UserRound className="h-5 w-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-white">
                            {voice.name}
                          </span>
                          <span className="block text-xs text-zinc-400">
                            Your cloned voice
                          </span>
                        </span>
                        <span className="ml-auto shrink-0 rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-400">
                          My Voice
                        </span>
                        <span className="shrink-0 text-zinc-400">
                          {isSelected ? (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-accent">
                              <span className="h-2.5 w-2.5 rounded-full bg-accent-soft" />
                            </span>
                          ) : (
                            <span className="block h-5 w-5 rounded-full border-2 border-zinc-700" />
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMyVoice(voice)}
                        disabled={deletingVoiceId === voice.id}
                        title={`Delete ${voice.name}`}
                        aria-label={`Delete ${voice.name}`}
                        className="shrink-0 rounded-lg p-2 text-zinc-400 transition-colors hover:bg-rose-950/60 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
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
              <button
                type="button"
                onClick={onNavigateToMyVoice}
                className="px-1 text-xs font-medium text-zinc-400 underline decoration-zinc-600 underline-offset-4 transition-colors hover:text-white"
              >
                Want your own voice? Create it in the My Voice tab
              </button>
            </div>
          </>
        }
      />

      {/* Information Modal */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-zinc-800 rounded-2xl p-6 max-w-sm w-full space-y-4 text-white shadow-sm">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-zinc-400" />
                Model & Speech Specifications
              </h3>
              <button
                onClick={() => setShowInfoModal(false)}
                className="text-stone-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Powered by Kausar Mia, Voice-Maker turns your text into expressive
              speech with a choice of natural-sounding voices.
            </p>
            <div className="text-xs text-zinc-400 space-y-1.5 bg-surface-raised p-3 rounded-xl border border-zinc-800">
              <div>
                • <strong>Kore:</strong> Calm, warm and soothing female persona
              </div>
              <div>
                • <strong>Puck:</strong> Cheerful, enthusiastic male persona
              </div>
              <div>
                • <strong>Zephyr:</strong> Modern, articulate and
                straightforward
              </div>
              <div>
                • <strong>Fenrir:</strong> Deep, resonant and authoritative
              </div>
              <div>
                • <strong>Charon:</strong> Cinematic storyteller and narrator
              </div>
              <div>
                • <strong>My Voice:</strong> Clone your own voice with two short
                recordings (paid Gemini API plan required)
              </div>
            </div>
            <button
              onClick={() => setShowInfoModal(false)}
              className="w-full py-2.5 bg-accent hover:bg-accent-hover rounded-xl text-fixed-white font-semibold text-xs"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
