import avatarFemaleKore from '../assets/images/avatar_female_kore_1790654233509.jpg';
import avatarMalePuck from '../assets/images/avatar_male_puck_1790654245147.jpg';
import avatarFemaleZephyr from '../assets/images/avatar_female_zephyr_1790654257178.jpg';
import avatarMaleFenrir from '../assets/images/avatar_male_fenrir_1790654270382.jpg';
import avatarMaleCharon from '../assets/images/avatar_male_charon_1790654285051.jpg';

export const VOICE_PROFILES = [
  {
    id: 'Kore',
    name: 'Kore',
    initial: 'K',
    subLabel: 'Female Voice',
    gender: 'Female',
    description: 'Warm, calm and soothing voice — ideal for natural guides and narrations',
    tag: 'Popular',
    avatar: avatarFemaleKore,
  },
  {
    id: 'Puck',
    name: 'Puck',
    initial: 'P',
    subLabel: 'Male Voice',
    gender: 'Male',
    description: 'Vibrant, energetic and cheerful — great for funny stories and dynamic audio',
    tag: 'Energetic',
    avatar: avatarMalePuck,
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    initial: 'Z',
    subLabel: 'Neutral / Clear',
    gender: 'Neutral',
    description: 'Crisp, modern and articulate — optimal for announcements and tutorials',
    tag: 'Straightforward',
    avatar: avatarFemaleZephyr,
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    initial: 'F',
    subLabel: 'Male Voice',
    gender: 'Male',
    description: 'Deep, resonant and authoritative — perfect for mystery and dramatic stories',
    tag: 'Serious',
    avatar: avatarMaleFenrir,
  },
  {
    id: 'Charon',
    name: 'Charon',
    initial: 'C',
    subLabel: 'Male Voice',
    gender: 'Male',
    description: 'Reflective, steady and cinematic — captivating for historical and mystery stories',
    tag: 'Narrative',
    avatar: avatarMaleCharon,
  },
];

export interface VoiceExpression {
  id: string;
  group: string;
  label: string;
  description: string;
  value: string;
}

export const EXPRESSION_GROUPS = [
  { id: 'general', label: 'General' },
  { id: 'joy', label: 'Joy & Laughter' },
  { id: 'sadness', label: 'Sadness & Crying' },
  { id: 'fear', label: 'Fear & Mystery' },
  { id: 'anger', label: 'Anger & Power' },
  { id: 'calm', label: 'Calm & Love' },
] as const;

export const VOICE_EXPRESSIONS: VoiceExpression[] = [
  // General
  { id: 'natural', group: 'general', label: 'Natural / Neutral', description: 'Plain, clear speaking with no extra emotion.', value: 'Natural, neutral delivery at a comfortable pace with even pitch and clear articulation, like a real person speaking plainly.' },
  { id: 'warm', group: 'general', label: 'Warm & Friendly', description: 'A warm, welcoming tone, like speaking with a smile.', value: 'Warm, friendly and welcoming tone with a gentle smile in the voice, relaxed pace and clear articulation.' },
  { id: 'local', group: 'general', label: 'Conversational', description: 'Everyday chat and storytelling rhythm.', value: 'Authentic everyday conversational delivery with natural inflections, small pauses and a relaxed, approachable rhythm.' },
  { id: 'slow', group: 'general', label: 'Slow & Clear', description: 'Slow and clear, every word easy to follow.', value: 'Very clear, measured and well-paced pronunciation with deliberate pauses between phrases, easy to follow word by word.' },
  { id: 'confident', group: 'general', label: 'Confident', description: 'Firm, confident and clear.', value: 'Confident, assured delivery with steady volume, firm sentence endings and a controlled, professional pace.' },
  { id: 'serious', group: 'general', label: 'Serious', description: 'Grave, weighty and focused.', value: 'Serious, grave and focused tone with a lower pitch, slower pace and weighty pauses; no lightness or humour.' },

  // Joy & Laughter
  { id: 'happy', group: 'joy', label: 'Happy / Joyful', description: 'Bright, joyful and full of life.', value: 'Joyful, bright and smiling delivery with lively pitch movement and an upbeat, energetic pace.' },
  { id: 'bangla-funny', group: 'joy', label: 'Funny Comedy', description: 'Playful comedy timing with pauses before punchlines — great for funny stories in any language.', value: 'Speak in Bengali with a lively, funny storytelling delivery: playful timing, expressive reactions, natural pauses before punchlines, and clear Bengali pronunciation. Keep it energetic but easy to understand.' },
  { id: 'laughing', group: 'joy', label: 'Laughing', description: 'Real laughter mixed between the words.', value: 'Speak while genuinely laughing: warm bursts of laughter between phrases, smiling breathy voice, playful rises in pitch, then recover enough to finish each sentence clearly.' },
  { id: 'excited', group: 'joy', label: 'Excited', description: 'Fast, thrilled, full of excitement.', value: 'Highly excited, thrilled delivery: faster pace, rising pitch, emphatic stress on key words, like sharing amazing news.' },
  { id: 'surprised', group: 'joy', label: 'Surprised / Amazed', description: 'Amazed, with gasps and stunned pauses.', value: 'Surprised and amazed delivery with audible gasps, sudden pitch jumps, short stunned pauses and wonder in the voice.' },
  { id: 'sarcastic', group: 'joy', label: 'Sarcastic / Teasing', description: 'Light teasing with a playful smirk.', value: 'Playfully sarcastic, teasing tone: exaggerated emphasis, knowing pauses, a smirk in the voice, never truly mean.' },

  // Sadness & Crying
  { id: 'sad', group: 'sadness', label: 'Sad', description: 'Slow, heavy, low-spirited tone.', value: 'Sad, downcast delivery: slower pace, lower softer pitch, sighing breaths and heavy pauses between phrases.' },
  { id: 'sorrow-pain', group: 'sadness', label: 'Sorrow & Pain', description: 'Deep sorrow and pain, voice strained and trembling.', value: 'Deep sorrow and pain in the voice: strained, trembling delivery, broken rhythm, audible breaths and long pained pauses, as if holding back tears.' },
  { id: 'crying', group: 'sadness', label: 'Crying', description: 'Sobbing and sniffing while speaking.', value: 'Speak while crying: sobbing breaths, sniffles, a shaking tearful voice that breaks on emotional words, then gathers itself to continue each sentence.' },
  { id: 'tearful', group: 'sadness', label: 'Emotional / Tearful', description: 'Voice trembling on the edge of tears.', value: 'Emotional, tearful delivery: voice trembling at the edge of tears, soft volume, slow pace and heartfelt pauses.' },
  { id: 'heartbroken', group: 'sadness', label: 'Heartbroken', description: 'Empty, drained, like everything is lost.', value: 'Heartbroken, hollow delivery: quiet, drained voice, long empty pauses, fading sentence endings, like someone who has lost everything.' },
  { id: 'tired-weak', group: 'sadness', label: 'Tired / Weak', description: 'Weak, slow, exhausted voice.', value: 'Tired, weak and drained delivery: low energy, slow effortful pace, soft breathy voice with weary sighs.' },

  // Fear & Mystery
  { id: 'mystery-horror', group: 'fear', label: 'Mystery / Suspense', description: 'Slow, tense suspense for mystery stories.', value: 'Speak in Bengali with a slow, suspenseful mystery-story delivery: low and serious tone, meaningful pauses, gradually building tension, and clear Bengali pronunciation. Do not rush the scary or surprising moments.' },
  { id: 'horror-scared', group: 'fear', label: 'Horror / Scared', description: 'Trembling with fear and panic.', value: 'Terrified delivery: trembling, breathless voice, sudden hushed rushes and frozen pauses, as if something frightening is nearby.' },
  { id: 'whisper', group: 'fear', label: 'Whisper', description: 'A close, secretive whisper.', value: 'Close, intimate whispering delivery: very soft breathy voice, slow careful pacing, secretive and tense, still clearly intelligible.' },
  { id: 'nervous', group: 'fear', label: 'Nervous / Anxious', description: 'Anxious, hesitant and shaky.', value: 'Nervous, anxious delivery: slightly fast uneven pace, hesitant pauses, rising uncertain pitch and shaky breaths.' },
  { id: 'villain', group: 'fear', label: 'Villain / Dark', description: 'Cold, slow, menacing villain voice.', value: 'Cold, dark villain delivery: slow deliberate pacing, low menacing pitch, controlled pauses and quiet threatening emphasis.' },

  // Anger & Power
  { id: 'angry', group: 'anger', label: 'Angry', description: 'Heated and forceful, full of anger.', value: 'Angry, heated delivery: raised volume, sharp clipped words, forceful stress and fast bursts, without shouting into distortion.' },
  { id: 'heroic', group: 'anger', label: 'Heroic / Motivational', description: 'Powerful, inspiring, motivational.', value: 'Heroic, motivational delivery: strong resonant voice, rising energy, powerful pauses before key lines, inspiring and bold.' },
  { id: 'news', group: 'anger', label: 'News Announcer', description: 'Clear, formal TV newsreader style.', value: 'Professional news-announcer delivery: crisp articulation, steady authoritative pace, neutral tone and clean sentence endings.' },
  { id: 'documentary', group: 'anger', label: 'Documentary', description: 'Deep, cinematic documentary narration.', value: 'Deep cinematic documentary narration: measured pace, rich low tone, dramatic pauses and a sense of grandeur.' },

  // Calm & Love
  { id: 'romantic', group: 'calm', label: 'Romantic / Love', description: 'Soft, sweet and loving.', value: 'Romantic, tender delivery: soft warm voice, gentle slow pacing, affectionate pauses and a loving smile in the tone.' },
  { id: 'calm-meditation', group: 'calm', label: 'Calm / Meditation', description: 'Slow, peaceful and soothing.', value: 'Calm, soothing meditation delivery: very slow pace, soft even volume, long peaceful pauses and gentle breaths.' },
  { id: 'storyteller', group: 'calm', label: 'Storyteller', description: 'Cinematic storytelling voice.', value: 'Rich, cinematic, expressive storytelling tone with dramatic pacing, characterful emphasis and pauses that let scenes breathe.' },
  { id: 'children-story', group: 'calm', label: "Children's Story", description: 'Sweet, playful storytelling for children.', value: 'Gentle, playful children-story delivery: warm animated voice, exaggerated friendly emphasis, simple clear pacing and a kind smile in the tone.' },
];

/** Backwards-compatible alias: older code/history referred to style presets. */
export const STYLE_PRESETS = VOICE_EXPRESSIONS;

export type ExpressionIntensity = 'mild' | 'normal' | 'strong';

export const INTENSITY_OPTIONS: { id: ExpressionIntensity; label: string; directive: string }[] = [
  { id: 'mild', label: 'Mild', directive: 'Intensity: mild — keep the emotion subtle and restrained, mostly natural.' },
  { id: 'normal', label: 'Normal', directive: 'Intensity: normal — clear, balanced and believable emotion.' },
  { id: 'strong', label: 'Strong', directive: 'Intensity: strong — full dramatic emotion with bigger pitch, pace and volume changes.' },
];

/**
 * Compose the final style instruction sent to the TTS model.
 * Kept well under the 600-character server cap (checked in tests/report).
 */
export function composeExpressionStyle(expression: VoiceExpression, intensity: ExpressionIntensity): string {
  const option = INTENSITY_OPTIONS.find((item) => item.id === intensity) || INTENSITY_OPTIONS[1];
  return `${expression.value} ${option.directive} Speak naturally in the script's language with clear pronunciation (natural Bengali for Bengali text); keep every word intelligible and do not overact.`;
}

export const QUICK_PROMPTS = [
  'At midnight, footsteps echoed from the old house in the village. But nobody had lived in that house for twenty years!',
  'Our neighbour had such a funny idea that the whole market burst out laughing. And what happened next was even funnier!',
  'Welcome to Voice-Maker! Experience the next generation of realistic speech synthesis.',
  'Deep in the heart of the ancient forest, a quiet mystery began to unfold.',
];
