import React, { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Captions,
  Clapperboard,
  Drama,
  FileText,
  Heart,
  Languages,
  Mic,
  Music2,
  Play,
  Sparkles,
  Star,
  UserRound,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import {
  fetchPopularGenerations,
  fetchReviews,
  incrementPlayCount,
  initialsOf,
  isSupabaseConfigured,
  toggleLike,
  type Generation,
  type Review,
} from "../lib/supabase";

interface LandingProps {
  navigate: (path: string) => void;
}

const FEATURES = [
  {
    icon: Drama,
    title: "31 voice expressions",
    body: "Funny, mystery, sorrow, horror, romantic and more — each with mild, normal or strong intensity, so the delivery matches the story.",
  },
  {
    icon: Languages,
    title: "English, Bengali and more",
    body: "Write your script in the language your audience speaks. Long scripts are generated part by part and merged into one clean audio.",
  },
  {
    icon: UserRound,
    title: "Clone your own voice",
    body: "Record a short sample and a consent phrase, then create audio in your own voice. Available with a paid Gemini API plan.",
  },
  {
    icon: Music2,
    title: "Background music built in",
    body: "Generate an instrumental track or upload your own, then mix it under the voice at the level you choose.",
  },
  {
    icon: Captions,
    title: "Video-ready exports",
    body: "Download the audio together with the script and estimated subtitles, ready for your video editor.",
  },
  {
    icon: Sparkles,
    title: "Ask AI help and ideas",
    body: "Stuck on a script or a setting? Ask AI explains how to use Voice-Maker and helps you shape story ideas.",
  },
];

const USE_CASES = [
  {
    icon: Clapperboard,
    title: "Short story videos",
    body: "Funny and mystery stories for YouTube Shorts, Facebook Reels and TikTok — hook, twist and a clean 1-minute voice.",
  },
  {
    icon: Mic,
    title: "Narration and voiceover",
    body: "Documentary, news-style and children's story delivery without recording equipment or a quiet room.",
  },
  {
    icon: FileText,
    title: "Learning and accessibility",
    body: "Turn notes, lessons and articles into audio you can listen to anywhere, in your own language.",
  },
];

const FAQS = [
  {
    q: "Do I need an account to try Voice-Maker?",
    a: "No. You can create 3 voices as a guest. After that, create a free account to keep generating without a limit and to save your history in the cloud.",
  },
  {
    q: "Which languages are supported?",
    a: "English and Bengali work well, and other languages supported by the speech model can be used too. Just write the script in your language.",
  },
  {
    q: "Can I use my own voice?",
    a: "Yes — the My Voice tab can clone your own voice from a short recording plus a consent phrase. Voice cloning requires a paid Gemini API plan; on the free tier you will see a clear message instead.",
  },
  {
    q: "Are my generated voices public?",
    a: "No. Every voice you create is private by default. It only appears in Most Popular User Voices if you switch it to public in your History.",
  },
  {
    q: "Can I use the audio commercially?",
    a: "You are responsible for how you use generated audio, including your platform's AI-content disclosure rules. Always disclose AI-generated voice where a platform asks.",
  },
];

const Avatar: React.FC<{ name: string; url?: string | null; size?: string }> = ({
  name,
  url,
  size = "h-9 w-9 text-xs",
}) =>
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

const PopularCard: React.FC<{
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

export const Landing: React.FC<LandingProps> = ({ navigate }) => {
  const { user, displayName, signOut } = useAuth();
  const [popular, setPopular] = useState<Generation[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    const load = async (attempt: number): Promise<void> => {
      const [popularResult, reviewsResult] = await Promise.allSettled([
        fetchPopularGenerations(user?.id),
        fetchReviews(),
      ]);
      if (cancelled) return;
      if (popularResult.status === "fulfilled") setPopular(popularResult.value);
      if (reviewsResult.status === "fulfilled") setReviews(reviewsResult.value);
      const failed =
        popularResult.status === "rejected" || reviewsResult.status === "rejected";
      if (failed && attempt < 1) {
        window.setTimeout(() => void load(attempt + 1), 1500);
        return;
      }
      if (failed) {
        console.error(
          "Could not load community content:",
          popularResult.status === "rejected" ? popularResult.reason : reviewsResult.status === "rejected" ? reviewsResult.reason : null,
        );
        setLoadError(true);
      }
    };
    void load(0);
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const go = (path: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    navigate(path);
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-50 antialiased">
      <header className="border-b border-zinc-800/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <a href="/" onClick={go("/")} className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-950">
              <AudioLines className="h-4.5 w-4.5" strokeWidth={2.25} />
            </span>
            <span className="text-[15px] font-semibold tracking-tight">
              Voice-Maker
            </span>
          </a>
          <nav className="hidden items-center gap-6 text-sm text-zinc-400 md:flex">
            <a href="#features" className="hover:text-zinc-100">Features</a>
            <a href="#popular" className="hover:text-zinc-100">Popular voices</a>
            <a href="#reviews" className="hover:text-zinc-100">Reviews</a>
            <a href="#faq" className="hover:text-zinc-100">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden max-w-36 truncate text-sm text-zinc-400 sm:block">
                  {displayName}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="rounded-lg px-3 py-2 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-white"
                >
                  Sign out
                </button>
                <a
                  href="/app"
                  onClick={go("/app")}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
                >
                  Open studio
                </a>
              </>
            ) : (
              <>
                <a
                  href="/login"
                  onClick={go("/login")}
                  className="rounded-lg px-3 py-2 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-white"
                >
                  Sign in
                </a>
                <a
                  href="/app"
                  onClick={go("/app")}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
                >
                  Start free
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#A79DF5]">
                Text to speech studio
              </p>
              <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
                Turn a script into a voice your audience remembers.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-400">
                Write a funny or mystery story, pick one of 31 expressions,
                and generate a clean 1–2 minute voice in English, Bengali and
                more — with background music, subtitles and your own cloned
                voice when you want it.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a
                  href="/app"
                  onClick={go("/app")}
                  className="rounded-xl bg-[#7C72E8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#6B61D6]"
                >
                  Create your first voice — free
                </a>
                <a
                  href="#popular"
                  className="rounded-xl border border-zinc-700 px-6 py-3 text-sm font-semibold text-zinc-100 transition-colors hover:border-zinc-500"
                >
                  Hear popular voices
                </a>
              </div>
              <p className="mt-4 text-xs text-zinc-500">
                3 free voices without an account · Unlimited with a free
                account · No card required
              </p>
              <dl className="mt-9 grid max-w-md grid-cols-3 gap-4 border-t border-zinc-800 pt-6">
                {[
                  ["31", "expressions"],
                  ["5", "studio voices"],
                  ["1–2 min", "per script"],
                ].map(([value, label]) => (
                  <div key={label}>
                    <dt className="sr-only">{label}</dt>
                    <dd className="text-xl font-semibold">{value}</dd>
                    <dd className="text-xs text-zinc-500">{label}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Studio preview card */}
            <div
              className="rounded-2xl border border-zinc-800 bg-[#101013] p-5"
              aria-label="Voice-Maker studio preview"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">TTS Studio</span>
                <span className="rounded-full border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-400">
                  Mystery / Suspense
                </span>
              </div>
              <p className="mt-4 rounded-xl border border-zinc-800 bg-[#0C0C0E] p-4 text-sm leading-relaxed text-zinc-200">
                At midnight, footsteps echoed from the old house in the
                village. But nobody had lived in that house for twenty years!
              </p>
              <div className="mt-4 flex h-12 items-end gap-1" aria-hidden="true">
                {[10, 18, 26, 14, 32, 22, 38, 18, 28, 12, 34, 24, 16, 30, 20, 36, 14, 26, 18, 32, 22, 12, 28, 18].map(
                  (height, index) => (
                    <span
                      key={index}
                      style={{ height }}
                      className={`w-full rounded-sm ${index < 9 ? "bg-[#7C72E8]" : "bg-zinc-700"}`}
                    />
                  ),
                )}
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-zinc-500">
                <span>Fenrir · Male voice</span>
                <span>0:08 · WAV</span>
              </div>
              <a
                href="/app"
                onClick={go("/app")}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
              >
                <Play className="h-4 w-4" /> Try it with your script
              </a>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-t border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Everything a story voice needs
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
              One studio for script, expression, music and export — built for
              creators who publish every day.
            </p>
            <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <article
                  key={title}
                  className="rounded-2xl border border-zinc-800 bg-[#101013] p-5"
                >
                  <Icon className="h-5 w-5 text-[#A79DF5]" />
                  <h3 className="mt-3 text-[15px] font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                    {body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How it works + use cases */}
        <section className="border-t border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              From script to published video
            </h2>
            <ol className="mt-9 grid gap-4 md:grid-cols-3">
              {[
                ["1. Write the script", "Paste your story. Short sentences and a hook in the first line keep listeners watching."],
                ["2. Choose voice and emotion", "Pick a studio voice or your cloned voice, then set the expression and intensity."],
                ["3. Generate and export", "Download the audio with the script and subtitles, add your visuals, and publish."],
              ].map(([title, body]) => (
                <li
                  key={title}
                  className="rounded-2xl border border-zinc-800 bg-[#101013] p-5"
                >
                  <h3 className="text-[15px] font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {USE_CASES.map(({ icon: Icon, title, body }) => (
                <article
                  key={title}
                  className="rounded-2xl border border-zinc-800 p-5"
                >
                  <Icon className="h-5 w-5 text-zinc-300" />
                  <h3 className="mt-3 text-[15px] font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Most Popular User Voices */}
        <section id="popular" className="border-t border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Most Popular User Voices
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
              Voices from our creators, ranked by plays and likes. Create
              one while signed in and it appears here automatically.
            </p>
            {popular.length > 0 ? (
              <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {popular.map((item) => (
                  <PopularCard key={item.id} item={item} navigate={navigate} />
                ))}
              </div>
            ) : (
              <div className="mt-9 rounded-2xl border border-dashed border-zinc-700 p-8 text-center">
                <AudioLines className="mx-auto h-7 w-7 text-zinc-500" />
                <p className="mt-3 text-sm font-medium text-zinc-200">
                  No public voices yet — be the first.
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
                  {loadError
                    ? "Community voices could not be loaded right now. Please try again later."
                    : "Create a voice, switch it to public in your History, and it can appear here for everyone to hear."}
                </p>
                <a
                  href="/app"
                  onClick={go("/app")}
                  className="mt-5 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
                >
                  Create a voice
                </a>
              </div>
            )}
          </div>
        </section>

        {/* Reviews */}
        <section id="reviews" className="border-t border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              What users say
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
              Real reviews from signed-in creators, shown automatically after
              they share their experience.
            </p>
            {reviews.length > 0 ? (
              <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {reviews.map((review) => {
                  const name =
                    review.profiles?.display_name || "Voice-Maker user";
                  return (
                    <figure
                      key={review.id}
                      className="rounded-2xl border border-zinc-800 bg-[#101013] p-5"
                    >
                      <div
                        className="flex gap-0.5"
                        aria-label={`${review.rating} out of 5 stars`}
                      >
                        {Array.from({ length: 5 }).map((_, index) => (
                          <Star
                            key={index}
                            className={`h-4 w-4 ${index < review.rating ? "fill-amber-400 text-amber-400" : "text-zinc-700"}`}
                          />
                        ))}
                      </div>
                      <blockquote className="mt-3 text-sm leading-relaxed text-zinc-200">
                        {review.body}
                      </blockquote>
                      <figcaption className="mt-4 flex items-center gap-2.5">
                        <Avatar
                          name={name}
                          url={review.profiles?.avatar_url}
                          size="h-8 w-8 text-[11px]"
                        />
                        <span>
                          <span className="block text-sm font-medium">{name}</span>
                          <span className="block text-[11px] text-zinc-500">
                            {new Date(review.created_at).toLocaleDateString()}
                          </span>
                        </span>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            ) : (
              <div className="mt-9 rounded-2xl border border-dashed border-zinc-700 p-8 text-center">
                <Star className="mx-auto h-7 w-7 text-zinc-500" />
                <p className="mt-3 text-sm font-medium text-zinc-200">
                  No reviews yet.
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
                  After creating 20 voices, signed-in users are invited to
                  leave the first reviews here.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Pricing */}
        <section className="border-t border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Simple, honest pricing
            </h2>
            <div className="mt-9 grid gap-4 md:grid-cols-2">
              <article className="rounded-2xl border border-zinc-800 bg-[#101013] p-6">
                <h3 className="text-[15px] font-semibold">Guest</h3>
                <p className="mt-2 text-3xl font-semibold">
                  Free
                  <span className="ml-2 text-sm font-normal text-zinc-500">
                    no account
                  </span>
                </p>
                <ul className="mt-4 space-y-2 text-sm text-zinc-400">
                  <li>3 voice generations</li>
                  <li>All 31 expressions and studio voices</li>
                  <li>History saved on this device</li>
                </ul>
                <a
                  href="/app"
                  onClick={go("/app")}
                  className="mt-6 inline-block rounded-xl border border-zinc-700 px-5 py-2.5 text-sm font-semibold transition-colors hover:border-zinc-500"
                >
                  Try as guest
                </a>
              </article>
              <article className="rounded-2xl border border-[#7C72E8]/60 bg-[#101013] p-6">
                <h3 className="text-[15px] font-semibold">Free account</h3>
                <p className="mt-2 text-3xl font-semibold">
                  Free
                  <span className="ml-2 text-sm font-normal text-zinc-500">
                    sign up in a minute
                  </span>
                </p>
                <ul className="mt-4 space-y-2 text-sm text-zinc-400">
                  <li>Unlimited voice generations</li>
                  <li>Cloud history on every device</li>
                  <li>Publish voices to Most Popular User Voices</li>
                  <li>Leave a review for other creators</li>
                </ul>
                <a
                  href="/signup"
                  onClick={go("/signup")}
                  className="mt-6 inline-block rounded-xl bg-[#7C72E8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#6B61D6]"
                >
                  Create free account
                </a>
              </article>
            </div>
            <p className="mt-4 text-xs text-zinc-500">
              Voice cloning uses a paid Gemini API plan and is not included in
              the free account.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-zinc-800/80">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Frequently asked questions
            </h2>
            <div className="mt-8 divide-y divide-zinc-800 border-y border-zinc-800">
              {FAQS.map(({ q, a }) => (
                <details key={q} className="group py-4">
                  <summary className="cursor-pointer list-none text-[15px] font-medium text-zinc-100 marker:hidden">
                    {q}
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Your next story deserves a better voice.
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
              Start with 3 free voices. When you are ready, a free account
              removes the limit.
            </p>
            <a
              href="/app"
              onClick={go("/app")}
              className="mt-7 inline-block rounded-xl bg-[#7C72E8] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#6B61D6]"
            >
              Open the studio
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-zinc-500 sm:flex-row sm:px-6">
          <span className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-zinc-950">
              <AudioLines className="h-4 w-4" strokeWidth={2.25} />
            </span>
            Voice-Maker
          </span>
          <nav className="flex gap-5">
            <a href="#features" className="hover:text-zinc-200">Features</a>
            <a href="#popular" className="hover:text-zinc-200">Popular voices</a>
            <a
              href="/privacy"
              onClick={go("/privacy")}
              className="hover:text-zinc-200"
            >
              Privacy Policy
            </a>
          </nav>
          <span>© 2026 Kausar Mia</span>
        </div>
      </footer>
    </div>
  );
};
