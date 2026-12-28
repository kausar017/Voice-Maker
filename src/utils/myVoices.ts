export interface MyVoiceProfile {
  id: string;
  name: string;
  createdAt: number;
}

const STORAGE_KEY = 'voice-maker-my-voices';
const CUSTOM_VOICE_ID_PATTERN = /^voice_[A-Za-z0-9_-]+$/;

export function loadMyVoices(): MyVoiceProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MyVoiceProfile =>
        item &&
        typeof item.id === 'string' &&
        CUSTOM_VOICE_ID_PATTERN.test(item.id) &&
        typeof item.name === 'string' &&
        typeof item.createdAt === 'number',
    );
  } catch {
    return [];
  }
}

export function saveMyVoices(voices: MyVoiceProfile[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(voices));
  } catch {
    // Storage is best-effort; the voice still exists in the Google project.
  }
}
