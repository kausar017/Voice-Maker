import React, { useRef, useState } from "react";
import { Heart, Play } from "lucide-react";
import { useAuth } from "../lib/auth";
import {
  incrementPlayCount,
  initialsOf,
  toggleLike,
  type Generation,
} from "../lib/supabase";

export const Avatar: React.FC<{
  name: string;
  url?: string | null;
  size?: string;
}> = ({ name, url, size = "h-9 w-9 text-xs" }) =>
  url ? (
    <img
      src={url}
      alt=""
      className={`${size} shrink-0 rounded-full object-cover`}
    />
  ) : (
    <span
      className={`${size} flex shrink-0 items-center justify-center rounded-full bg-zinc-800 font-semibold text-zinc-200`}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );

export const VoiceCard: React.FC<{
  item: Generation;
  navigate: (path: string) => void;
}> = ({ item, navigate }) => {
  const { user } = useAuth();
  const [liked, setLiked] = useState(Boolean(item.likedByMe));
  const [likeCount, setLikeCount] = useState(item.like_count);
  const [playCount, setPlayCount] = useState(item.play_count);
  const countedRef = useRef(false);
  const creator = item.profiles?.display_name || "Voice-Maker user";

  const handlePlay = () => {
    if (countedRef.current) return;
    countedRef.current = true;
    setPlayCount((count) => count + 1);
    void incrementPlayCount(item.id);
  };

  const handleLike = async () => {
    if (!user) {
      navigate("/login");
      return;
    }
    const next = !liked;
    setLiked(next);
    setLikeCount((count) => count + (next ? 1 : -1));
    try {
      await toggleLike(user.id, item.id, liked);
    } catch {
      setLiked(liked);
      setLikeCount(item.like_count);
    }
  };

  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-zinc-800 bg-[#101013] p-4">
      <div className="flex items-center gap-2.5">
        <Avatar name={creator} url={item.profiles?.avatar_url} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-zinc-100">
            {creator}
          </span>
          <span className="block truncate text-[11px] text-zinc-500">
            {item.voice}
            {item.expression ? ` · ${item.expression}` : ""}
          </span>
        </span>
      </div>
      <h3 className="mt-3 line-clamp-2 min-h-10 text-sm font-semibold leading-snug text-zinc-50">
        {item.title}
      </h3>
      {item.audioUrl ? (
        <audio
          controls
          preload="none"
          src={item.audioUrl}
          onPlay={handlePlay}
          className="mt-3 h-9 w-full"
          aria-label={`Play ${item.title}`}
        />
      ) : (
        <p className="mt-3 text-xs text-zinc-500">Audio unavailable.</p>
      )}
      <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
        <span className="inline-flex items-center gap-1">
          <Play className="h-3.5 w-3.5" /> {playCount}
        </span>
        <button
          type="button"
          onClick={handleLike}
          aria-pressed={liked}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-zinc-800 ${
            liked ? "text-rose-400" : "text-zinc-400"
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} />{" "}
          {likeCount}
        </button>
      </div>
    </article>
  );
};
