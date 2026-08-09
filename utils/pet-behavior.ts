import type { PetType } from '@/types/pet';

// Pure planning logic for the companion's behavior — no timers, no animation,
// no reanimated. GardenCompanion consumes this to decide WHAT happens next;
// this file never decides HOW it's rendered. Kept separate so the sequencing
// (species/personality/timing tuning) can be reasoned about and adjusted
// without touching animation code, and vice versa.

export type BehaviorState =
  | 'idle'
  | 'look'
  | 'shift'
  | 'curious'
  | 'walk'
  | 'interact'
  | 'groom'
  | 'rest'
  | 'sleep'
  | 'celebrate';

export type BehaviorMode = 'settled' | 'active' | 'paused' | 'celebrate';

export type Personality = 'calm' | 'playful' | 'curious' | 'sleepy';

export type WalkStyle = 'glide' | 'bounce' | 'hop';

export interface SpeciesProfile {
  walkStyle: WalkStyle;
  /** 0-1, how much vertical bob/head movement reads during walk and idle micro-behaviors. */
  motionIntensity: number;
  /** 0-1 chance an idle cycle picks a grooming beat instead of a plain shift. */
  groomChance: number;
}

const SPECIES_PROFILES: Record<PetType, SpeciesProfile> = {
  cat: { walkStyle: 'glide', motionIntensity: 0.4, groomChance: 0.3 },
  dog: { walkStyle: 'bounce', motionIntensity: 0.65, groomChance: 0.1 },
  other: { walkStyle: 'hop', motionIntensity: 0.5, groomChance: 0.18 },
};

export function getSpeciesProfile(type: PetType): SpeciesProfile {
  return SPECIES_PROFILES[type] ?? SPECIES_PROFILES.other;
}

const PERSONALITIES: Personality[] = ['calm', 'playful', 'curious', 'sleepy'];

/** Deterministic per-pet personality (hashed from id) — stable across app opens without a new persisted field or a settings screen. */
export function derivePersonality(petId: string): Personality {
  let hash = 0;
  for (let i = 0; i < petId.length; i++) {
    hash = (hash * 31 + petId.charCodeAt(i)) >>> 0;
  }
  return PERSONALITIES[hash % PERSONALITIES.length];
}

interface PersonalityTuning {
  /** [min, max] ms gap between behavior beats. */
  gapMs: [number, number];
  /** Chance, once active, of choosing walk/curious/interact over plain idle micro-behaviors. */
  activeChance: number;
  /** Extra chance of dropping into rest/sleep on any given beat. */
  restBias: number;
}

const PERSONALITY_TUNING: Record<Personality, PersonalityTuning> = {
  calm: { gapMs: [3400, 5400], activeChance: 0.16, restBias: 0.14 },
  playful: { gapMs: [1800, 3200], activeChance: 0.44, restBias: 0.04 },
  curious: { gapMs: [2200, 3600], activeChance: 0.3, restBias: 0.06 },
  sleepy: { gapMs: [3800, 6200], activeChance: 0.1, restBias: 0.3 },
};

export function getPersonalityTuning(personality: Personality): PersonalityTuning {
  return PERSONALITY_TUNING[personality];
}

const LONG_INACTIVITY_MS = 90_000;

/**
 * Decide the next behavior beat. Weighted randomness on every call — no fixed
 * cycle — so the same pet doesn't visibly repeat a pattern. `previous` and
 * `msSinceActive` let it avoid picking the same beat twice in a row and bias
 * toward sleep after a long active stretch.
 */
export function pickNextState(params: {
  mode: BehaviorMode;
  personality: Personality;
  species: SpeciesProfile;
  previous: BehaviorState;
  msSinceActiveBeat: number;
  hasPointsOfInterest: boolean;
}): BehaviorState {
  const { mode, personality, species, previous, msSinceActiveBeat, hasPointsOfInterest } = params;

  if (mode === 'paused') return 'rest';
  if (mode === 'celebrate') return 'celebrate';

  const tuning = getPersonalityTuning(personality);

  if (mode === 'active' && previous !== 'sleep' && msSinceActiveBeat > LONG_INACTIVITY_MS && Math.random() < 0.5) {
    return 'sleep';
  }

  if (Math.random() < tuning.restBias) {
    return previous === 'sleep' ? 'sleep' : 'rest';
  }

  if (previous === 'sleep' || previous === 'rest') {
    // Waking up always passes through idle rather than jumping straight back into motion.
    return 'idle';
  }

  if (mode === 'active' && Math.random() < tuning.activeChance) {
    const roll = Math.random();
    if (roll < 0.5) return 'walk';
    if (roll < 0.8) return 'curious';
    return hasPointsOfInterest ? 'interact' : 'curious';
  }

  const idleRoll = Math.random();
  if (idleRoll < 0.14) return 'look';
  if (idleRoll < 0.24) return Math.random() < species.groomChance ? 'groom' : 'shift';
  if (idleRoll < 0.32) return 'shift';
  return 'idle';
}

export function nextBeatDelayMs(personality: Personality): number {
  const [min, max] = getPersonalityTuning(personality).gapMs;
  return min + Math.random() * (max - min);
}
