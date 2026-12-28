import React from "react";
import { AudioLines, CloudUpload, Clock3, Loader2, Trash2 } from "lucide-react";
import { AudioPlayer } from "./AudioPlayer";
import type { GeneratedAudioHistoryItem } from "../utils/audioHistory";

interface AudioHistoryProps {
  items: GeneratedAudioHistoryItem[];
  onClear: () => void;
  onDelete: (id: string) => void;
  title?: string;
  subtitle?: string;
  onSaveToCloud?: (item: GeneratedAudioHistoryItem) => void;
  savingId?: string | null;
}

export const AudioHistory: React.FC<AudioHistoryProps> = ({
  items,
  onClear,
  onDelete,
  title = "History",
  subtitle,
  onSaveToCloud,
  savingId,
}) => (
  <div className="w-full max-w-5xl mx-auto space-y-5 text-white pb-24">
    <header className="flex items-center justify-between gap-3 border-b border-zinc-800 pb-3">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-400">
          <Clock3 className="w-3.5 h-3.5" />
          <span>Generated voices</span>
        </div>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-50 sm:text-2xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>}
      </div>
      {items.length > 0 && (
        <button
          type="button"
          onClick={onClear}
          title="Clear history"
          aria-label="Clear history"
          className="p-2 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </header>

    {items.length === 0 ? (
      <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center text-zinc-300">
        <AudioLines className="w-8 h-8" />
        <p className="text-sm">Your generated voices will appear here.</p>
      </div>
    ) : (
      <div className="space-y-3">
        {items.map((item) => (
          <article
            key={item.id}
            className="space-y-2 border-b border-zinc-800 pb-3"
          >
            <div className="flex items-center justify-between gap-3 text-[11px] text-zinc-400">
              <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <span className="truncate">{item.voice}</span>
                <time
                  className="shrink-0"
                  dateTime={new Date(item.createdAt).toISOString()}
                >
                  {new Date(item.createdAt).toLocaleString()}
                </time>
              </div>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                title={`Delete ${item.voice} audio`}
                aria-label={`Delete ${item.voice} audio`}
                className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <AudioPlayer
              audioBase64={item.base64}
              mimeType={item.mimeType}
              title={item.text}
              voiceName={item.voice}
              autoPlay={false}
            />
            {onSaveToCloud && (
              <button
                type="button"
                onClick={() => onSaveToCloud(item)}
                disabled={savingId === item.id}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-700 px-3 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-500 disabled:opacity-50"
              >
                {savingId === item.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                Save to cloud
              </button>
            )}
          </article>
        ))}
      </div>
    )}
  </div>
);

import { Globe, Heart, Lock, Play } from "lucide-react";
import type { Generation } from "../lib/supabase";

interface CloudAudioHistoryProps {
  items: Generation[];
  loading: boolean;
  onTogglePublic: (item: Generation) => void;
  onDelete: (item: Generation) => void;
  busyId: string | null;
}

/** Signed-in history: cloud generations with a public/private switch. */
export const CloudAudioHistory: React.FC<CloudAudioHistoryProps> = ({
  items,
  loading,
  onTogglePublic,
  onDelete,
  busyId,
}) => (
  <div className="w-full max-w-5xl mx-auto space-y-5 text-white pb-24">
    <header className="border-b border-zinc-800 pb-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-400">
        <Clock3 className="w-3.5 h-3.5" />
        <span>Your cloud voices</span>
      </div>
      <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-50 sm:text-2xl">
        History
      </h1>
      <p className="mt-1 text-sm text-zinc-400">
        Only you can see these. Switch a voice to public and it can appear in
        Most Popular User Voices on the home page.
      </p>
    </header>

    {loading ? (
      <p className="flex items-center gap-2 text-sm text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading your voices...
      </p>
    ) : items.length === 0 ? (
      <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center text-zinc-300">
        <AudioLines className="w-8 h-8" />
        <p className="text-sm">
          Voices you create while signed in will appear here.
        </p>
      </div>
    ) : (
      <div className="space-y-3">
        {items.map((item) => (
          <article
            key={item.id}
            className="space-y-2.5 rounded-2xl border border-zinc-800 bg-[#101013] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
              <span className="min-w-0 truncate">
                {item.voice}
                {item.expression ? ` · ${item.expression}` : ""} ·{" "}
                {new Date(item.created_at).toLocaleString()}
              </span>
              <span className="inline-flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Play className="h-3 w-3" /> {item.play_count}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Heart className="h-3 w-3" /> {item.like_count}
                </span>
              </span>
            </div>
            <h2 className="text-sm font-medium leading-snug text-zinc-100">
              {item.title}
            </h2>
            {item.audioUrl ? (
              <audio
                controls
                preload="none"
                src={item.audioUrl}
                className="h-9 w-full"
                aria-label={`Play ${item.title}`}
              />
            ) : (
              <p className="text-xs text-zinc-500">Audio unavailable.</p>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onTogglePublic(item)}
                disabled={busyId === item.id}
                aria-pressed={item.is_public}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  item.is_public
                    ? "border-[#7C72E8]/70 text-[#C6BFF8] hover:border-[#7C72E8]"
                    : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
                }`}
              >
                {item.is_public ? (
                  <Globe className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                {item.is_public ? "Public" : "Private"}
              </button>
              <button
                type="button"
                onClick={() => onDelete(item)}
                disabled={busyId === item.id}
                title="Delete this voice"
                aria-label={`Delete ${item.title}`}
                className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-200 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </article>
        ))}
      </div>
    )}
  </div>
);
