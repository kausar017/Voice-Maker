import React, { useState } from 'react';
import { Sparkles, Loader2, Settings, Trash2, UserRound } from 'lucide-react';
import { VOICE_PROFILES } from '../data/voiceData';
import microphoneImage from '../assets/images/microphone_glow_violet_1790654219590.jpg';
import { VoiceStudio } from './VoiceStudio';
import type { ToastItem } from './Toast';
import type { MyVoiceProfile } from '../utils/myVoices';
import type { GeneratedAudioHistoryItem } from '../utils/audioHistory';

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
  showToast: (kind: ToastItem['kind'], message: string, durationMs?: number) => void;
}

export const TTSStudio: React.FC<TTSStudioProps> = ({
  initialText = 'Welcome to Voice-Maker! Experience the next generation of realistic speech synthesis.',
  onNavigateToMyVoice,
  onAudioGenerated,
  myVoices,
  selectedVoice,
  onSelectVoice,
  onDeleteMyVoice,
  deletingVoiceId,
  showToast,
}) => {
  const [showInfoModal, setShowInfoModal] = useState(false);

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

      <VoiceStudio
        idPrefix="tts"
        initialText={initialText}
        selectedVoice={selectedVoice}
        myVoices={myVoices}
        onAudioGenerated={onAudioGenerated}
        showToast={showToast}
        onInfoClick={() => setShowInfoModal(true)}
        voicePicker={(
          <>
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
                onClick={() => onSelectVoice(voice.id)}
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
                  onClick={() => onSelectVoice(voice.id)}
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
                  onClick={() => onDeleteMyVoice(voice)}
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
        <button
          type="button"
          onClick={onNavigateToMyVoice}
          className="px-1 text-xs font-medium text-purple-300/70 underline decoration-purple-500/40 underline-offset-4 transition-colors hover:text-emerald-200"
        >
          Want your own voice? Create it in the My Voice tab
        </button>
      </div>

          </>
        )}
      />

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
