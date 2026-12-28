import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Bot, Mic, AudioLines } from 'lucide-react';
import { TTSStudio } from './components/TTSStudio';
import { MyVoice } from './components/MyVoice';
import { ToastStack, useToasts } from './components/Toast';
import { loadMyVoices, saveMyVoices, type MyVoiceProfile } from './utils/myVoices';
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

type AppTab = 'home' | 'my-voice' | 'history' | 'guide' | 'privacy';

const ACTIVE_TAB_KEY = 'voicemack-active-tab';
const APP_TABS: AppTab[] = ['home', 'my-voice', 'history', 'guide', 'privacy'];

function getSavedTab(): AppTab {
  try {
    const savedTab = sessionStorage.getItem(ACTIVE_TAB_KEY);
    if (savedTab && APP_TABS.includes(savedTab as AppTab)) return savedTab as AppTab;
  } catch {
    // Keep the app usable when browser storage is unavailable.
  }
  return 'home';
}

const NAV_ITEMS: { id: AppTab; label: string; mobileLabel: string; icon: typeof Mic }[] = [
  { id: 'home', label: 'TTS Studio', mobileLabel: 'Home', icon: Mic },
  { id: 'my-voice', label: 'My Voice', mobileLabel: 'My Voice', icon: AudioLines },
  { id: 'history', label: 'History', mobileLabel: 'History', icon: Clock },
  { id: 'guide', label: 'Ask AI', mobileLabel: 'Ask AI', icon: Bot },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(getSavedTab);
  const [audioHistory, setAudioHistory] = useState<GeneratedAudioHistoryItem[]>([]);
  // Shared voice state: TTS Studio and the My Voice tab stay in sync.
  const [myVoices, setMyVoices] = useState<MyVoiceProfile[]>(() => loadMyVoices());
  const [selectedVoice, setSelectedVoice] = useState('Fenrir');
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

  const handleMyVoiceCreated = useCallback((voice: MyVoiceProfile) => {
    setMyVoices((voices) => {
      const next = [voice, ...voices.filter((item) => item.id !== voice.id)];
      saveMyVoices(next);
      return next;
    });
    setSelectedVoice(voice.id);
  }, []);

  const handleUseMyVoice = useCallback((voice: MyVoiceProfile) => {
    setSelectedVoice(voice.id);
    setActiveTab('home');
  }, []);

  const handleDeleteMyVoice = useCallback(async (voice: MyVoiceProfile) => {
    if (!window.confirm(`Delete "${voice.name}"? This permanently removes the cloned voice from your Google project.`)) {
      return;
    }
    setDeletingVoiceId(voice.id);
    try {
      const response = await fetch(`/api/voices/${encodeURIComponent(voice.id)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok && data.code !== 'voice_not_found') {
        throw new Error(data.error || 'Could not delete this voice. Please try again.');
      }
      setMyVoices((voices) => {
        const next = voices.filter((item) => item.id !== voice.id);
        saveMyVoices(next);
        return next;
      });
      setSelectedVoice((current) => (current === voice.id ? 'Fenrir' : current));
      showToast('success', `"${voice.name}" was deleted.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Could not delete this voice. Please try again.');
    } finally {
      setDeletingVoiceId(null);
    }
  }, [showToast]);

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
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </nav>

        {/* Main Tab Content */}
        <main className={`w-full pt-1 ${activeTab === 'guide' ? 'flex h-[calc(100dvh-8.5rem)] min-h-0 flex-col sm:h-[calc(100dvh-7.5rem)]' : 'flex-1'}`}>
          <div hidden={activeTab !== 'home'}>
            <TTSStudio
              initialText="At midnight, footsteps echoed from the old house in the village. But nobody had lived in that house for twenty years!"
              onNavigateToHistory={() => setActiveTab('history')}
              onNavigateToMyVoice={() => setActiveTab('my-voice')}
              onAudioGenerated={handleAudioGenerated}
              myVoices={myVoices}
              selectedVoice={selectedVoice}
              onSelectVoice={setSelectedVoice}
              onDeleteMyVoice={handleDeleteMyVoice}
              deletingVoiceId={deletingVoiceId}
              showToast={showToast}
            />
          </div>
          <div hidden={activeTab !== 'my-voice'}>
            <MyVoice
              voices={myVoices}
              selectedVoiceId={selectedVoice}
              onCreated={handleMyVoiceCreated}
              onUseVoice={handleUseMyVoice}
              onDeleteVoice={handleDeleteMyVoice}
              deletingVoiceId={deletingVoiceId}
              showToast={showToast}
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
            {NAV_ITEMS.map(({ id, mobileLabel, icon: Icon }) => (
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
                <Icon className="w-5 h-5" />
                <span className="whitespace-nowrap text-[11px]">{mobileLabel}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
