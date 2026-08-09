import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { DEFAULT_PET_STATS, type Pet, type PetStats, type PetType, type SofaStyle, type UnlockRequirement } from '@/types/pet';
import { canAddCustomPet as computeCanAddCustomPet, nextCustomSlotUnlock } from '@/utils/unlocks';

const PETS_STORAGE_KEY = '@pet_pomodoro/pets_v3';
const ACTIVE_PET_KEY = '@pet_pomodoro/active_pet_v3';
const STATS_STORAGE_KEY = '@pet_pomodoro/stats_v2';

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface PetContextValue {
  pets: Pet[];
  /** Null until the user has scanned/generated at least one real companion — there is no asset-folder fallback. */
  activePet: Pet | null;
  activePetId: string | null;
  isLoading: boolean;
  stats: PetStats;
  canAddCustomPet: boolean;
  nextSlotUnlock: UnlockRequirement | null;
  addPet: (data: {
    name: string;
    type: PetType;
    imageUri: string;
    originalImageUri?: string;
    sofaStyle?: SofaStyle;
    isAiGenerated?: boolean;
  }) => Promise<Pet | null>;
  deletePet: (id: string) => Promise<void>;
  setActivePetId: (id: string | null) => Promise<void>;
  updatePetSofaStyle: (petId: string, style: SofaStyle) => Promise<void>;
  recordCompletedSession: (minutes: number) => Promise<void>;
}

const PetContext = createContext<PetContextValue | null>(null);

export function PetProvider({ children }: { children: ReactNode }) {
  const [pets, setPets] = useState<Pet[]>([]);
  const [activePetId, setActivePetIdState] = useState<string | null>(null);
  const [stats, setStats] = useState<PetStats>(DEFAULT_PET_STATS);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadPetData() {
      try {
        const [storedPets, storedActiveId, storedStats] = await Promise.all([
          AsyncStorage.getItem(PETS_STORAGE_KEY),
          AsyncStorage.getItem(ACTIVE_PET_KEY),
          AsyncStorage.getItem(STATS_STORAGE_KEY),
        ]);

        let currentPets: Pet[] = [];
        if (storedPets) {
          try {
            const parsed = JSON.parse(storedPets);
            if (Array.isArray(parsed)) {
              currentPets = parsed;
            }
          } catch {
            // Keep empty
          }
        }
        setPets(currentPets);

        if (storedActiveId && currentPets.some((p) => p.id === storedActiveId)) {
          setActivePetIdState(storedActiveId);
        } else {
          setActivePetIdState(currentPets[0]?.id ?? null);
        }

        if (storedStats) {
          try {
            setStats({ ...DEFAULT_PET_STATS, ...JSON.parse(storedStats) });
          } catch {
            // Keep default
          }
        }
      } finally {
        setIsLoading(false);
      }
    }

    void loadPetData();
  }, []);

  const savePets = useCallback(async (newPets: Pet[]) => {
    setPets(newPets);
    await AsyncStorage.setItem(PETS_STORAGE_KEY, JSON.stringify(newPets));
  }, []);

  const setActivePetId = useCallback(async (id: string | null) => {
    setActivePetIdState(id);
    if (id) {
      await AsyncStorage.setItem(ACTIVE_PET_KEY, id);
    } else {
      await AsyncStorage.removeItem(ACTIVE_PET_KEY);
    }
  }, []);

  const addPet = useCallback(
    async ({
      name,
      type,
      imageUri,
      originalImageUri,
      sofaStyle = 'velvet-rose',
      isAiGenerated,
    }: {
      name: string;
      type: PetType;
      imageUri: string;
      originalImageUri?: string;
      sofaStyle?: SofaStyle;
      isAiGenerated?: boolean;
    }) => {
      if (!computeCanAddCustomPet(pets, stats)) {
        return null;
      }

      const newPet: Pet = {
        id: `pet-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || (type === 'cat' ? 'Whiskers' : 'Buddy'),
        type,
        imageUri,
        originalImageUri,
        isAiGenerated,
        sofaStyle,
        createdAt: new Date().toISOString(),
      };

      const updatedPets = [newPet, ...pets];
      await savePets(updatedPets);
      await setActivePetId(newPet.id);
      return newPet;
    },
    [pets, stats, savePets, setActivePetId],
  );

  const deletePet = useCallback(
    async (id: string) => {
      const remainingPets = pets.filter((p) => p.id !== id);
      await savePets(remainingPets);
      if (activePetId === id) {
        await setActivePetId(remainingPets[0]?.id ?? null);
      }
    },
    [pets, activePetId, savePets, setActivePetId],
  );

  const updatePetSofaStyle = useCallback(
    async (petId: string, style: SofaStyle) => {
      const updatedPets = pets.map((p) => (p.id === petId ? { ...p, sofaStyle: style } : p));
      await savePets(updatedPets);
    },
    [pets, savePets],
  );

  const recordCompletedSession = useCallback(
    async (minutes: number) => {
      const now = new Date();
      const todayKey = localDateKey(now);
      const yesterdayKey = localDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000));
      const hour = now.getHours();

      let currentStreak = stats.currentStreak;
      if (stats.lastSessionDateKey === todayKey) {
        // Already logged a session today — streak unchanged.
      } else if (stats.lastSessionDateKey === yesterdayKey) {
        currentStreak += 1;
      } else {
        currentStreak = 1;
      }

      const updatedStats: PetStats = {
        totalFocusMinutes: stats.totalFocusMinutes + minutes,
        completedSessions: stats.completedSessions + 1,
        currentStreak,
        longestStreak: Math.max(stats.longestStreak, currentStreak),
        lastSessionDateKey: todayKey,
        earlyBirdEarned: stats.earlyBirdEarned || hour < 9,
        nightOwlEarned: stats.nightOwlEarned || hour >= 21,
      };
      setStats(updatedStats);
      await AsyncStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(updatedStats));
    },
    [stats],
  );

  const activePet = useMemo(() => {
    return pets.find((p) => p.id === activePetId) ?? pets[0] ?? null;
  }, [pets, activePetId]);

  const canAddCustomPet = useMemo(() => computeCanAddCustomPet(pets, stats), [pets, stats]);
  const nextSlotUnlock = useMemo(() => nextCustomSlotUnlock(stats), [stats]);

  const value = useMemo(
    () => ({
      pets,
      activePet,
      activePetId,
      isLoading,
      stats,
      canAddCustomPet,
      nextSlotUnlock,
      addPet,
      deletePet,
      setActivePetId,
      updatePetSofaStyle,
      recordCompletedSession,
    }),
    [
      pets,
      activePet,
      activePetId,
      isLoading,
      stats,
      canAddCustomPet,
      nextSlotUnlock,
      addPet,
      deletePet,
      setActivePetId,
      updatePetSofaStyle,
      recordCompletedSession,
    ],
  );

  return <PetContext.Provider value={value}>{children}</PetContext.Provider>;
}

export function usePetStore() {
  const context = useContext(PetContext);
  if (!context) {
    throw new Error('usePetStore must be used within PetProvider');
  }
  return context;
}
