import React, { useEffect, useState } from "react";
import {
  AudioLines,
  Captions,
  Clapperboard,
  Drama,
  FileText,
  Languages,
  Mic,
  Music2,
  Play,
  Sparkles,
  Star,
  UserRound,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { ThemeToggle } from "../lib/theme";
import {
  fetchPopularGenerations,
  fetchReviews,
  isSupabaseConfigured,
  type Generation,
  type Review,
} from "../lib/supabase";
import { Avatar, VoiceCard } from "./VoiceCard";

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
    icon: Clapperboard,
    title: "Video Studio",
    body: "Upload character images, write the scene script with dialogue, and generate video clips you can extend scene by scene. Video generation needs a paid Gemini API plan.",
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
    q: "Can I create videos too?",
    a: "Yes — Video Studio turns character images and a scene script with dialogue into video clips, and each clip can be extended to continue the story. Video generation requires a paid Gemini API plan and a free account; on the free tier you will see a clear message instead.",
  },
  {
    q: "Are my generated voices public?",
    a: "Voices you create while signed in are public by default, so they can appear in Most Popular User Voices and the voice library. You can switch any voice to private in your History at any time.",
  },
  {
    q: "Can I use the audio commercially?",
    a: "You are responsible for how you use generated audio, including your platform's AI-content disclosure rules. Always disclose AI-generated voice where a platform asks.",
  },
];

const ReviewCard: React.FC<{ review: Review; className?: string }> = ({
  review,
  className = "",
}) => {
  const name = review.profiles?.display_name || "Voice-Maker user";
  return (
    <figure
      className={`flex flex-col rounded-2xl border border-zinc-800 bg-surface p-5 ${className}`}
    >
      <div className="flex gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
        {Array.from({ length: 5 }).map((_, index) => (
          <Star
            key={index}
            className={`h-4 w-4 ${index < review.rating ? "fill-amber-400 text-amber-400" : "text-zinc-700"}`}
          />
        ))}
      </div>
      <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-zinc-200">
        {review.body}
      </blockquote>
      <figcaption className="mt-4 flex items-center gap-2.5">
        <Avatar name={name} url={review.profiles?.avatar_url} size="h-8 w-8 text-[11px]" />
        <span>
          <span className="block text-sm font-medium">{name}</span>
          <span className="block text-[11px] text-zinc-500">
            {new Date(review.created_at).toLocaleDateString()}
          </span>
        </span>
      </figcaption>
    </figure>
  );
};

export const Landing: React.FC<LandingProps> = ({ navigate }) => {
  const { user, displayName, signOut } = useAuth();
  const [popular, setPopular] = useState<Generation[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [reviewsPaused, setReviewsPaused] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    const load = async (attempt: number): Promise<void> => {
      const [popularResult, reviewsResult] = await Promise.allSettled([
        fetchPopularGenerations(user?.id),
        fetchReviews(20),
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
    <div className="min-h-screen bg-app text-zinc-50 antialiased">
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
            <ThemeToggle />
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
              <p className="text-xs font-semibold uppercase tracking-widest text-accent-text">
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
                  className="rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-fixed-white transition-colors hover:bg-accent-hover"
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
              className="rounded-2xl border border-zinc-800 bg-surface p-5"
              aria-label="Voice-Maker studio preview"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">TTS Studio</span>
                <span className="rounded-full border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-400">
                  Mystery / Suspense
                </span>
              </div>
              <p className="mt-4 rounded-xl border border-zinc-800 bg-panel p-4 text-sm leading-relaxed text-zinc-200">
                At midnight, footsteps echoed from the old house in the
                village. But nobody had lived in that house for twenty years!
              </p>
              <div className="mt-4 flex h-12 items-end gap-1" aria-hidden="true">
                {[10, 18, 26, 14, 32, 22, 38, 18, 28, 12, 34, 24, 16, 30, 20, 36, 14, 26, 18, 32, 22, 12, 28, 18].map(
                  (height, index) => (
                    <span
                      key={index}
                      style={{ height }}
                      className={`w-full rounded-sm ${index < 9 ? "bg-accent" : "bg-zinc-700"}`}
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
                  className="rounded-2xl border border-zinc-800 bg-surface p-5"
                >
                  <Icon className="h-5 w-5 text-accent-text" />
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
                ["3. Generate and export", "Download the audio with the script and subtitles, or generate the scene video in Video Studio, and publish."],
              ].map(([title, body]) => (
                <li
                  key={title}
                  className="rounded-2xl border border-zinc-800 bg-surface p-5"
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
              The top 15 voices from all our creators — one best voice per
              creator, ranked by plays and likes. Create one while signed
              in and it can appear here automatically.
            </p>
            {popular.length > 0 ? (
              <>
                <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  {popular.map((item) => (
                    <VoiceCard key={item.id} item={item} navigate={navigate} />
                  ))}
                </div>
                <div className="mt-8 text-center">
                  <a
                    href="/voices"
                    onClick={go("/voices")}
                    className="inline-block rounded-xl border border-zinc-700 px-6 py-3 text-sm font-semibold text-zinc-100 transition-colors hover:border-zinc-500"
                  >
                    View all voices
                  </a>
                  <p className="mt-2 text-xs text-zinc-500">
                    Only the top 15 live here — browse and search the full
                    library on its own page.
                  </p>
                </div>
              </>
            ) : (
              <div className="mt-9 rounded-2xl border border-dashed border-zinc-700 p-8 text-center">
                <AudioLines className="mx-auto h-7 w-7 text-zinc-500" />
                <p className="mt-3 text-sm font-medium text-zinc-200">
                  No public voices yet — be the first.
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
                  {loadError
                    ? "Community voices could not be loaded right now. Please try again later."
                    : "Create a voice while signed in and it appears here automatically for everyone to hear."}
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
            {reviews.length > 5 ? (
              <div
                className="reviews-marquee mt-9 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]"
                data-paused={reviewsPaused}
                onTouchStart={() => setReviewsPaused(true)}
                onTouchEnd={() => setReviewsPaused(false)}
                aria-label="User reviews, scrolling"
              >
                <div
                  className="reviews-marquee-track flex w-max gap-4 pr-4"
                  style={{ "--marquee-duration": `${Math.max(24, reviews.length * 5)}s` } as React.CSSProperties}
                >
                  {reviews.map((review) => (
                    <ReviewCard key={review.id} review={review} className="w-[85vw] max-w-[320px] shrink-0 sm:w-[320px]" />
                  ))}
                  {reviews.map((review) => (
                    <div key={`dup-${review.id}`} aria-hidden="true" className="contents">
                      <ReviewCard review={review} className="w-[85vw] max-w-[320px] shrink-0 sm:w-[320px]" />
                    </div>
                  ))}
                </div>
              </div>
            ) : reviews.length > 0 ? (
              <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {reviews.map((review) => (
                  <ReviewCard key={review.id} review={review} />
                ))}
              </div>
            ) : (
              <div className="mt-9 rounded-2xl border border-dashed border-zinc-700 p-8 text-center">
                <Star className="mx-auto h-7 w-7 text-zinc-500" />
                <p className="mt-3 text-sm font-medium text-zinc-200">
                  No reviews yet.
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
                  Signed-in users are invited to leave a review after their
                  first voice, and the latest reviews appear here.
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
              <article className="rounded-2xl border border-zinc-800 bg-surface p-6">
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
              <article className="rounded-2xl border border-accent/60 bg-surface p-6">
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
                  <li>Video Studio access (paid Gemini API plan required)</li>
                </ul>
                <a
                  href="/signup"
                  onClick={go("/signup")}
                  className="mt-6 inline-block rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-fixed-white transition-colors hover:bg-accent-hover"
                >
                  Create free account
                </a>
              </article>
            </div>
            <p className="mt-4 text-xs text-zinc-500">
              Voice cloning and Video Studio use a paid Gemini API plan and are
              not included in the free account.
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
              className="mt-7 inline-block rounded-xl bg-accent px-7 py-3 text-sm font-semibold text-fixed-white transition-colors hover:bg-accent-hover"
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
