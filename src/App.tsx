import React, { useCallback, useEffect, useState } from 'react';
import { Home, Clock, Bot, Mic } from 'lucide-react';
import { TTSStudio } from './components/TTSStudio';
import { AICopilot } from './components/AICopilot';
import { PrivacyPolicy } from './components/PrivacyPolicy';
import { AudioHistory } from './components/AudioHistory';
import {
  clearAudioHistory,
  deleteAudioHistoryItem,
  getAudioHistory,
  saveAudioHistoryItem,
  type GeneratedAudioHistoryItem,
} from './utils/audioHistory';

type AppTab = 'home' | 'history' | 'guide' | 'privacy';

const ACTIVE_TAB_KEY = 'voicemack-active-tab';
const APP_TABS: AppTab[] = ['home', 'history', 'guide', 'privacy'];

function getSavedTab(): AppTab {
  try {
    const savedTab = sessionStorage.getItem(ACTIVE_TAB_KEY);
    if (savedTab && APP_TABS.includes(savedTab as AppTab)) return savedTab as AppTab;
  } catch {
    // Keep the app usable when browser storage is unavailable.
  }
  return 'home';
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'guide', label: 'Ask AI', icon: Bot },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(getSavedTab);
  const [audioHistory, setAudioHistory] = useState<GeneratedAudioHistoryItem[]>([]);

  useEffect(() => {
    try {
      sessionStorage.setItem(ACTIVE_TAB_KEY, activeTab);
    } catch {
      // Tab persistence is best-effort.
    }
  }, [activeTab]);

  useEffect(() => {
    let cancelled = false;
    getAudioHistory().then((items) => {
      if (!cancelled) setAudioHistory(items);
    }).catch((error: unknown) => {
      console.error('Could not load audio history:', error);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAudioGenerated = useCallback((item: GeneratedAudioHistoryItem) => {
    setAudioHistory((items) => [item, ...items.filter((entry) => entry.id !== item.id)]);
    void saveAudioHistoryItem(item).catch((error: unknown) => {
      console.error('Could not save audio history:', error);
    });
  }, []);

  const handleClearHistory = () => {
    setAudioHistory([]);
    void clearAudioHistory().catch((error: unknown) => {
      console.error('Could not clear audio history:', error);
    });
  };

  const handleDeleteAudio = (id: string) => {
    setAudioHistory((items) => items.filter((item) => item.id !== id));
    void deleteAudioHistoryItem(id).catch((error: unknown) => {
      console.error('Could not delete audio history item:', error);
    });
  };

  return (
    <div className="min-h-screen bg-[#07040F] text-[#F1F0F5] flex flex-col items-center justify-start antialiased selection:bg-purple-600 selection:text-white relative overflow-x-hidden pt-3 sm:pt-4">
      {/* Ambient background glows */}
      <div className="fixed top-0 right-1/4 w-96 h-96 bg-purple-900/20 rounded-full blur-[120px] pointer-events-none -z-10" />
      <div className="fixed bottom-1/4 left-1/4 w-96 h-96 bg-indigo-950/30 rounded-full blur-[140px] pointer-events-none -z-10" />

      <div className="w-full max-w-6xl min-h-screen flex flex-col relative px-4 sm:px-5">
        {/* Desktop navigation (mobile uses the bottom bar below) */}
        <nav aria-label="Main" className="hidden sm:flex items-center justify-center gap-1 my-2 p-1 bg-[#130C28] rounded-2xl border border-purple-900/40 text-xs">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-medium transition-all ${
                activeTab === id
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-sm'
                  : 'text-purple-300/70 hover:text-white'
              }`}
            >
              {id === 'home' ? <Mic className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
              {id === 'home' ? 'TTS Studio' : label}
            </button>
          ))}
        </nav>

        {/* Main Tab Content */}
        <main className={`w-full pt-1 ${activeTab === 'guide' ? 'flex h-[calc(100dvh-8.5rem)] min-h-0 flex-col sm:h-[calc(100dvh-7.5rem)]' : 'flex-1'}`}>
          <div hidden={activeTab !== 'home'}>
            <TTSStudio
              initialText="রাত বারোটা। গ্রামের পুরোনো বাড়িটা থেকে হঠাৎ কারো হাঁটার শব্দ ভেসে এলো। কিন্তু বাড়িটাতে তো গত বিশ বছর ধরে কেউ থাকে না!"
              onNavigateToHistory={() => setActiveTab('history')}
              onAudioGenerated={handleAudioGenerated}
            />
          </div>
          <div hidden={activeTab !== 'history'}>
            <AudioHistory items={audioHistory} onClear={handleClearHistory} onDelete={handleDeleteAudio} />
          </div>
          <div className="h-full min-h-0" hidden={activeTab !== 'guide'}>
            <AICopilot />
          </div>
          <div hidden={activeTab !== 'privacy'}>
            <PrivacyPolicy onBack={() => setActiveTab('home')} />
          </div>
        </main>

        {activeTab !== 'privacy' && activeTab !== 'guide' && (
          <footer className="w-full pb-24 pt-5 text-center sm:pb-8">
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className="text-xs text-purple-300/60 underline decoration-purple-500/40 underline-offset-4 transition-colors hover:text-emerald-200"
            >
              Privacy Policy
            </button>
            <p className="mt-2 text-[10px] text-purple-300/45">
              © 2026 Kausar Mia. All rights reserved.
            </p>
          </footer>
        )}

        {/* Mobile bottom navigation */}
        <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 z-40 bg-[#0B0716]/95 backdrop-blur-xl border-t border-purple-900/30 py-2.5 px-3 sm:hidden">
          <div className="max-w-md mx-auto flex items-center justify-around">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={activeTab === id ? 'page' : undefined}
                className={`min-w-0 flex flex-1 flex-col items-center gap-1 py-1 transition-colors ${
                  activeTab === id
                    ? 'text-[#A855F7] font-bold'
                    : 'text-purple-300/50 hover:text-purple-200'
                }`}
              >
                <Icon className={`w-5 h-5 ${id === 'home' ? 'fill-current' : ''}`} />
                <span className="text-[11px]">{label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
