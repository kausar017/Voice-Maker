import React, { useState } from "react";
import { Loader2, Star, X } from "lucide-react";

interface ReviewModalProps {
  onSubmit: (rating: number, body: string) => Promise<void>;
  onDismiss: () => void;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  onSubmit,
  onDismiss,
}) => {
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) {
      setError("Please write a short review first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(rating, body);
    } catch (err: any) {
      setError(err?.message || "Could not save your review. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#101013] p-6 text-zinc-50 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="review-modal-title" className="text-lg font-semibold tracking-tight">
              Enjoying Voice-Maker?
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-zinc-400">
              You have created 20 voices. A short review helps other creators
              find the studio — it will appear on the home page.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close review request"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <span className="text-xs font-medium text-zinc-300">Your rating</span>
            <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={rating === value}
                  aria-label={`${value} star${value > 1 ? "s" : ""}`}
                  onClick={() => setRating(value)}
                  className="rounded-lg p-1 transition-colors hover:bg-zinc-800"
                >
                  <Star
                    className={`h-7 w-7 ${value <= rating ? "fill-amber-400 text-amber-400" : "text-zinc-600"}`}
                  />
                </button>
              ))}
            </div>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-300">Your review</span>
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value.slice(0, 1000))}
              rows={4}
              placeholder="What do you use Voice-Maker for? What works well?"
              className="w-full resize-y rounded-xl border border-zinc-700 bg-[#0C0C0E] px-3.5 py-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#7C72E8]"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-rose-300">
              {error}
            </p>
          )}
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onDismiss}
              disabled={busy}
              className="rounded-xl border border-zinc-700 px-5 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-zinc-500 disabled:opacity-50"
            >
              Not now
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#7C72E8] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#6B61D6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Publish review
            </button>
          </div>
          <p className="text-center text-[11px] text-zinc-500">
            We ask at most twice. Once you review, we never ask again.
          </p>
        </form>
      </div>
    </div>
  );
};
