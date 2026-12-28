import React, { useCallback, useEffect, useState } from "react";
import { Clock, Bot, Mic, AudioLines } from "lucide-react";
import { TTSStudio } from "./components/TTSStudio";
import { MyVoice } from "./components/MyVoice";
import { ToastStack, useToasts } from "./components/Toast";
import {
  loadMyVoices,
  saveMyVoices,
  type MyVoiceProfile,
} from "./utils/myVoices";
import { AICopilot } from "./components/AICopilot";
import { PrivacyPolicy } from "./components/PrivacyPolicy";
import { AudioHistory } from "./components/AudioHistory";
import {
  clearAudioHistory,
  deleteAudioHistoryItem,
  getAudioHistory,
  saveAudioHistoryItem,
  type GeneratedAudioHistoryItem,
} from "./utils/audioHistory";

type AppTab = "home" | "my-voice" | "history" | "guide" | "privacy";

const ACTIVE_TAB_KEY = "voicemack-active-tab";
const APP_TABS: AppTab[] = ["home", "my-voice", "history", "guide", "privacy"];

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
  { id: "history", label: "History", mobileLabel: "History", icon: Clock },
  { id: "guide", label: "Ask AI", mobileLabel: "Ask AI", icon: Bot },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(getSavedTab);
  const [audioHistory, setAudioHistory] = useState<GeneratedAudioHistoryItem[]>(
    [],
  );
  // Shared voice state: TTS Studio and the My Voice tab stay in sync.
  const [myVoices, setMyVoices] = useState<MyVoiceProfile[]>(() =>
    loadMyVoices(),
  );
  const [selectedVoice, setSelectedVoice] = useState("Fenrir");
  const [deletingVoiceId, setDeletingVoiceId] = useState<string | null>(null);
  const { toasts, showToast, dismissToast } = useToasts();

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
        if (!cancelled) setAudioHistory(items);
      })
      .catch((error: unknown) => {
        console.error("Could not load audio history:", error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAudioGenerated = useCallback(
    (item: GeneratedAudioHistoryItem) => {
      setAudioHistory((items) => [
        item,
        ...items.filter((entry) => entry.id !== item.id),
      ]);
      void saveAudioHistoryItem(item).catch((error: unknown) => {
        console.error("Could not save audio history:", error);
      });
    },
    [],
  );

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
    <div className="min-h-screen bg-[#09090B] text-zinc-50 antialiased selection:bg-[#7C72E8] selection:text-white">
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
          </div>

          <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C72E8] ${
                  activeTab === id
                    ? "bg-zinc-800/80 font-medium text-white"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${activeTab === id ? "text-[#A79DF5]" : ""}`}
                />
                {label}
              </button>
            ))}
          </nav>

          <div className="mt-auto border-t border-zinc-800/80 px-2 pt-4">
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
          </header>

          <main
            className={`w-full flex-1 ${activeTab === "guide" ? "flex h-[calc(100dvh-9.5rem)] min-h-0 flex-col sm:h-[calc(100dvh-3rem)] sm:pt-6" : "py-2 sm:py-8"}`}
          >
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
              />
            </div>
            <div hidden={activeTab !== "history"}>
              <AudioHistory
                items={audioHistory}
                onClear={handleClearHistory}
                onDelete={handleDeleteAudio}
              />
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
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800 bg-[#09090B]/95 backdrop-blur-md sm:hidden"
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
                className={`h-5 w-5 ${activeTab === id ? "text-[#A79DF5]" : ""}`}
              />
              <span className="whitespace-nowrap text-[11px]">
                {mobileLabel}
              </span>
            </button>
          ))}
        </div>
      </nav>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
