import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  BadgeDollarSign,
  Check,
  CheckCircle2,
  Loader2,
  Mic,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import { convertAudioToWav24k, validateClipDuration } from '../utils/wavConvert';
import { postJson } from '../utils/api';
import type { MyVoiceProfile } from '../utils/myVoices';
import type { ToastItem } from './Toast';
import { VoiceStudio } from './VoiceStudio';
import type { GeneratedAudioHistoryItem } from '../utils/audioHistory';

const CONSENT_PHRASES = [
  {
    id: 'en-US',
    language: 'English',
    phrase:
      'I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model.',
  },
  {
    id: 'bn-IN',
    language: 'Bengali',
    phrase:
      'আমি এই ভয়েসের মালিক এবং আমি একটি সিন্থেটিক ভয়েস মডেল তৈরি করতে এই ভয়েস ব্যবহার করে Google-এর সাথে সম্মতি দিচ্ছি।',
  },
  {
    id: 'hi-IN',
    language: 'Hindi',
    phrase:
      'मैं इस आवाज का मालिक हूं और मैं सिंथेटिक आवाज मॉडल बनाने के लिए Google को इस आवाज का उपयोग करने की सहमति देता हूं',
  },
  {
    id: 'ar-XA',
    language: 'Arabic',
    phrase:
      'أنا مالك هذا الصوت وأوافق على أن تستخدم Google هذا الصوت لإنشاء نموذج صوتي اصطناعي.',
  },
  {
    id: 'es-ES',
    language: 'Spanish',
    phrase:
      'Soy el propietario de esta voz y doy mi consentimiento para que Google la utilice para crear un modelo de voz sintética.',
  },
] as const;

interface PreparedClip {
  url: string;
  durationSeconds: number;
  base64: string;
}

interface ClipRecorderProps {
  kind: 'reference' | 'consent';
  title: string;
  guidance: React.ReactNode;
  clip: PreparedClip | null;
  onClip: (clip: PreparedClip | null) => void;
}

const ClipRecorder: React.FC<ClipRecorderProps> = ({ kind, title, guidance, clip, onClip }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (clip) URL.revokeObjectURL(clip.url);
    },
    // Only clean up on unmount; clip URLs are revoked when replaced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const prepareClip = async (blob: Blob) => {
    setIsProcessing(true);
    setError(null);
    try {
      const converted = await convertAudioToWav24k(blob);
      const validationError = validateClipDuration(kind, converted.durationSeconds);
      if (validationError) {
        setError(validationError);
        onClip(null);
        return;
      }
      if (clip) URL.revokeObjectURL(clip.url);
      onClip({
        url: URL.createObjectURL(converted.blob),
        durationSeconds: converted.durationSeconds,
        base64: converted.base64,
      });
    } catch (err: any) {
      setError(err?.message || 'This audio could not be processed. Please try again.');
      onClip(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setIsRecording(false);
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Recording is not supported in this browser. Please upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      streamRef.current = stream;
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        void prepareClip(blob);
      };
      recorder.start();
      setIsRecording(true);
      setElapsed(0);
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const seconds = (Date.now() - startedAt) / 1000;
        setElapsed(seconds);
        if (seconds >= 30) stopRecording();
      }, 100);
    } catch {
      setError('Microphone access was blocked. Allow microphone permission, or upload an audio file instead.');
    }
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(wav|mp3|m4a|webm|ogg)$/i.test(file.name)) {
      setError('Please choose an audio file (WAV, MP3, M4A, WebM or OGG).');
      return;
    }
    void prepareClip(file);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#2B1A52] bg-[#0D081C] p-4">
      <h3 className="text-sm font-bold text-white">{title}</h3>
      <div className="text-xs leading-relaxed text-purple-200/75">{guidance}</div>

      <div className="flex flex-wrap items-center gap-2">
        {isRecording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="flex min-h-10 items-center gap-2 rounded-xl bg-rose-500 px-3.5 text-xs font-bold text-white transition-colors hover:bg-rose-400"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Stop · {elapsed.toFixed(1)}s
          </button>
        ) : (
          <button
            type="button"
            onClick={startRecording}
            disabled={isProcessing}
            className="flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-3.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Mic className="h-3.5 w-3.5" />
            {clip ? 'Re-record' : 'Record'}
          </button>
        )}
        <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-purple-500/50 px-3.5 text-xs font-semibold text-purple-100 transition-colors hover:border-emerald-300/70">
          <Upload className="h-3.5 w-3.5 text-emerald-300" />
          Upload audio
          <input type="file" accept="audio/*,.wav,.mp3,.m4a,.webm,.ogg" onChange={handleUpload} className="sr-only" />
        </label>
        {isProcessing && (
          <span className="flex items-center gap-1.5 text-xs text-purple-200/70">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Preparing audio…
          </span>
        )}
      </div>

      {clip && !isRecording && (
        <div className="space-y-1.5">
          <audio controls preload="metadata" src={clip.url} className="h-9 w-full" />
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Ready · {clip.durationSeconds.toFixed(1)} seconds · converted to 24 kHz mono WAV
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs leading-relaxed text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
};

interface MyVoiceProps {
  voices: MyVoiceProfile[];
  selectedVoiceId: string;
  onCreated: (voice: MyVoiceProfile) => void;
  onSelectVoice: (voiceId: string) => void;
  onAudioGenerated?: (item: GeneratedAudioHistoryItem) => void;
  onDeleteVoice: (voice: MyVoiceProfile) => void;
  deletingVoiceId: string | null;
  showToast: (kind: ToastItem['kind'], message: string, durationMs?: number) => void;
}

export const MyVoice: React.FC<MyVoiceProps> = ({
  voices,
  selectedVoiceId,
  onCreated,
  onSelectVoice,
  onAudioGenerated,
  onDeleteVoice,
  deletingVoiceId,
  showToast,
}) => {
  const [referenceClip, setReferenceClip] = useState<PreparedClip | null>(null);
  const [consentClip, setConsentClip] = useState<PreparedClip | null>(null);
  const [consentLanguage, setConsentLanguage] = useState<string>('en-US');
  const [voiceName, setVoiceName] = useState('My Voice');
  const [ownVoiceConfirmed, setOwnVoiceConfirmed] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<MyVoiceProfile | null>(null);

  const consentPhrase =
    CONSENT_PHRASES.find((item) => item.id === consentLanguage) || CONSENT_PHRASES[0];
  const canCreate =
    Boolean(referenceClip && consentClip && ownVoiceConfirmed && voiceName.trim()) && !isCreating;
  // The studio below only ever generates with a cloned voice: the selected
  // one when it is a cloned voice, otherwise the first saved voice.
  const studioVoice = voices.find((voice) => voice.id === selectedVoiceId) || voices[0] || null;

  const handleCreate = async () => {
    if (!referenceClip || !consentClip) return;
    setIsCreating(true);
    setCreateError(null);
    try {
      const { response, data } = await postJson('/api/voices', {
        name: voiceName.trim(),
        sourceAudioBase64: referenceClip.base64,
        consentAudioBase64: consentClip.base64,
      });
      if (!response.ok) {
        // Recordings stay intact so the user can retry later (e.g. after
        // adding a paid API key) without re-recording in this session.
        if (data.code === 'paid_tier_required') {
          showToast(
            'error',
            "Voice cloning needs a paid Gemini API plan — it's not available on the free tier. Add a paid API key to use My Voice.",
            10000,
          );
          setCreateError(
            'Your recordings are kept above. Once a paid Gemini API key is configured, press "Create my voice" again — no need to re-record.',
          );
        } else if (data.code === 'consent_mismatch') {
          showToast('error', 'Consent check failed. Re-record the consent sentence word for word, in the same voice and room.');
          setCreateError(data.error || 'Consent verification failed.');
        } else if (data.code === 'speaker_mismatch' || data.code === 'not_authentic') {
          showToast('error', 'The two recordings could not be verified as the same real speaker. Re-record both clips in a quiet room.');
          setCreateError(data.error || 'Speaker verification failed.');
        } else {
          showToast('error', data.error || 'Voice creation failed. Please try again.');
          setCreateError(data.error || 'Voice creation failed. Please try again.');
        }
        return;
      }
      const created = { id: data.id, name: data.name || voiceName.trim(), createdAt: Date.now() };
      onCreated(created);
      setLastCreated(created);
      showToast('success', 'Your voice is ready. Write a script below and press Generate to hear it.');
    } catch (err: any) {
      showToast('error', err?.message || 'Voice creation failed. Please try again.');
      setCreateError(err?.message || 'Voice creation failed. Please try again.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 pb-24 sm:pb-10">
      <header className="space-y-1.5 pt-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          My <span className="text-[#A855F7]">Voice</span>
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-purple-200/80">
          Clone your own voice once, then create audio with it right here — same script,
          expression and music options as TTS Studio.
        </p>
      </header>

    <section
      aria-labelledby="my-voice-heading"
      className="space-y-4 rounded-2xl border border-[#2B1A52] bg-[#120B27] p-4 shadow-md sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600/20 text-[#C084FC]">
          <AudioLines className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <h2 id="my-voice-heading" className="text-base font-bold text-white">
            Clone Your Own Voice
          </h2>
          <p className="text-xs text-purple-200/70">
            Record two short clips, then generate speech in your own voice in the studio below.
          </p>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-950/50 px-2.5 py-1 text-[11px] font-bold text-amber-200">
          <BadgeDollarSign className="h-3.5 w-3.5" />
          Paid API required
        </span>
      </div>

      <p className="rounded-xl border border-amber-500/30 bg-amber-950/30 px-3.5 py-2.5 text-xs leading-relaxed text-amber-100/90">
        Voice cloning needs a <strong>paid Gemini API plan</strong> (Paid Tier 1 or higher) — it does
        not work on the free tier. You can record and prepare everything now; creation will work once a
        paid API key is configured. Only clone your own voice.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <ClipRecorder
          kind="reference"
          title="Step 1 — Reference voice (10–30 seconds)"
          guidance={
            <>
              <p>
                Record <strong className="text-purple-100">10–30 seconds</strong> of your natural
                speaking voice in a quiet room, close to the microphone. Speak in any language.
              </p>
              <p className="mt-1.5 italic text-purple-200/60">
                You can read: “Hello, this is my natural voice. I love telling stories, and today I
                will share a short tale about a village, a river, and an old house full of memories.”
              </p>
            </>
          }
          clip={referenceClip}
          onClip={setReferenceClip}
        />

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 px-1">
            <label htmlFor="consent-language" className="text-xs font-semibold text-purple-200/80">
              Consent sentence language
            </label>
            <select
              id="consent-language"
              value={consentLanguage}
              onChange={(event) => setConsentLanguage(event.target.value)}
              className="rounded-lg border border-[#392269] bg-[#0D081C] px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-[#8B5CF6]"
            >
              {CONSENT_PHRASES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.language}
                </option>
              ))}
            </select>
          </div>
          <ClipRecorder
            kind="consent"
            title="Step 2 — Consent recording"
            guidance={
              <>
                <p>
                  Read this exact sentence <strong className="text-purple-100">word for word</strong>,
                  with the same microphone in the same room as Step 1:
                </p>
                <blockquote className="mt-2 rounded-xl border border-purple-500/40 bg-[#191038] px-3.5 py-3 text-sm font-semibold leading-relaxed text-white">
                  “{consentPhrase.phrase}”
                </blockquote>
              </>
            }
            clip={consentClip}
            onClip={setConsentClip}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block flex-1 space-y-1.5">
          <span className="text-xs font-semibold text-purple-200/80">Voice name</span>
          <input
            value={voiceName}
            onChange={(event) => setVoiceName(event.target.value.slice(0, 80))}
            placeholder="My Voice"
            className="w-full rounded-xl border border-[#392269] bg-[#0D081C] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-purple-300/40 focus:border-[#8B5CF6]"
          />
        </label>
        <button
          type="button"
          onClick={handleCreate}
          disabled={!canCreate}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 text-sm font-bold text-white shadow-[0_4px_20px_rgba(124,58,237,0.4)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isCreating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Creating your voice…
            </>
          ) : (
            <>
              <AudioLines className="h-4 w-4" /> Create my voice
            </>
          )}
        </button>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-purple-100/85">
        <input
          type="checkbox"
          checked={ownVoiceConfirmed}
          onChange={(event) => setOwnVoiceConfirmed(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-purple-500"
        />
        <span>
          This is my own voice, and I consent to creating a synthetic voice model from these recordings.
          The voice profile is stored in my Google project for up to 1 year from last use and can be
          deleted in this tab at any time.
        </span>
      </label>

      {createError && (
        <p role="alert" className="flex items-start gap-1.5 text-xs leading-relaxed text-amber-200">
          <RotateCcw className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {createError}
        </p>
      )}
    </section>

    {lastCreated && voices.some((voice) => voice.id === lastCreated.id) && (
      <section className="flex flex-col gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-950/30 p-4 shadow-md sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <p className="flex items-start gap-2 text-sm font-medium text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
          <span>
            <strong>“{lastCreated.name}” is ready.</strong> It is selected in the studio below —
            write a script there and press Generate to hear your voice.
          </span>
        </p>
        <button
          type="button"
          onClick={() => {
            onSelectVoice(lastCreated.id);
            document.getElementById('my-voice-studio')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 text-sm font-bold text-[#07120E] transition-colors hover:bg-emerald-300"
        >
          Create audio with this voice <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    )}

    <section
      aria-labelledby="saved-voices-heading"
      className="space-y-3 rounded-2xl border border-[#2B1A52] bg-[#120B27] p-4 shadow-md sm:p-5"
    >
      <h2 id="saved-voices-heading" className="text-base font-bold text-white">
        Your Saved Voices
      </h2>
      {voices.length === 0 ? (
        <p className="text-sm leading-relaxed text-purple-200/70">
          No cloned voices yet. Create one above and it will appear here, in the studio below,
          and in TTS Studio under Choose a Voice.
        </p>
      ) : (
        <div className="space-y-2">
          {voices.map((voice) => {
            const isSelected = selectedVoiceId === voice.id;
            return (
              <div
                key={voice.id}
                className={`flex w-full flex-wrap items-center gap-3 rounded-2xl border p-3 transition-all ${
                  isSelected
                    ? 'border-emerald-400/70 bg-[#10251C] shadow-[0_0_18px_rgba(52,211,153,0.25)]'
                    : 'border-[#2B1A52] bg-[#0D081C]'
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                  <UserRound className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1 basis-32">
                  <span className="block truncate text-sm font-bold text-white">{voice.name}</span>
                  <span className="block text-xs text-emerald-200/70">
                    Your cloned voice · {new Date(voice.createdAt).toLocaleDateString()}
                  </span>
                </span>
                <span className="shrink-0 rounded-full border border-emerald-400/40 bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                  My Voice
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSelectVoice(voice.id);
                    document.getElementById('my-voice-studio')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
                    isSelected
                      ? 'bg-emerald-400 text-[#07120E] hover:bg-emerald-300'
                      : 'bg-purple-600 text-white hover:bg-purple-500'
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Selected — create audio below
                    </>
                  ) : (
                    <>
                      Use this voice <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteVoice(voice)}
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
      )}
    </section>

    <section id="my-voice-studio" aria-labelledby="my-voice-studio-heading" className="scroll-mt-4 space-y-4">
      <div className="space-y-1.5 pt-2">
        <h2 id="my-voice-studio-heading" className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
          Create Audio With <span className="text-emerald-300">Your Voice</span>
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-purple-200/80">
          Write your script, pick an expression and background music — the audio is generated
          only with your cloned voice.
        </p>
      </div>

      <VoiceStudio
        idPrefix="my-voice"
        initialText="Hello! This is my own voice. Today I will tell you a short story with a surprising ending."
        selectedVoice={studioVoice?.id ?? ''}
        myVoices={voices}
        onAudioGenerated={onAudioGenerated}
        showToast={showToast}
        canGenerate={Boolean(studioVoice)}
        onGenerateBlocked={() =>
          showToast(
            'error',
            'Create your voice above first — voice cloning needs a paid Gemini API plan.',
            10000,
          )
        }
        showBrowserFallback={false}
        generateLabel="Generate With My Voice"
        voicePicker={(
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 px-1 text-sm font-bold text-white">
              <UserRound className="h-4 w-4 text-emerald-300" />
              <span>Your Voice</span>
            </div>
            {voices.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-purple-500/50 bg-[#120B27] p-4 text-sm leading-relaxed text-purple-200/75">
                No cloned voice yet. Create your voice above first — voice cloning needs a paid
                Gemini API plan. You can still write your script and prepare everything here.
              </p>
            ) : (
              <div className="space-y-2">
                {voices.map((voice) => {
                  const isSelected = studioVoice?.id === voice.id;
                  return (
                    <button
                      key={voice.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectVoice(voice.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                        isSelected
                          ? 'border-emerald-400/70 bg-[#10251C] shadow-[0_0_18px_rgba(52,211,153,0.25)]'
                          : 'border-[#2B1A52] bg-[#120B27] hover:bg-[#160E30]'
                      }`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                        <UserRound className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-white">{voice.name}</span>
                        <span className="block text-xs text-emerald-200/70">Your cloned voice</span>
                      </span>
                      <span className="shrink-0 rounded-full border border-emerald-400/40 bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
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
                  );
                })}
              </div>
            )}
          </div>
        )}
      />
    </section>
    </div>
  );
};
