import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PetPortrait } from '@/components/ui/pet-portrait';
import { PetSelectorModal } from '@/components/ui/pet-selector-modal';
import { Colors, Spacing } from '@/constants/theme';
import { usePetStore } from '@/stores/pet-store';
import { HapticsManager } from '@/utils/haptics';

export function CompanionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { activePet } = usePetStore();
  const [isPetModalOpen, setIsPetModalOpen] = useState(false);

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[Colors.gradientStart, Colors.gradientMid, Colors.gradientEnd]}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.content, { paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + Spacing.lg }]}>
        {!activePet ? (
          <>
            <View style={styles.heroCopy}>
              <Text style={styles.eyebrow}>PET FOCUS COMPANION</Text>
              <Text style={styles.title}>Scan your pet</Text>
              <Text style={styles.subtitle}>
                A real photo of your pet, illustrated into the companion who sits with you while you focus.
              </Text>
            </View>

            <Pressable
              style={styles.scanHero}
              onPress={() => {
                HapticsManager.medium();
                router.push('/scan');
              }}
            >
              <View style={styles.scanIconRing}>
                <Ionicons name="camera" size={30} color="#24130d" />
              </View>
              <Text style={styles.scanHeroTitle}>Create your companion</Text>
              <Text style={styles.scanHeroSub}>Take or choose a photo to begin</Text>
            </Pressable>
          </>
        ) : (
          <>
            <View style={styles.heroCopy}>
              <Text style={styles.eyebrow}>YOUR COMPANION</Text>
              <Text style={styles.title}>{activePet.name}</Text>
            </View>

            <View style={styles.petStage}>
              <PetPortrait uri={activePet.imageUri} size={220} stylize={!activePet.isAiGenerated} />
            </View>

            <View style={styles.actions}>
              <Pressable
                style={styles.startButton}
                onPress={() => {
                  HapticsManager.medium();
                  router.push('/focus');
                }}
              >
                <Ionicons name="play" size={20} color="#24130d" />
                <Text style={styles.startButtonText}>Start focus</Text>
              </Pressable>

              <View style={styles.secondaryRow}>
                <Pressable
                  style={styles.secondaryButton}
                  onPress={() => {
                    HapticsManager.selection();
                    setIsPetModalOpen(true);
                  }}
                >
                  <Ionicons name="paw" size={16} color={Colors.accent} />
                  <Text style={styles.secondaryButtonText}>Change pet</Text>
                </Pressable>
                <Pressable
                  style={styles.secondaryButton}
                  onPress={() => {
                    HapticsManager.selection();
                    router.push('/scan');
                  }}
                >
                  <Ionicons name="add" size={16} color={Colors.accent} />
                  <Text style={styles.secondaryButtonText}>New companion</Text>
                </Pressable>
              </View>
            </View>
          </>
        )}
      </View>

      <PetSelectorModal visible={isPetModalOpen} onClose={() => setIsPetModalOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xl,
  },
  heroCopy: {
    gap: 6,
  },
  eyebrow: {
    color: Colors.accent,
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    letterSpacing: 1.4,
  },
  title: {
    color: Colors.text,
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 34,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontFamily: 'Outfit_500Medium',
    fontSize: 16,
    lineHeight: 22,
  },
  scanHero: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderColor: Colors.accent,
    borderRadius: 28,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    gap: 10,
    paddingVertical: Spacing.xxl,
  },
  scanIconRing: {
    alignItems: 'center',
    backgroundColor: Colors.accent,
    borderRadius: 34,
    height: 68,
    justifyContent: 'center',
    width: 68,
  },
  scanHeroTitle: {
    color: Colors.text,
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 20,
  },
  scanHeroSub: {
    color: Colors.textSecondary,
    fontFamily: 'Outfit_500Medium',
    fontSize: 14,
  },
  petStage: {
    alignItems: 'center',
  },
  actions: {
    gap: 12,
  },
  startButton: {
    alignItems: 'center',
    backgroundColor: Colors.accent,
    borderRadius: 999,
    flexDirection: 'row',
    gap: 10,
    height: 56,
    justifyContent: 'center',
  },
  startButtonText: {
    color: '#24130d',
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 17,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    height: 46,
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: Colors.accent,
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
  },
});
