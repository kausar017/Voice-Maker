import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase, type Profile } from "./supabase";

interface AuthState {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  displayName: string;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  configured: isSupabaseConfigured,
  loading: true,
  session: null,
  user: null,
  profile: null,
  displayName: "",
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

async function ensureProfile(user: User): Promise<Profile | null> {
  if (!supabase) return null;
  const fallbackName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Voice-Maker user";
  const { data: existing } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (existing) return existing as Profile;
  const { data } = await supabase
    .from("profiles")
    .insert({
      id: user.id,
      display_name: fallbackName,
      avatar_url:
        (user.user_metadata?.avatar_url as string | undefined) ?? null,
    })
    .select("*")
    .single();
  return (data as Profile | null) ?? null;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) {
        setSession(data.session);
        setLoading(false);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession);
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  const user = session?.user ?? null;

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setProfile(null);
      return;
    }
    ensureProfile(user)
      .then((next) => {
        if (!cancelled) setProfile(next);
      })
      .catch((error: unknown) =>
        console.error("Could not load profile:", error),
      );
    return () => {
      cancelled = true;
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo<AuthState>(
    () => ({
      configured: isSupabaseConfigured,
      loading,
      session,
      user,
      profile,
      displayName:
        profile?.display_name ||
        (user?.user_metadata?.full_name as string | undefined) ||
        user?.email?.split("@")[0] ||
        "",
      signOut: async () => {
        await supabase?.auth.signOut();
        setSession(null);
        setProfile(null);
      },
    }),
    [loading, session, user, profile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
