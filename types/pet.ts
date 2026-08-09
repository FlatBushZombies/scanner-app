export type PetType = 'cat' | 'dog' | 'other';

export type SofaStyle =
  | 'velvet-rose'
  | 'cozy-cream'
  | 'midnight-navy'
  | 'emerald-lounge'
  | 'warm-amber'
  | 'moonlit-frost';

export interface Pet {
  id: string;
  name: string;
  type: PetType;
  /** The active companion asset — real AI-generated art when isAiGenerated is true. */
  imageUri: string;
  /** The raw camera/gallery photo this pet was generated from, kept for reference. */
  originalImageUri?: string;
  /** True when imageUri is real AI-generated illustrated artwork rather than a raw photo. */
  isAiGenerated?: boolean;
  sofaStyle: SofaStyle;
  createdAt: string;
}

export interface PomodoroPreset {
  id: string;
  label: string;
  minutes: number;
  isRecommended?: boolean;
  description: string;
  icon: string;
}

export interface PetStats {
  totalFocusMinutes: number;
  completedSessions: number;
  currentStreak: number;
  longestStreak: number;
  lastSessionDateKey: string | null;
  earlyBirdEarned: boolean;
  nightOwlEarned: boolean;
}

export const DEFAULT_PET_STATS: PetStats = {
  totalFocusMinutes: 0,
  completedSessions: 0,
  currentStreak: 0,
  longestStreak: 0,
  lastSessionDateKey: null,
  earlyBirdEarned: false,
  nightOwlEarned: false,
};

export type UnlockRequirement =
  | { type: 'always'; value?: undefined }
  | { type: 'sessions'; value: number }
  | { type: 'minutes'; value: number };

export function isUnlocked(requirement: UnlockRequirement, stats: PetStats): boolean {
  switch (requirement.type) {
    case 'always':
      return true;
    case 'sessions':
      return stats.completedSessions >= requirement.value;
    case 'minutes':
      return stats.totalFocusMinutes >= requirement.value;
    default:
      return false;
  }
}

export function unlockRequirementLabel(requirement: UnlockRequirement): string {
  switch (requirement.type) {
    case 'always':
      return 'Unlocked';
    case 'sessions':
      return `Complete ${requirement.value} sessions`;
    case 'minutes':
      return `Reach ${requirement.value} focus minutes`;
    default:
      return '';
  }
}

export function unlockProgress(requirement: UnlockRequirement, stats: PetStats): number {
  if (requirement.type === 'always') return 1;
  const current = requirement.type === 'sessions' ? stats.completedSessions : stats.totalFocusMinutes;
  return Math.min(1, Math.max(0, current / requirement.value));
}

export interface SofaStyleConfig {
  id: SofaStyle;
  label: string;
  primaryColor: string;
  accentColor: string;
  bgGradient: [string, string];
  rarity: 'starter' | 'unlockable' | 'limited';
  unlockRequirement: UnlockRequirement;
}

export const SOFA_STYLES: SofaStyleConfig[] = [
  {
    id: 'velvet-rose',
    label: 'Velvet Rose',
    primaryColor: '#E07A5F',
    accentColor: '#F4F1DE',
    bgGradient: ['#3A1C28', '#1F1118'],
    rarity: 'starter',
    unlockRequirement: { type: 'always' },
  },
  {
    id: 'cozy-cream',
    label: 'Cozy Cream',
    primaryColor: '#DDA15E',
    accentColor: '#FEFAE0',
    bgGradient: ['#2C221E', '#181311'],
    rarity: 'starter',
    unlockRequirement: { type: 'always' },
  },
  {
    id: 'midnight-navy',
    label: 'Midnight Navy',
    primaryColor: '#4895EF',
    accentColor: '#4CC9F0',
    bgGradient: ['#131B2E', '#0A0E17'],
    rarity: 'unlockable',
    unlockRequirement: { type: 'sessions', value: 5 },
  },
  {
    id: 'emerald-lounge',
    label: 'Emerald Lounge',
    primaryColor: '#2A9D8F',
    accentColor: '#E9C46A',
    bgGradient: ['#112521', '#091512'],
    rarity: 'unlockable',
    unlockRequirement: { type: 'minutes', value: 150 },
  },
  {
    id: 'warm-amber',
    label: 'Warm Amber',
    primaryColor: '#F77F00',
    accentColor: '#FCBF49',
    bgGradient: ['#331E0B', '#1C1005'],
    rarity: 'unlockable',
    unlockRequirement: { type: 'sessions', value: 15 },
  },
  {
    id: 'moonlit-frost',
    label: 'Moonlit Frost',
    primaryColor: '#8AA6C1',
    accentColor: '#D8E6F3',
    bgGradient: ['#1A2430', '#0D1319'],
    rarity: 'limited',
    unlockRequirement: { type: 'sessions', value: 30 },
  },
];

export interface CustomPetSlot {
  id: string;
  unlockRequirement: UnlockRequirement;
}

export const CUSTOM_PET_SLOTS: CustomPetSlot[] = [
  { id: 'slot-1', unlockRequirement: { type: 'always' } },
  { id: 'slot-2', unlockRequirement: { type: 'sessions', value: 5 } },
  { id: 'slot-3', unlockRequirement: { type: 'minutes', value: 100 } },
  { id: 'slot-4', unlockRequirement: { type: 'sessions', value: 25 } },
];

export interface Badge {
  id: string;
  label: string;
  description: string;
  icon: string;
  isEarned: (stats: PetStats) => boolean;
}

export const BADGES: Badge[] = [
  {
    id: 'first-focus',
    label: 'First Focus',
    description: 'Complete your first session',
    icon: 'flag',
    isEarned: (stats) => stats.completedSessions >= 1,
  },
  {
    id: 'early-bird',
    label: 'Early Bird',
    description: 'Focus before 9am',
    icon: 'sunny',
    isEarned: (stats) => stats.earlyBirdEarned,
  },
  {
    id: 'night-owl',
    label: 'Night Owl',
    description: 'Focus after 9pm',
    icon: 'moon',
    isEarned: (stats) => stats.nightOwlEarned,
  },
  {
    id: 'streak-7',
    label: '7-Day Streak',
    description: 'Focus 7 days in a row',
    icon: 'flame',
    isEarned: (stats) => stats.longestStreak >= 7,
  },
  {
    id: 'sessions-25',
    label: '25 Sessions',
    description: 'Complete 25 sessions',
    icon: 'ribbon',
    isEarned: (stats) => stats.completedSessions >= 25,
  },
  {
    id: 'sessions-100',
    label: '100 Sessions',
    description: 'Complete 100 sessions',
    icon: 'trophy',
    isEarned: (stats) => stats.completedSessions >= 100,
  },
];

export interface GardenStage {
  id: string;
  label: string;
  minMinutes: number;
}

export const GARDEN_STAGES: GardenStage[] = [
  { id: 'seed', label: 'Seed', minMinutes: 0 },
  { id: 'sprout', label: 'Sprout', minMinutes: 25 },
  { id: 'bud', label: 'Bud', minMinutes: 100 },
  { id: 'bloom', label: 'Bloom', minMinutes: 250 },
  { id: 'radiant-bloom', label: 'Radiant Bloom', minMinutes: 500 },
];

/** Highest garden stage index whose minMinutes threshold the player has reached. */
export function currentGardenStageIndex(stats: PetStats): number {
  let index = 0;
  for (let i = 0; i < GARDEN_STAGES.length; i++) {
    if (stats.totalFocusMinutes >= GARDEN_STAGES[i].minMinutes) {
      index = i;
    }
  }
  return index;
}

/** The next garden stage to unlock, or null if the player has maxed out every stage. */
export function nextGardenStage(stats: PetStats): GardenStage | null {
  const currentIndex = currentGardenStageIndex(stats);
  return GARDEN_STAGES[currentIndex + 1] ?? null;
}

export const PET_POMODORO_PRESETS: PomodoroPreset[] = [
  {
    id: '15-min',
    label: '15 Min Focus',
    minutes: 15,
    isRecommended: true,
    description: 'Perfect 15-minute focus session for steady progress',
    icon: 'time',
  },
  {
    id: '25-min',
    label: '25 Min Pomodoro',
    minutes: 25,
    description: 'Classic Pomodoro technique for deep work',
    icon: 'hourglass',
  },
  {
    id: '5-min',
    label: '5 Min Nap Rest',
    minutes: 5,
    description: 'Quick rest break to recharge with your pet',
    icon: 'cafe',
  },
  {
    id: '10-min',
    label: '10 Min Power Session',
    minutes: 10,
    description: 'Short boost of concentration',
    icon: 'flash',
  },
  {
    id: '45-min',
    label: '45 Min Deep Focus',
    minutes: 45,
    description: 'Extended focus block for heavy studying',
    icon: 'school',
  },
];
