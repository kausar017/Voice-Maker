import React from "react";
import { AudioLines, Clock3, Trash2 } from "lucide-react";
import { AudioPlayer } from "./AudioPlayer";
import type { GeneratedAudioHistoryItem } from "../utils/audioHistory";

interface AudioHistoryProps {
  items: GeneratedAudioHistoryItem[];
  onClear: () => void;
  onDelete: (id: string) => void;
}

export const AudioHistory: React.FC<AudioHistoryProps> = ({
  items,
  onClear,
  onDelete,
}) => (
  <div className="w-full max-w-5xl mx-auto space-y-5 text-white pb-24">
    <header className="flex items-center justify-between gap-3 border-b border-zinc-800 pb-3">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-400">
          <Clock3 className="w-3.5 h-3.5" />
          <span>Generated voices</span>
        </div>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-50 sm:text-2xl">
          History
        </h1>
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
          </article>
        ))}
      </div>
    )}
  </div>
);
