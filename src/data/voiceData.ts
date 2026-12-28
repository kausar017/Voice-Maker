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

export const STYLE_PRESETS = [
  {
    id: 'bangla-funny',
    titleBn: 'বাংলা Funny',
    subtitleEn: '(Comedy story)',
    value:
      'Speak in Bengali with a lively, funny storytelling delivery: playful timing, expressive reactions, natural pauses before punchlines, and clear Bengali pronunciation. Keep it energetic but easy to understand.',
  },
  {
    id: 'mystery-horror',
    titleBn: 'রহস্য / Horror',
    subtitleEn: '(Mystery story)',
    value:
      'Speak in Bengali with a slow, suspenseful mystery-story delivery: low and serious tone, meaningful pauses, gradually building tension, and clear Bengali pronunciation. Do not rush the scary or surprising moments.',
  },
  {
    id: 'warm',
    titleBn: 'Warm & Friendly',
    subtitleEn: '(Natural Guide)',
    value: 'Warm, natural, cheerful and friendly tone with clear articulation and welcoming cadence',
  },
  {
    id: 'storyteller',
    titleBn: 'Storyteller',
    subtitleEn: '(Narrative)',
    value: 'Rich, cinematic, expressive and captivating storytelling tone with dramatic pacing',
  },
  {
    id: 'local',
    titleBn: 'Conversational',
    subtitleEn: '(Daily Casual)',
    value: 'Authentic, approachable everyday conversational voice with natural inflections',
  },
  {
    id: 'slow',
    titleBn: 'Slow & Clear',
    subtitleEn: '(Articulate)',
    value: 'Very clear, measured, well-paced pronunciation for easy listening and comprehension',
  },
];

export const QUICK_PROMPTS = [
  'রাত বারোটা। গ্রামের পুরোনো বাড়িটা থেকে হঠাৎ কারো হাঁটার শব্দ ভেসে এলো। কিন্তু বাড়িটাতে তো গত বিশ বছর ধরে কেউ থাকে না!',
  'আমাদের পাড়ার রফিক ভাই এমন একটা বুদ্ধি বের করলেন যে পুরো বাজার হেসে গড়াগড়ি খেতে লাগল। তারপর যা হলো, সেটা আরও মজার!',
  'Welcome to Voice-Maker! Experience the next generation of realistic speech synthesis.',
  'Deep in the heart of the ancient forest, a quiet mystery began to unfold.',
];
