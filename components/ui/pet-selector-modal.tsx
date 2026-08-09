import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PetPortrait } from '@/components/ui/pet-portrait';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { usePetStore } from '@/stores/pet-store';
import { SOFA_STYLES, isUnlocked, unlockRequirementLabel } from '@/types/pet';
import { HapticsManager } from '@/utils/haptics';

interface PetSelectorModalProps {
  visible: boolean;
  onClose: () => void;
}

export function PetSelectorModal({ visible, onClose }: PetSelectorModalProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { pets, activePetId, setActivePetId, updatePetSofaStyle, activePet, stats, canAddCustomPet, nextSlotUnlock } =
    usePetStore();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.content, { paddingBottom: Math.max(insets.bottom + Spacing.md, 24) }]}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Your Pet Companions 🐾</Text>
              <Text style={styles.subtitle}>Select a pet or snap a picture for your Pomodoro</Text>
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={() => {
                HapticsManager.selection();
                onClose();
              }}
            >
              <Ionicons name="close" size={22} color={Colors.text} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {/* Pet Cards List */}
            <Text style={styles.sectionHeader}>Choose Pet Partner</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.petList}>
              {pets.map((item) => {
                const isSelected = item.id === activePetId;
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.petCard, isSelected && styles.petCardSelected]}
                    onPress={() => {
                      HapticsManager.medium();
                      void setActivePetId(item.id);
                    }}
                  >
                    <View style={styles.petThumb}>
                      <PetPortrait uri={item.imageUri} size={106} stylize={!item.isAiGenerated} />
                    </View>
                    <View style={styles.petBadge}>
                      <Text style={styles.petBadgeText}>{item.type === 'cat' ? '🐱 Cat' : '🐶 Dog'}</Text>
                    </View>
                    <Text style={styles.petName}>{item.name}</Text>
                    {isSelected && (
                      <View style={styles.selectedCheck}>
                        <Ionicons name="checkmark-circle" size={20} color={Colors.accent} />
                      </View>
                    )}
                  </Pressable>
                );
              })}

              {/* Add New Pet Button */}
              <Pressable
                style={[styles.addPetCard, !canAddCustomPet && styles.addPetCardLocked]}
                onPress={() => {
                  HapticsManager.medium();
                  onClose();
                  router.push(canAddCustomPet ? '/scan' : '/collection');
                }}
              >
                <View style={styles.addIconRing}>
                  <Ionicons name={canAddCustomPet ? 'camera' : 'lock-closed'} size={24} color={Colors.accent} />
                </View>
                <Text style={styles.addPetText}>{canAddCustomPet ? 'Snap Pet Photo' : 'Slot locked'}</Text>
                <Text style={styles.addPetSub}>
                  {canAddCustomPet
                    ? 'Take photo or upload'
                    : nextSlotUnlock
                      ? unlockRequirementLabel(nextSlotUnlock)
                      : 'Collection full'}
                </Text>
              </Pressable>
            </ScrollView>

            {/* Sofa Style Customizer */}
            {activePet && (
              <View style={styles.sofaSection}>
                <Text style={styles.sectionHeader}>Garden Mood ({activePet.name})</Text>
                <View style={styles.sofaGrid}>
                  {SOFA_STYLES.map((style) => {
                    const isStyleActive = activePet.sofaStyle === style.id;
                    const unlocked = isUnlocked(style.unlockRequirement, stats);
                    return (
                      <Pressable
                        key={style.id}
                        disabled={!unlocked}
                        style={[
                          styles.sofaPill,
                          { backgroundColor: style.primaryColor + '20', borderColor: style.primaryColor },
                          isStyleActive && styles.sofaPillActive,
                          !unlocked && styles.sofaPillLocked,
                        ]}
                        onPress={() => {
                          HapticsManager.selection();
                          void updatePetSofaStyle(activePet.id, style.id);
                        }}
                      >
                        {unlocked ? (
                          <View style={[styles.colorDot, { backgroundColor: style.primaryColor }]} />
                        ) : (
                          <Ionicons name="lock-closed" size={12} color={Colors.textTertiary} />
                        )}
                        <Text style={[styles.sofaLabel, isStyleActive && { color: style.primaryColor, fontWeight: '700' }]}>
                          {style.label}
                        </Text>
                        {isStyleActive && <Ionicons name="checkmark" size={16} color={style.primaryColor} />}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  content: {
    backgroundColor: Colors.backgroundElevated,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    maxHeight: '82%',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  title: {
    ...Typography.title2,
    color: Colors.text,
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  scrollBody: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    gap: Spacing.lg,
  },
  sectionHeader: {
    ...Typography.headline,
    color: Colors.text,
    marginTop: Spacing.sm,
  },
  petList: {
    gap: Spacing.md,
    paddingRight: Spacing.md,
  },
  petCard: {
    width: 130,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.sm,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
    position: 'relative',
  },
  petCardSelected: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentSoft + '30',
  },
  petThumb: {
    width: 106,
    height: 106,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  petBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  petBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '600',
  },
  petName: {
    ...Typography.headline,
    color: Colors.text,
    textAlign: 'center',
    marginTop: 4,
  },
  selectedCheck: {
    position: 'absolute',
    top: 10,
    right: 10,
  },
  addPetCard: {
    width: 130,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.accent,
    borderStyle: 'dashed',
    gap: Spacing.xs,
  },
  addPetCardLocked: {
    borderColor: Colors.border,
    opacity: 0.7,
  },
  addIconRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  addPetText: {
    ...Typography.subhead,
    color: Colors.accent,
    fontWeight: '700',
    textAlign: 'center',
  },
  addPetSub: {
    ...Typography.caption,
    color: Colors.textTertiary,
    textAlign: 'center',
  },
  sofaSection: {
    gap: Spacing.sm,
  },
  sofaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  sofaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  sofaPillActive: {
    borderWidth: 2,
  },
  sofaPillLocked: {
    opacity: 0.5,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  sofaLabel: {
    ...Typography.subhead,
    color: Colors.text,
  },
});
