import React, { useEffect, useState } from "react";
import { AudioLines, Loader2 } from "lucide-react";
import { useAuth } from "../lib/auth";
import { ThemeToggle } from "../lib/theme";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

interface AuthPageProps {
  mode: "login" | "signup";
  navigate: (path: string) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ mode, navigate }) => {
  const { user, loading } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isSignup = mode === "signup";

  useEffect(() => {
    if (!loading && user) navigate("/app");
  }, [loading, user, navigate]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (isSignup) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: `${window.location.origin}/app`,
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          navigate("/app");
        } else {
          setNotice(
            "Account created. Please check your email and confirm your account, then sign in.",
          );
        }
      } else {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
        if (signInError) throw signInError;
        navigate("/app");
      }
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/app` },
    });
    if (oauthError) {
      setError(
        "Google sign-in is not available yet. Please use email and password.",
      );
      setBusy(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-zinc-700 bg-panel px-3.5 py-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-accent";

  return (
    <div className="flex min-h-screen flex-col bg-app text-zinc-50 antialiased">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <a
          href="/"
          onClick={(event) => {
            event.preventDefault();
            navigate("/");
          }}
          className="flex items-center gap-2.5"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-950">
            <AudioLines className="h-4.5 w-4.5" strokeWidth={2.25} />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">
            Voice-Maker
          </span>
        </a>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <a
            href="/app"
            onClick={(event) => {
              event.preventDefault();
              navigate("/app");
            }}
            className="text-sm text-zinc-400 transition-colors hover:text-zinc-100"
          >
            Continue as guest
          </a>
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-surface p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight">
            {isSignup ? "Create your free account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            {isSignup
              ? "Unlimited voice generations, cloud history and public voices — free."
              : "Sign in to continue creating with unlimited generations."}
          </p>

          {!isSupabaseConfigured ? (
            <div className="mt-6 rounded-xl border border-amber-600/40 bg-amber-950/30 p-4 text-sm leading-relaxed text-amber-200">
              <p className="font-semibold">Accounts are being set up.</p>
              <p className="mt-1 text-amber-200/80">
                Sign-in is not connected yet. You can still create up to 3
                voices as a guest in the studio.
              </p>
              <a
                href="/app"
                onClick={(event) => {
                  event.preventDefault();
                  navigate("/app");
                }}
                className="mt-4 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
              >
                Open the studio
              </a>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-xl border border-zinc-700 py-3 text-sm font-semibold text-zinc-100 transition-colors hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-bold text-zinc-950"
                  aria-hidden="true"
                >
                  G
                </span>
                Continue with Google
              </button>
              <div className="my-5 flex items-center gap-3 text-xs text-zinc-500">
                <span className="h-px flex-1 bg-zinc-800" />
                or with email
                <span className="h-px flex-1 bg-zinc-800" />
              </div>
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {isSignup && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-zinc-300">
                      Your name
                    </span>
                    <input
                      type="text"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      required
                      autoComplete="name"
                      placeholder="e.g. Kausar Mia"
                      className={inputClass}
                    />
                  </label>
                )}
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-zinc-300">
                    Email
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    className={inputClass}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-zinc-300">
                    Password
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={6}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    placeholder="At least 6 characters"
                    className={inputClass}
                  />
                </label>
                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-600/40 bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-200"
                  >
                    {error}
                  </p>
                )}
                {notice && (
                  <p className="rounded-xl border border-emerald-600/40 bg-emerald-950/40 px-3.5 py-2.5 text-sm text-emerald-200">
                    {notice}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-semibold text-fixed-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isSignup ? "Create free account" : "Sign in"}
                </button>
              </form>
            </>
          )}

          <p className="mt-6 text-center text-sm text-zinc-400">
            {isSignup ? "Already have an account? " : "New to Voice-Maker? "}
            <a
              href={isSignup ? "/login" : "/signup"}
              onClick={(event) => {
                event.preventDefault();
                navigate(isSignup ? "/login" : "/signup");
              }}
              className="font-semibold text-zinc-100 underline decoration-zinc-600 underline-offset-4 hover:decoration-zinc-300"
            >
              {isSignup ? "Sign in" : "Create a free account"}
            </a>
          </p>
        </div>
      </main>
    </div>
  );
};
