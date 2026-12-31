import React, { useCallback, useEffect, useRef, useState } from "react";
import { Clock, Bot, Mic, AudioLines, Clapperboard, Home, LogIn, LogOut } from "lucide-react";
import { TTSStudio } from "./components/TTSStudio";
import { MyVoice } from "./components/MyVoice";
import { VideoStudio } from "./components/VideoStudio";
import { GenerationProvider, useGeneration } from "./lib/generation";
import {
  loadMyVoices,
  saveMyVoices,
  type MyVoiceProfile,
} from "./utils/myVoices";
import { AICopilot } from "./components/AICopilot";
import { PrivacyPolicy } from "./components/PrivacyPolicy";
import { AudioHistory, CloudAudioHistory } from "./components/AudioHistory";
import { Landing } from "./components/Landing";
import { VoicesPage } from "./components/VoicesPage";
import { AuthPage } from "./components/AuthPage";
import { ReviewModal } from "./components/ReviewModal";
import { AuthProvider, useAuth } from "./lib/auth";
import { ThemeToggle } from "./lib/theme";
import {
  GUEST_GENERATION_LIMIT,
  deleteGeneration,
  fetchMyGenerations,
  getGuestGenerationCount,
  getReviewState,
  incrementGuestGenerationCount,
  initialsOf,
  isSupabaseConfigured,
  saveGenerationToCloud,
  setGenerationPublic,
  setReviewPromptStage,
  shouldShowReviewPrompt,
  submitReview,
  type Generation,
} from "./lib/supabase";
import {
  clearAudioHistory,
  deleteAudioHistoryItem,
  getAudioHistory,
  saveAudioHistoryItem,
  type GeneratedAudioHistoryItem,
} from "./utils/audioHistory";

type AppTab = "home" | "my-voice" | "video" | "history" | "guide" | "privacy";

const ACTIVE_TAB_KEY = "voicemack-active-tab";
const APP_TABS: AppTab[] = ["home", "my-voice", "video", "history", "guide", "privacy"];

function getSavedTab(): AppTab {
  try {
    const savedTab = sessionStorage.getItem(ACTIVE_TAB_KEY);
    if (savedTab && APP_TABS.includes(savedTab as AppTab))
      return savedTab as AppTab;
  } catch {
    // Keep the app usable when browser storage is unavailable.
  }
  return "home";
}

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  mobileLabel: string;
  icon: typeof Mic;
}[] = [
  { id: "home", label: "TTS Studio", mobileLabel: "Home", icon: Mic },
  {
    id: "my-voice",
    label: "My Voice",
    mobileLabel: "My Voice",
    icon: AudioLines,
  },
  { id: "video", label: "Video Studio", mobileLabel: "Video", icon: Clapperboard },
  { id: "history", label: "History", mobileLabel: "History", icon: Clock },
  { id: "guide", label: "Ask AI", mobileLabel: "Ask AI", icon: Bot },
];

interface DashboardProps {
  navigate: (path: string) => void;
}

function Dashboard({ navigate }: DashboardProps) {
  const { user, displayName, profile, signOut } = useAuth();
  const [guestCount, setGuestCount] = useState(getGuestGenerationCount);
  const [cloudItems, setCloudItems] = useState<Generation[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudBusyId, setCloudBusyId] = useState<string | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewStage, setReviewStage] = useState(0);
  const seenGenerationIds = useRef(new Set<string>());
  const cloudSaveQueueRef = useRef(new Map<string, Promise<void>>());
  const syncedForUserRef = useRef<string | null>(null);
  const [localHistoryLoaded, setLocalHistoryLoaded] = useState(false);
  const [savingLocalId, setSavingLocalId] = useState<string | null>(null);
  const guestLimitReached = !user && guestCount >= GUEST_GENERATION_LIMIT;
  const [activeTab, setActiveTab] = useState<AppTab>(getSavedTab);
  const [audioHistory, setAudioHistory] = useState<GeneratedAudioHistoryItem[]>(
    [],
  );
  // Shared voice state: TTS Studio and the My Voice tab stay in sync.
  const [myVoices, setMyVoices] = useState<MyVoiceProfile[]>(() =>
    loadMyVoices(),
  );
  const [selectedVoice, setSelectedVoice] = useState(() => {
    try {
      return window.localStorage.getItem("voicemaker-selected-voice") || "Fenrir";
    } catch {
      return "Fenrir";
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem("voicemaker-selected-voice", selectedVoice);
    } catch {
      // Best-effort.
    }
  }, [selectedVoice]);
  const [deletingVoiceId, setDeletingVoiceId] = useState<string | null>(null);
  const { showToast, registerAudioGeneratedHandler } = useGeneration();

  useEffect(() => {
    try {
      sessionStorage.setItem(ACTIVE_TAB_KEY, activeTab);
    } catch {
      // Tab persistence is best-effort.
    }
  }, [activeTab]);

  useEffect(() => {
    let cancelled = false;
    getAudioHistory()
      .then((items) => {
        if (!cancelled) {
          setAudioHistory(items);
          setLocalHistoryLoaded(true);
        }
      })
      .catch((error: unknown) => {
        console.error("Could not load audio history:", error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshCloudHistory = useCallback(async () => {
    if (!user) {
      setCloudItems([]);
      return;
    }
    setCloudLoading(true);
    try {
      setCloudItems(await fetchMyGenerations(user.id));
    } catch (error) {
      console.error("Could not load cloud history:", error);
    } finally {
      setCloudLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshCloudHistory();
  }, [refreshCloudHistory]);

  const checkReviewPrompt = useCallback(async () => {
    if (!user) return;
    try {
      const state = await getReviewState(user.id);
      setReviewStage(state.stage);
      if (
        shouldShowReviewPrompt(state.generationCount, state.hasReview, state.stage)
      ) {
        setShowReviewModal(true);
      }
    } catch (error) {
      console.error("Could not check review prompt:", error);
    }
  }, [user]);

  // Voices created on this device before sign-in (or whose cloud save
  // failed) are uploaded to the account once, so History is never empty
  // while the voice exists locally.
  useEffect(() => {
    if (!user || !localHistoryLoaded) return;
    if (syncedForUserRef.current === user.id) return;
    syncedForUserRef.current = user.id;
    void (async () => {
      try {
        let cloud = await fetchMyGenerations(user.id);
        // One-time migration: voices created before the public-by-default
        // change were private; make the owner's existing voices public once
        // so they appear on the home page. The per-user flag ensures a voice
        // later made Private in History is never flipped back on sign-in.
        const migrationKey = `voicemaker-public-migration-${user.id}`;
        if (!window.localStorage.getItem(migrationKey)) {
          const privateRows = cloud.filter((row) => !row.is_public);
          for (const row of privateRows) {
            try {
              await setGenerationPublic(row.id, true);
            } catch (error) {
              console.error("Could not make voice public:", error);
            }
          }
          window.localStorage.setItem(migrationKey, "1");
          if (privateRows.length > 0) cloud = await fetchMyGenerations(user.id);
        }
        const cloudClientIds = new Set(cloud.map((row) => row.client_id));
        const missing = audioHistory
          .filter((item) => !cloudClientIds.has(item.id))
          .slice(0, 20);
        if (missing.length === 0) {
          setCloudItems(cloud);
          await checkReviewPrompt();
          return;
        }
        let saved = 0;
        for (const item of missing) {
          try {
            await saveGenerationToCloud({
              userId: user.id,
              clientId: item.id,
              title: item.text,
              script: item.text,
              voice: item.voice,
              expression: item.expression,
              base64: item.base64,
              mimeType: item.mimeType,
            });
            saved += 1;
          } catch (error) {
            console.error("Could not sync local voice to cloud:", error);
          }
        }
        await refreshCloudHistory();
        if (saved > 0) {
          showToast(
            "success",
            `${saved} voice${saved === 1 ? "" : "s"} from this device saved to your History and shown on the home page.`,
            10000,
          );
        }
        await checkReviewPrompt();
      } catch (error) {
        console.error("Could not sync local history:", error);
        syncedForUserRef.current = null;
      }
    })();
    // audioHistory is read once local history has loaded for this user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, localHistoryLoaded]);

  const handleAudioGenerated = useCallback(
    (item: GeneratedAudioHistoryItem) => {
      setAudioHistory((items) => [
        item,
        ...items.filter((entry) => entry.id !== item.id),
      ]);
      void saveAudioHistoryItem(item).catch((error: unknown) => {
        console.error("Could not save audio history:", error);
      });
      // VoiceStudio may report the same generation more than once (plain,
      // then music-mixed, or a new music crop/level). Count guest usage and
      // review prompts only once, but ALWAYS upload the latest version so
      // the home page plays the music-mixed audio, not the plain voice.
      const seenKey = `${user?.id ?? "guest"}:${item.id}`;
      const isFirstReport = !seenGenerationIds.current.has(seenKey);
      seenGenerationIds.current.add(seenKey);

      if (!user) {
        if (isFirstReport) setGuestCount(incrementGuestGenerationCount());
        return;
      }
      // Serialize saves for the same generation: plain then music-mixed
      // reports must not upload to the same storage path at the same time
      // (that caused "Unexpected end of multipart data").
      const runSave = async () => {
        try {
          await saveGenerationToCloud({
            userId: user.id,
            clientId: item.id,
            title: item.text,
            script: item.text,
            voice: item.voice,
            expression: item.expression,
            base64: item.base64,
            mimeType: item.mimeType,
          });
          await refreshCloudHistory();
          showToast(
            "success",
            isFirstReport
              ? "Saved to History and shown on the home page. Make it Private in History anytime."
              : "Updated version with background music saved — the home page now plays this version.",
            10000,
          );
          if (isFirstReport) await checkReviewPrompt();
        } catch (error) {
          console.error("Could not save voice to cloud:", error);
          const detail =
            error instanceof Error && error.message
              ? ` (${error.message})`
              : "";
          showToast(
            "error",
            `Your voice was created, but saving it to your cloud history failed${detail}. It is in History under "On this device" — use Save to cloud there to retry.`,
            12000,
          );
        }
      };
      const previous = cloudSaveQueueRef.current.get(seenKey) ?? Promise.resolve();
      const queued = previous.then(runSave, runSave);
      cloudSaveQueueRef.current.set(seenKey, queued);
    },
    [user, refreshCloudHistory, showToast, checkReviewPrompt],
  );

  // The app-level generation store reports completions through this
  // handler even if the user navigated away from the dashboard mid-job.
  useEffect(() => {
    registerAudioGeneratedHandler(handleAudioGenerated);
  }, [registerAudioGeneratedHandler, handleAudioGenerated]);

  // If a generation finished while the user was on another page, the
  // review prompt is checked when they return to the dashboard.
  const reviewCheckedRef = useRef(false);
  useEffect(() => {
    if (!user || reviewCheckedRef.current) return;
    reviewCheckedRef.current = true;
    void checkReviewPrompt();
  }, [user, checkReviewPrompt]);

  const handleSaveLocalToCloud = async (item: GeneratedAudioHistoryItem) => {
    if (!user) return;
    setSavingLocalId(item.id);
    try {
      await saveGenerationToCloud({
        userId: user.id,
        clientId: item.id,
        title: item.text,
        script: item.text,
        voice: item.voice,
        expression: item.expression,
        base64: item.base64,
        mimeType: item.mimeType,
      });
      await refreshCloudHistory();
      showToast("success", "Voice saved to your cloud History.");
      await checkReviewPrompt();
    } catch (error) {
      const detail =
        error instanceof Error && error.message ? ` (${error.message})` : "";
      showToast("error", `Could not save to cloud${detail}.`, 12000);
    } finally {
      setSavingLocalId(null);
    }
  };

  const handleGenerateBlocked = useCallback(() => {
    showToast(
      "error",
      `You have used your ${GUEST_GENERATION_LIMIT} free guest voices. Create a free account for unlimited generations.`,
      10000,
    );
    navigate("/signup");
  }, [navigate, showToast]);

  const handleTogglePublic = async (item: Generation) => {
    setCloudBusyId(item.id);
    try {
      await setGenerationPublic(item.id, !item.is_public);
      setCloudItems((items) =>
        items.map((entry) =>
          entry.id === item.id
            ? { ...entry, is_public: !entry.is_public }
            : entry,
        ),
      );
      showToast(
        "success",
        item.is_public
          ? "Voice is now private."
          : "Voice is now public and can appear in Most Popular User Voices.",
      );
    } catch {
      showToast("error", "Could not update this voice. Please try again.");
    } finally {
      setCloudBusyId(null);
    }
  };

  const handleDeleteCloud = async (item: Generation) => {
    if (!window.confirm("Delete this voice from your cloud history?")) return;
    setCloudBusyId(item.id);
    try {
      await deleteGeneration(item);
      setCloudItems((items) => items.filter((entry) => entry.id !== item.id));
      showToast("success", "Voice deleted.");
    } catch {
      showToast("error", "Could not delete this voice. Please try again.");
    } finally {
      setCloudBusyId(null);
    }
  };

  const handleReviewSubmit = async (rating: number, body: string) => {
    if (!user) return;
    await submitReview(user.id, rating, body);
    setShowReviewModal(false);
    showToast("success", "Thank you! Your review is now on the home page.");
  };

  const handleReviewDismiss = () => {
    setShowReviewModal(false);
    if (!user) return;
    // First dismissal (after 1st voice): ask once more at 20. Then never.
    const nextStage = reviewStage === 0 ? 1 : 2;
    setReviewStage(nextStage);
    void setReviewPromptStage(user.id, nextStage);
  };

  const handleClearHistory = () => {
    setAudioHistory([]);
    void clearAudioHistory().catch((error: unknown) => {
      console.error("Could not clear audio history:", error);
    });
  };

  const handleDeleteAudio = (id: string) => {
    setAudioHistory((items) => items.filter((item) => item.id !== id));
    void deleteAudioHistoryItem(id).catch((error: unknown) => {
      console.error("Could not delete audio history item:", error);
    });
  };

  const handleMyVoiceCreated = useCallback((voice: MyVoiceProfile) => {
    setMyVoices((voices) => {
      const next = [voice, ...voices.filter((item) => item.id !== voice.id)];
      saveMyVoices(next);
      return next;
    });
    setSelectedVoice(voice.id);
  }, []);

  const handleDeleteMyVoice = useCallback(
    async (voice: MyVoiceProfile) => {
      if (
        !window.confirm(
          `Delete "${voice.name}"? This permanently removes the cloned voice from your Google project.`,
        )
      ) {
        return;
      }
      setDeletingVoiceId(voice.id);
      try {
        const response = await fetch(
          `/api/voices/${encodeURIComponent(voice.id)}`,
          { method: "DELETE" },
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok && data.code !== "voice_not_found") {
          throw new Error(
            data.error || "Could not delete this voice. Please try again.",
          );
        }
        setMyVoices((voices) => {
          const next = voices.filter((item) => item.id !== voice.id);
          saveMyVoices(next);
          return next;
        });
        setSelectedVoice((current) =>
          current === voice.id ? "Fenrir" : current,
        );
        showToast("success", `"${voice.name}" was deleted.`);
      } catch (err: any) {
        showToast(
          "error",
          err?.message || "Could not delete this voice. Please try again.",
        );
      } finally {
        setDeletingVoiceId(null);
      }
    },
    [showToast],
  );

  return (
    <div className="min-h-screen bg-app text-zinc-50 antialiased selection:bg-accent selection:text-fixed-white">
      <div className="mx-auto flex min-h-screen w-full max-w-[1440px]">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-zinc-800/80 px-4 py-6 sm:flex">
          <div className="flex items-center gap-2.5 px-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-950">
              <AudioLines className="h-4.5 w-4.5" strokeWidth={2.25} />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight">
                Voice-Maker
              </span>
              <span className="block text-[11px] text-zinc-500">
                Text to Speech Studio
              </span>
            </span>
            <ThemeToggle className="ml-auto" />
          </div>

          <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  activeTab === id
                    ? "bg-zinc-800/80 font-medium text-white"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${activeTab === id ? "text-accent-text" : ""}`}
                />
                {label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => navigate("/")}
            className="mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-100"
          >
            <Home className="h-4 w-4" /> Home page
          </button>

          <div className="mt-auto border-t border-zinc-800/80 px-2 pt-4">
            {user ? (
              <div className="mb-3">
                <div className="flex items-center gap-2.5">
                  {profile?.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt=""
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-semibold text-zinc-200">
                      {initialsOf(displayName || "User")}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-zinc-100">
                      {displayName}
                    </span>
                    <span className="block truncate text-[11px] text-zinc-500">
                      {user.email}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="mt-2.5 flex items-center gap-2 text-xs text-zinc-400 transition-colors hover:text-zinc-100"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            ) : (
              <div className="mb-3 rounded-xl border border-zinc-800 bg-surface p-3">
                <p className="text-xs leading-relaxed text-zinc-400">
                  {guestLimitReached
                    ? "Guest limit reached. Sign in for unlimited voices."
                    : `${Math.max(0, GUEST_GENERATION_LIMIT - guestCount)} of ${GUEST_GENERATION_LIMIT} free guest voices left.`}
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/signup")}
                  className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
                >
                  <LogIn className="h-3.5 w-3.5" /> Sign in — unlimited free
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("privacy")}
              className="text-xs text-zinc-500 transition-colors hover:text-zinc-200"
            >
              Privacy Policy
            </button>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
              © 2026 Kausar Mia
            </p>
          </div>
        </aside>

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col px-4 sm:px-8 lg:px-10">
          {/* Mobile top bar */}
          <header className="flex items-center gap-2.5 py-4 sm:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-950">
              <AudioLines className="h-4.5 w-4.5" strokeWidth={2.25} />
            </span>
            <span className="text-[15px] font-semibold tracking-tight">
              Voice-Maker
            </span>
            <ThemeToggle className="ml-auto" />
            <button
              type="button"
              onClick={() => navigate(user ? "/" : "/signup")}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-100"
            >
              {user ? "Home" : "Sign in"}
            </button>
          </header>

          <main
            className={`w-full flex-1 ${activeTab === "guide" ? "flex h-[calc(100dvh-9.5rem)] min-h-0 flex-col sm:h-[calc(100dvh-3rem)] sm:pt-6" : "py-2 sm:py-8"}`}
          >
            {!user && activeTab !== "privacy" && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-surface px-4 py-3">
                <p className="text-sm text-zinc-300">
                  {guestLimitReached
                    ? "You have used your 3 free guest voices."
                    : `Guest mode: ${Math.max(0, GUEST_GENERATION_LIMIT - guestCount)} of ${GUEST_GENERATION_LIMIT} free voices left.`}{" "}
                  <span className="text-zinc-500">
                    A free account gives unlimited generations and cloud
                    history.
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/signup")}
                  className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
                >
                  Create free account
                </button>
              </div>
            )}
            <div hidden={activeTab !== "home"}>
              <TTSStudio
                initialText="At midnight, footsteps echoed from the old house in the village. But nobody had lived in that house for twenty years!"
                onNavigateToHistory={() => setActiveTab("history")}
                onNavigateToMyVoice={() => setActiveTab("my-voice")}
                onAudioGenerated={handleAudioGenerated}
                myVoices={myVoices}
                selectedVoice={selectedVoice}
                onSelectVoice={setSelectedVoice}
                onDeleteMyVoice={handleDeleteMyVoice}
                deletingVoiceId={deletingVoiceId}
                showToast={showToast}
                canGenerate={!guestLimitReached}
                onGenerateBlocked={handleGenerateBlocked}
              />
            </div>
            <div hidden={activeTab !== "my-voice"}>
              <MyVoice
                voices={myVoices}
                selectedVoiceId={selectedVoice}
                onCreated={handleMyVoiceCreated}
                onSelectVoice={setSelectedVoice}
                onAudioGenerated={handleAudioGenerated}
                onDeleteVoice={handleDeleteMyVoice}
                deletingVoiceId={deletingVoiceId}
                showToast={showToast}
                canGenerate={!guestLimitReached}
                onGenerateBlocked={handleGenerateBlocked}
              />
            </div>
            <div hidden={activeTab !== "video"}>
              <VideoStudio
                isSignedIn={Boolean(user)}
                onSignIn={() => navigate("/signup")}
                showToast={showToast}
              />
            </div>
            <div hidden={activeTab !== "history"}>
              {user && isSupabaseConfigured ? (
                <>
                  <CloudAudioHistory
                    items={cloudItems}
                    loading={cloudLoading}
                    onTogglePublic={handleTogglePublic}
                    onDelete={handleDeleteCloud}
                    busyId={cloudBusyId}
                  />
                  {audioHistory.filter(
                    (item) =>
                      !cloudItems.some((row) => row.client_id === item.id),
                  ).length > 0 && (
                    <AudioHistory
                      title="On this device"
                      subtitle="These voices are only on this device. Save them to your account so they stay in your History everywhere."
                      items={audioHistory.filter(
                        (item) =>
                          !cloudItems.some((row) => row.client_id === item.id),
                      )}
                      onClear={handleClearHistory}
                      onDelete={handleDeleteAudio}
                      onSaveToCloud={handleSaveLocalToCloud}
                      savingId={savingLocalId}
                    />
                  )}
                </>
              ) : (
                <AudioHistory
                  items={audioHistory}
                  onClear={handleClearHistory}
                  onDelete={handleDeleteAudio}
                />
              )}
            </div>
            <div className="h-full min-h-0" hidden={activeTab !== "guide"}>
              <AICopilot />
            </div>
            <div hidden={activeTab !== "privacy"}>
              <PrivacyPolicy onBack={() => setActiveTab("home")} />
            </div>
          </main>

          {activeTab !== "privacy" && activeTab !== "guide" && (
            <footer className="w-full pb-24 pt-4 text-center sm:hidden">
              <button
                type="button"
                onClick={() => setActiveTab("privacy")}
                className="text-xs text-zinc-500 underline decoration-zinc-700 underline-offset-4 transition-colors hover:text-zinc-200"
              >
                Privacy Policy
              </button>
              <p className="mt-2 text-[11px] text-zinc-600">
                © 2026 Kausar Mia. All rights reserved.
              </p>
            </footer>
          )}
        </div>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800 bg-app/95 backdrop-blur-md sm:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-around px-3 py-2">
          {NAV_ITEMS.map(({ id, mobileLabel, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={activeTab === id ? "page" : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg py-1.5 transition-colors ${
                activeTab === id
                  ? "font-medium text-white"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              <Icon
                className={`h-5 w-5 ${activeTab === id ? "text-accent-text" : ""}`}
              />
              <span className="whitespace-nowrap text-[11px]">
                {mobileLabel}
              </span>
            </button>
          ))}
        </div>
      </nav>
      {showReviewModal && (
        <ReviewModal
          onSubmit={handleReviewSubmit}
          onDismiss={handleReviewDismiss}
        />
      )}
    </div>
  );
}


function Router() {
  const [path, setPath] = useState(() => window.location.pathname);
  const navigate = useCallback((nextPath: string) => {
    window.history.pushState(null, "", nextPath);
    setPath(nextPath);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  if (path === "/voices") return <VoicesPage navigate={navigate} />;
  if (path === "/login") return <AuthPage mode="login" navigate={navigate} />;
  if (path === "/signup")
    return <AuthPage mode="signup" navigate={navigate} />;
  if (path === "/app" || path.startsWith("/app/"))
    return <Dashboard navigate={navigate} />;
  if (path === "/privacy") {
    return (
      <div className="min-h-screen bg-app px-4 py-10 text-zinc-50 sm:px-8">
        <PrivacyPolicy onBack={() => navigate("/")} />
      </div>
    );
  }
  return <Landing navigate={navigate} />;
}

export default function App() {
  return (
    <AuthProvider>
      <GenerationProvider>
        <Router />
      </GenerationProvider>
    </AuthProvider>
  );
}
