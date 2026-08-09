import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '@/components/ui/glass-card';
import { GlowingFlower } from '@/components/ui/glowing-flower';
import { PetPortrait } from '@/components/ui/pet-portrait';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { usePetStore } from '@/stores/pet-store';
import {
  BADGES,
  CUSTOM_PET_SLOTS,
  GARDEN_STAGES,
  SOFA_STYLES,
  currentGardenStageIndex,
  isUnlocked,
  nextGardenStage,
  unlockProgress,
  unlockRequirementLabel,
} from '@/types/pet';
import { shadeColor } from '@/utils/color';
import { HapticsManager } from '@/utils/haptics';

// Segment ids are historical (from when the Focus scene was an indoor room and
// this was a separate flower feature) and intentionally left unrenamed to avoid
// touching every call site — only the user-facing labels changed: 'rooms' now
// means "the garden's time-of-day mood" and 'garden' means "your growing flower."
type Segment = 'companions' | 'rooms' | 'garden' | 'badges';

const SEGMENTS: { id: Segment; label: string }[] = [
  { id: 'companions', label: 'Companions' },
  { id: 'rooms', label: 'Garden' },
  { id: 'garden', label: 'Bloom' },
  { id: 'badges', label: 'Badges' },
];

function ProgressBar({ progress }: { progress: number }) {
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
    </View>
  );
}

export function CollectionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { activePet, pets, stats, updatePetSofaStyle } = usePetStore();
  const [segment, setSegment] = useState<Segment>('companions');

  const petCount = pets.length;
  const nextOpenSlot = petCount < CUSTOM_PET_SLOTS.length ? CUSTOM_PET_SLOTS[petCount] : null;
  const lockedSlots = CUSTOM_PET_SLOTS.slice(petCount + (nextOpenSlot ? 1 : 0));

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[Colors.gradientStart, Colors.gradientMid, Colors.gradientEnd]}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.sm }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Collection 🐾</Text>
        <Text style={styles.subtitle}>Unlocked through your focus sessions</Text>

        <GlassCard style={styles.statsCard}>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statNum}>{stats.totalFocusMinutes}</Text>
              <Text style={styles.statLabel}>Focus Mins</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNum}>{stats.completedSessions}</Text>
              <Text style={styles.statLabel}>Sessions</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNum}>{stats.longestStreak}</Text>
              <Text style={styles.statLabel}>Best Streak</Text>
            </View>
          </View>
        </GlassCard>

        <View style={styles.segmentRow}>
          {SEGMENTS.map((item) => {
            const isActive = item.id === segment;
            return (
              <Pressable
                key={item.id}
                style={[styles.segmentChip, isActive && styles.segmentChipActive]}
                onPress={() => {
                  HapticsManager.selection();
                  setSegment(item.id);
                }}
              >
                <Text style={[styles.segmentChipText, isActive && styles.segmentChipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {segment === 'companions' && (
          pets.length === 0 ? (
            <GlassCard style={styles.emptyState}>
              <Ionicons name="paw-outline" size={32} color={Colors.textTertiary} />
              <Text style={styles.emptyStateTitle}>Your companions will appear here.</Text>
              <Pressable
                style={styles.emptyStateCta}
                onPress={() => {
                  HapticsManager.medium();
                  router.push('/scan');
                }}
              >
                <Ionicons name="camera" size={16} color="#24130d" />
                <Text style={styles.emptyStateCtaText}>Scan a pet</Text>
              </Pressable>
            </GlassCard>
          ) : (
            <View style={styles.grid}>
              {pets.map((p) => {
                const isSelected = p.id === activePet?.id;
                return (
                  <View key={p.id} style={[styles.card, isSelected && styles.cardActive]}>
                    <View style={styles.cardThumb}>
                      <PetPortrait uri={p.imageUri} size={92} stylize={!p.isAiGenerated} />
                    </View>
                    <View style={styles.cardMeta}>
                      <Text style={styles.cardName}>{p.name}</Text>
                      <Text style={styles.cardSub}>{p.type === 'cat' ? '🐱 Cat' : '🐶 Dog'}</Text>
                    </View>
                    {isSelected && (
                      <View style={styles.activeBadge}>
                        <Ionicons name="checkmark-circle" size={16} color={Colors.accent} />
                      </View>
                    )}
                  </View>
                );
              })}

              {lockedSlots.map((slot) => (
                <View key={slot.id} style={styles.lockedCard}>
                  <Ionicons name="lock-closed" size={20} color={Colors.textTertiary} />
                  <Text style={styles.lockedLabel}>{unlockRequirementLabel(slot.unlockRequirement)}</Text>
                  <ProgressBar progress={unlockProgress(slot.unlockRequirement, stats)} />
                </View>
              ))}
            </View>
          )
        )}

        {segment === 'rooms' && (
          <View style={styles.grid}>
            {SOFA_STYLES.map((style) => {
              const unlocked = isUnlocked(style.unlockRequirement, stats);
              const isApplied = activePet?.sofaStyle === style.id;
              return (
                <Pressable
                  key={style.id}
                  disabled={!unlocked || !activePet}
                  style={[styles.roomCard, isApplied && styles.cardActive]}
                  onPress={() => {
                    if (!activePet) return;
                    HapticsManager.medium();
                    void updatePetSofaStyle(activePet.id, style.id);
                  }}
                >
                  <View style={styles.roomSwatch}>
                    <View style={[styles.swatchSky, { backgroundColor: shadeColor(style.primaryColor, 34) }]}>
                      <View style={[styles.swatchSun, { backgroundColor: style.accentColor }]} />
                    </View>
                    <View style={styles.swatchGrass} />
                    {!unlocked && (
                      <View style={styles.roomLockOverlay}>
                        <Ionicons name="lock-closed" size={20} color="#fff4df" />
                      </View>
                    )}
                    {style.rarity === 'limited' && (
                      <View style={styles.limitedRibbon}>
                        <Text style={styles.limitedRibbonText}>✦ Limited</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.cardName}>{style.label}</Text>
                  {unlocked ? (
                    isApplied ? (
                      <Text style={styles.appliedLabel}>Applied</Text>
                    ) : (
                      <Text style={styles.cardSub}>Tap to apply</Text>
                    )
                  ) : (
                    <>
                      <Text style={styles.lockedLabel}>{unlockRequirementLabel(style.unlockRequirement)}</Text>
                      <ProgressBar progress={unlockProgress(style.unlockRequirement, stats)} />
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}

        {segment === 'garden' && (
          <GlassCard style={styles.gardenCard}>
            <GlowingFlower stage={currentGardenStageIndex(stats)} width={180} height={234} />
            <Text style={styles.gardenStageLabel}>{GARDEN_STAGES[currentGardenStageIndex(stats)].label}</Text>
            {(() => {
              const next = nextGardenStage(stats);
              if (!next) {
                return <Text style={styles.gardenMaxedText}>Fully bloomed — every stage unlocked</Text>;
              }
              return (
                <View style={styles.gardenProgressWrap}>
                  <ProgressBar progress={Math.min(1, Math.max(0, stats.totalFocusMinutes / next.minMinutes))} />
                  <Text style={styles.gardenProgressText}>
                    {stats.totalFocusMinutes} / {next.minMinutes} min to {next.label}
                  </Text>
                </View>
              );
            })()}
          </GlassCard>
        )}

        {segment === 'badges' && (
          <View style={styles.grid}>
            {BADGES.map((badge) => {
              const earned = badge.isEarned(stats);
              return (
                <View key={badge.id} style={[styles.badgeCard, earned && styles.badgeCardEarned]}>
                  <View style={[styles.badgeIconRing, earned && styles.badgeIconRingEarned]}>
                    <Ionicons
                      name={badge.icon as keyof typeof Ionicons.glyphMap}
                      size={24}
                      color={earned ? '#24130d' : Colors.textTertiary}
                    />
                  </View>
                  <Text style={[styles.cardName, !earned && styles.badgeLabelDim]}>{badge.label}</Text>
                  <Text style={styles.badgeDescription}>{badge.description}</Text>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.md,
    paddingBottom: 110,
    gap: Spacing.md,
  },
  title: {
    ...Typography.largeTitle,
    color: Colors.text,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: -8,
  },
  statsCard: {
    paddingVertical: Spacing.md,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statNum: {
    ...Typography.title2,
    color: Colors.text,
  },
  statLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: Colors.border,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  emptyState: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xxl,
  },
  emptyStateTitle: {
    ...Typography.headline,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  emptyStateCta: {
    alignItems: 'center',
    backgroundColor: Colors.accent,
    borderRadius: Radius.full,
    flexDirection: 'row',
    gap: 8,
    height: 48,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  emptyStateCtaText: {
    color: '#24130d',
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 15,
  },
  segmentChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  segmentChipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  segmentChipText: {
    ...Typography.subhead,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  segmentChipTextActive: {
    color: '#24130d',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  card: {
    width: '47%',
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
  },
  cardActive: {
    borderColor: Colors.accent,
    borderWidth: 2,
  },
  cardThumb: {
    width: '100%',
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardMeta: {
    padding: 10,
    alignItems: 'center',
  },
  cardName: {
    ...Typography.subhead,
    color: Colors.text,
    fontWeight: '600',
  },
  cardSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  activeBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  lockedCard: {
    width: '47%',
    minHeight: 158,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
    padding: Spacing.sm,
    opacity: 0.7,
  },
  lockedLabel: {
    ...Typography.caption,
    color: Colors.textTertiary,
    textAlign: 'center',
  },
  progressTrack: {
    width: '80%',
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: Colors.accent,
  },
  roomCard: {
    width: '47%',
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.sm,
    gap: 6,
  },
  roomSwatch: {
    height: 72,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    position: 'relative',
  },
  swatchSky: {
    height: '68%',
    width: '100%',
    alignItems: 'flex-end',
    padding: 6,
  },
  swatchSun: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  swatchGrass: {
    height: '32%',
    width: '100%',
    backgroundColor: '#79ab5c',
  },
  roomLockOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 12, 10, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  limitedRibbon: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(15, 20, 30, 0.82)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  limitedRibbonText: {
    color: Colors.accent,
    fontSize: 10,
    fontWeight: '700',
  },
  appliedLabel: {
    ...Typography.caption,
    color: Colors.accent,
    fontWeight: '700',
  },
  gardenCard: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.lg,
  },
  gardenStageLabel: {
    ...Typography.title2,
    color: Colors.text,
  },
  gardenMaxedText: {
    ...Typography.subhead,
    color: Colors.accent,
    fontWeight: '600',
    textAlign: 'center',
  },
  gardenProgressWrap: {
    alignItems: 'center',
    gap: 6,
  },
  gardenProgressText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  badgeCard: {
    width: '47%',
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 6,
    opacity: 0.6,
  },
  badgeCardEarned: {
    borderColor: Colors.accent,
    opacity: 1,
  },
  badgeIconRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeIconRingEarned: {
    backgroundColor: Colors.accent,
  },
  badgeLabelDim: {
    color: Colors.textSecondary,
  },
  badgeDescription: {
    ...Typography.caption,
    color: Colors.textTertiary,
    textAlign: 'center',
  },
});
