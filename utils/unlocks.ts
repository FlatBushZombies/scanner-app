import {
  BADGES,
  CUSTOM_PET_SLOTS,
  SOFA_STYLES,
  isUnlocked,
  type Badge,
  type Pet,
  type PetStats,
  type SofaStyle,
  type UnlockRequirement,
} from '@/types/pet';

export function isSofaStyleUnlocked(style: SofaStyle, stats: PetStats): boolean {
  const config = SOFA_STYLES.find((s) => s.id === style);
  return config ? isUnlocked(config.unlockRequirement, stats) : false;
}

export function unlockedCustomSlotCount(stats: PetStats): number {
  return CUSTOM_PET_SLOTS.filter((slot) => isUnlocked(slot.unlockRequirement, stats)).length;
}

export function canAddCustomPet(pets: Pet[], stats: PetStats): boolean {
  // Every pet is user-created now (no asset-folder presets), so the slot count
  // gates the total roster directly.
  return pets.length < unlockedCustomSlotCount(stats);
}

export function nextCustomSlotUnlock(stats: PetStats): UnlockRequirement | null {
  const locked = CUSTOM_PET_SLOTS.find((slot) => !isUnlocked(slot.unlockRequirement, stats));
  return locked ? locked.unlockRequirement : null;
}

export function earnedBadges(stats: PetStats): Badge[] {
  return BADGES.filter((badge) => badge.isEarned(stats));
}
