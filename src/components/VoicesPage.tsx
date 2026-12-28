import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, AudioLines, Search } from "lucide-react";
import { useAuth } from "../lib/auth";
import { ThemeToggle } from "../lib/theme";
import {
  fetchPublicVoicesPage,
  type Generation,
  type PublicVoicesSort,
} from "../lib/supabase";
import { VoiceCard } from "./VoiceCard";

const PAGE_SIZE = 20;

interface VoicesPageProps {
  navigate: (path: string) => void;
}

export const VoicesPage: React.FC<VoicesPageProps> = ({ navigate }) => {
  const { user, displayName, signOut } = useAuth();
  const [voices, setVoices] = useState<Generation[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<PublicVoicesSort>("popular");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const requestRef = useRef(0);

  // Debounce typing so each keystroke does not hit the database.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(false);
    const loadFirstPage = async () => {
      const options = {
        page: 0,
        pageSize: PAGE_SIZE,
        search,
        sort,
        currentUserId: user?.id,
      };
      try {
        return await fetchPublicVoicesPage(options);
      } catch {
        // One retry for transient network failures.
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        return fetchPublicVoicesPage(options);
      }
    };
    loadFirstPage()
      .then((result) => {
        if (requestRef.current !== request) return;
        setVoices(result.rows);
        setTotal(result.total);
        setHasMore(result.hasMore);
        setPage(0);
      })
      .catch((loadError) => {
        if (requestRef.current !== request) return;
        console.error("Could not load public voices:", loadError);
        setVoices([]);
        setTotal(0);
        setHasMore(false);
        setError(true);
      })
      .finally(() => {
        if (requestRef.current === request) setLoading(false);
      });
  }, [search, sort, user?.id]);

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    const request = requestRef.current;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const result = await fetchPublicVoicesPage({
        page: nextPage,
        pageSize: PAGE_SIZE,
        search,
        sort,
        currentUserId: user?.id,
      });
      if (requestRef.current !== request) return;
      setVoices((current) => {
        const seen = new Set(current.map((voice) => voice.id));
        return [
          ...current,
          ...result.rows.filter((voice) => !seen.has(voice.id)),
        ];
      });
      setTotal(result.total);
      setHasMore(result.hasMore);
      setPage(nextPage);
    } catch (loadError) {
      console.error("Could not load more public voices:", loadError);
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const go = (path: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    navigate(path);
  };

  return (
    <div className="min-h-screen bg-app text-zinc-50 antialiased">
      <header className="border-b border-zinc-800/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <a href="/" onClick={go("/")} className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-950">
              <AudioLines className="h-4 w-4" strokeWidth={2.25} />
            </span>
            <span className="text-[15px] font-semibold tracking-tight">
              Voice-Maker
            </span>
          </a>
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
              </>
            ) : (
              <a
                href="/login"
                onClick={go("/login")}
                className="rounded-lg px-3 py-2 text-sm text-zinc-300 transition-colors hover:bg-zinc-900 hover:text-white"
              >
                Sign in
              </a>
            )}
            <a
              href="/app"
              onClick={go("/app")}
              className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
            >
              Open studio
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
        <a
          href="/"
          onClick={go("/")}
          className="inline-flex items-center gap-1.5 text-sm text-zinc-400 transition-colors hover:text-zinc-100"
        >
          <ArrowLeft className="h-4 w-4" /> Back to home
        </a>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          All user voices
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Every voice creators chose to share publicly. Search by title or
          creator, and load more as the library grows — the home page always
          shows only the top 5.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by title, creator or voice…"
              aria-label="Search public voices"
              className="w-full rounded-xl border border-zinc-800 bg-surface py-2.5 pl-10 pr-4 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-zinc-500"
            />
          </label>
          <div
            className="flex rounded-xl border border-zinc-800 bg-surface p-1"
            role="group"
            aria-label="Sort voices"
          >
            {(
              [
                ["popular", "Most popular"],
                ["newest", "Newest"],
              ] as [PublicVoicesSort, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setSort(value)}
                aria-pressed={sort === value}
                className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
                  sort === value
                    ? "bg-white text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-5 text-xs text-zinc-500" aria-live="polite">
          {loading
            ? "Loading voices…"
            : `${total} public ${total === 1 ? "voice" : "voices"}${search ? ` matching “${search}”` : ""}`}
        </p>

        {loading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, index) => (
              <div
                key={index}
                className="h-44 animate-pulse rounded-2xl border border-zinc-800 bg-surface"
                aria-hidden="true"
              />
            ))}
          </div>
        ) : voices.length > 0 ? (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
              {voices.map((item) => (
                <VoiceCard key={item.id} item={item} navigate={navigate} />
              ))}
            </div>
            {error && (
              <p className="mt-6 text-center text-sm text-rose-400">
                More voices could not be loaded. Please try again.
              </p>
            )}
            {hasMore && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="rounded-xl border border-zinc-700 px-6 py-3 text-sm font-semibold text-zinc-100 transition-colors hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loadingMore
                    ? "Loading…"
                    : `Load more voices (${voices.length} of ${total})`}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-zinc-700 p-10 text-center">
            <AudioLines className="mx-auto h-7 w-7 text-zinc-500" />
            <p className="mt-3 text-sm font-medium text-zinc-200">
              {error
                ? "Voices could not be loaded right now."
                : search
                  ? "No voices match your search."
                  : "No public voices yet — be the first."}
            </p>
            <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
              {error
                ? "Please check your connection and try again."
                : search
                  ? "Try a different title or creator name."
                  : "Create a voice while signed in and it appears here automatically."}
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
      </main>

      <footer className="border-t border-zinc-800/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-zinc-500 sm:flex-row sm:px-6">
          <span>Voice-Maker</span>
          <a
            href="/privacy"
            onClick={go("/privacy")}
            className="hover:text-zinc-200"
          >
            Privacy Policy
          </a>
          <span>© 2026 Kausar Mia</span>
        </div>
      </footer>
    </div>
  );
};
