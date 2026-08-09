import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PetPortrait } from '@/components/ui/pet-portrait';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { usePetStore } from '@/stores/pet-store';
import { unlockRequirementLabel, type PetType } from '@/types/pet';
import { generatePetCharacter, type GenerationErrorCode } from '@/utils/pet-generation';
import { HapticsManager } from '@/utils/haptics';

// This flow deliberately shifts to a warm cream "creation ritual" palette for
// preview/generating/result/error — distinct from the dark camera viewport
// (kept dark for contrast, as camera UIs universally are) and from the rest of
// the app's dark theme, matching the requested "warm off-white surfaces"
// editorial direction for this specific moment.
const cream = {
  bg: '#f6ead7',
  card: '#fffaf1',
  ink: '#2b2018',
  inkSoft: 'rgba(43, 32, 24, 0.62)',
  border: 'rgba(43, 32, 24, 0.14)',
};

const GENERATION_MESSAGES = [
  'Creating your companion…',
  'Preserving their little details…',
  'Illustrating their personality…',
  'Adding the finishing touches…',
];

async function preparePetPhoto(uri: string) {
  const context = ImageManipulator.manipulate(uri).resize({ width: 900 });
  const image = await context.renderAsync();
  const result = await image.saveAsync({
    base64: true,
    compress: 0.82,
    format: SaveFormat.JPEG,
  });

  return result.base64 ? `data:image/jpeg;base64,${result.base64}` : result.uri;
}

type ScanStep = 'capture' | 'preview' | 'generating' | 'result' | 'error';

function GeneratingMotif() {
  const pulse = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    );
    spin.value = withRepeat(withTiming(1, { duration: 6000, easing: Easing.linear }), -1);
  }, [pulse, spin]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.12 }],
    opacity: 0.5 + pulse.value * 0.5,
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }));

  return (
    <View style={styles.motifWrap}>
      <Animated.View style={[styles.motifRing, ringStyle]} />
      <Animated.View style={iconStyle}>
        <Ionicons name="sparkles" size={30} color={cream.ink} />
      </Animated.View>
    </View>
  );
}

const ERROR_COPY: Record<GenerationErrorCode, { title: string; icon: keyof typeof Ionicons.glyphMap }> = {
  INVALID_IMAGE: { title: "This photo didn't work", icon: 'image-outline' },
  GENERATION_FAILURE: { title: "Couldn't create your companion", icon: 'alert-circle-outline' },
  GENERATION_TIMEOUT: { title: 'That took too long', icon: 'time-outline' },
  NETWORK_FAILURE: { title: 'Connection trouble', icon: 'cloud-offline-outline' },
  SERVER_MISCONFIGURED: { title: 'Generation isn’t set up yet', icon: 'construct-outline' },
};

export function ScannerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { addPet, canAddCustomPet, nextSlotUnlock } = usePetStore();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [step, setStep] = useState<ScanStep>('capture');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraType>('back');
  const [flashOn, setFlashOn] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [generatedUri, setGeneratedUri] = useState<string | null>(null);
  const [petName, setPetName] = useState('');
  const [petType, setPetType] = useState<PetType>('cat');
  const [messageIndex, setMessageIndex] = useState(0);
  const [error, setError] = useState<{ code: GenerationErrorCode; message: string } | null>(null);

  const reveal = useSharedValue(0);

  useEffect(() => {
    if (step !== 'generating') return;
    setMessageIndex(0);
    const interval = setInterval(() => {
      setMessageIndex((value) => (value + 1) % GENERATION_MESSAGES.length);
    }, 2400);
    return () => clearInterval(interval);
  }, [step]);

  useEffect(() => {
    if (step === 'result') {
      reveal.value = 0;
      reveal.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
    }
  }, [step, reveal]);

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ scale: 0.9 + reveal.value * 0.1 }],
  }));

  const handlePhotoUri = async (uri: string) => {
    setCaptureError(null);
    setIsProcessingPhoto(true);

    try {
      const preparedUri = await preparePetPhoto(uri);
      setCapturedUri(preparedUri);
      setStep('preview');
      HapticsManager.success();
    } catch {
      setCaptureError('This photo could not be prepared. Try another one.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const capturePhoto = async () => {
    if (!cameraRef.current || !cameraReady || isProcessingPhoto) return;

    HapticsManager.medium();
    setIsProcessingPhoto(true);
    setCaptureError(null);

    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.95 });
      if (photo?.uri) {
        await handlePhotoUri(photo.uri);
      }
    } catch {
      setCaptureError('The camera did not capture a photo. Try again.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const importPhoto = async () => {
    if (isProcessingPhoto) return;

    setCaptureError(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsEditing: false,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      await handlePhotoUri(result.assets[0].uri);
    }
  };

  const runGeneration = async () => {
    if (!capturedUri) return;
    setStep('generating');
    setError(null);
    HapticsManager.light();

    const result = await generatePetCharacter({ photoUri: capturedUri, petType });

    if (result.success) {
      setGeneratedUri(result.imageUri);
      setStep('result');
      HapticsManager.success();
    } else {
      setError({ code: result.code, message: result.message });
      setStep('error');
      HapticsManager.heavy();
    }
  };

  const confirmUseCompanion = async () => {
    if (!generatedUri) return;
    const newPet = await addPet({
      name: petName,
      type: petType,
      imageUri: generatedUri,
      originalImageUri: capturedUri ?? undefined,
      isAiGenerated: true,
    });

    if (newPet) {
      HapticsManager.success();
      router.push('/');
    } else {
      HapticsManager.heavy();
      setError({ code: 'GENERATION_FAILURE', message: 'No pet slots available right now.' });
      setStep('error');
    }
  };

  const retakePhoto = () => {
    setCapturedUri(null);
    setGeneratedUri(null);
    setError(null);
    setPetName('');
    setStep('capture');
  };

  if (!canAddCustomPet) {
    return (
      <View style={[styles.darkRoot, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.darkHeader}>
          <Pressable accessibilityLabel="Close" style={styles.darkHeaderButton} onPress={() => router.push('/')}>
            <Ionicons name="close" size={24} color="#f8ead7" />
          </Pressable>
          <Text style={styles.darkTitle}>Pet photo</Text>
          <View style={styles.darkHeaderButton} />
        </View>

        <View style={styles.darkFallback}>
          <Ionicons name="lock-closed" size={42} color={Colors.accent} />
          <Text style={styles.darkFallbackTitle}>All pet slots are full</Text>
          <Text style={styles.darkFallbackBody}>
            {nextSlotUnlock
              ? `${unlockRequirementLabel(nextSlotUnlock)} to unlock another pet slot.`
              : 'You have unlocked every pet slot.'}
          </Text>
          <Pressable style={styles.darkPrimaryButton} onPress={() => router.replace('/collection')}>
            <Text style={styles.darkPrimaryButtonText}>View Collection</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ---- GENERATING ----
  if (step === 'generating') {
    return (
      <View style={[styles.creamRoot, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.creamCenter}>
          <GeneratingMotif />
          <Text style={styles.creamEyebrow}>CREATING YOUR COMPANION</Text>
          <Text style={styles.generatingMessage}>{GENERATION_MESSAGES[messageIndex]}</Text>
          <Text style={styles.generatingSub}>This can take up to a minute — real illustration takes a little care.</Text>
        </View>
      </View>
    );
  }

  // ---- RESULT ----
  if (step === 'result' && generatedUri) {
    return (
      <View style={[styles.creamRoot, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.creamCenter}>
          <Animated.View style={revealStyle}>
            <PetPortrait uri={generatedUri} size={230} stylize={false} />
          </Animated.View>
          <Text style={styles.creamEyebrow}>MEET YOUR FOCUS COMPANION</Text>
          <Text style={styles.resultTitle}>{petName.trim() || 'Your new companion'}</Text>
          <Text style={styles.generatingSub}>Illustrated from your photo — ready to join your focus sessions.</Text>
        </View>

        <View style={styles.creamActions}>
          <Pressable style={styles.creamPrimaryButton} onPress={() => void confirmUseCompanion()}>
            <Ionicons name="checkmark" size={20} color={cream.card} />
            <Text style={styles.creamPrimaryButtonText}>Use this companion</Text>
          </Pressable>
          <View style={styles.creamSecondaryRow}>
            <Pressable style={styles.creamSecondaryButton} onPress={() => void runGeneration()}>
              <Text style={styles.creamSecondaryButtonText}>Retry</Text>
            </Pressable>
            <Pressable style={styles.creamSecondaryButton} onPress={retakePhoto}>
              <Text style={styles.creamSecondaryButtonText}>Change photo</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  // ---- ERROR ----
  if (step === 'error' && error) {
    const copy = ERROR_COPY[error.code];
    return (
      <View style={[styles.creamRoot, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.creamCenter}>
          <View style={styles.errorIconRing}>
            <Ionicons name={copy.icon} size={30} color={cream.ink} />
          </View>
          <Text style={styles.resultTitle}>{copy.title}</Text>
          <Text style={styles.generatingSub}>{error.message}</Text>
        </View>

        <View style={styles.creamActions}>
          <Pressable style={styles.creamPrimaryButton} onPress={() => void runGeneration()}>
            <Ionicons name="refresh" size={18} color={cream.card} />
            <Text style={styles.creamPrimaryButtonText}>Try again</Text>
          </Pressable>
          <Pressable style={styles.creamSecondaryButtonWide} onPress={retakePhoto}>
            <Text style={styles.creamSecondaryButtonText}>Change photo</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ---- PREVIEW ----
  if (step === 'preview' && capturedUri) {
    return (
      <View style={[styles.creamRoot, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.creamHeader}>
          <Pressable accessibilityLabel="Retake photo" style={styles.creamHeaderButton} onPress={retakePhoto}>
            <Ionicons name="arrow-back" size={20} color={cream.ink} />
          </Pressable>
          <Text style={styles.creamHeaderTitle}>Photo preview</Text>
          <View style={styles.creamHeaderButton} />
        </View>

        <View style={styles.previewCard}>
          <PetPortrait uri={capturedUri} size={200} />
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            value={petName}
            onChangeText={setPetName}
            placeholder="Whiskers"
            placeholderTextColor="rgba(43, 32, 24, 0.35)"
            style={styles.input}
          />

          <Text style={styles.label}>Type</Text>
          <View style={styles.typeRow}>
            {(['cat', 'dog'] as PetType[]).map((type) => (
              <Pressable
                key={type}
                style={[styles.typeChip, petType === type && styles.typeChipActive]}
                onPress={() => {
                  HapticsManager.selection();
                  setPetType(type);
                }}
              >
                <Text style={[styles.typeChipText, petType === type && styles.typeChipTextActive]}>
                  {type === 'cat' ? '🐱 Cat' : '🐶 Dog'}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable style={styles.creamPrimaryButton} onPress={() => void runGeneration()}>
            <Ionicons name="sparkles" size={18} color={cream.card} />
            <Text style={styles.creamPrimaryButtonText}>Create companion</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ---- CAPTURE ----
  return (
    <View style={[styles.darkRoot, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
      <View style={styles.darkHeader}>
        <Pressable accessibilityLabel="Close camera" style={styles.darkHeaderButton} onPress={() => router.push('/')}>
          <Ionicons name="close" size={24} color="#f8ead7" />
        </Pressable>
        <Text style={styles.darkTitle}>Scan your pet</Text>
        <Pressable accessibilityLabel="Choose photo" style={styles.darkHeaderButton} onPress={() => void importPhoto()}>
          <Ionicons name="images" size={22} color="#f8ead7" />
        </Pressable>
      </View>

      <Text style={styles.darkInstruction}>Take a clear, well-lit photo of your pet&apos;s face and body.</Text>

      {!permission ? (
        <View style={styles.darkFallback}>
          <ActivityIndicator color={Colors.accent} />
        </View>
      ) : permission.granted ? (
        <View style={styles.viewport}>
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={cameraFacing}
            flash={flashOn ? 'on' : 'off'}
            onCameraReady={() => setCameraReady(true)}
          />
          <View style={styles.scrim} />
          <View style={styles.viewfinder}>
            <View style={styles.viewfinderCorner} />
          </View>
        </View>
      ) : (
        <View style={styles.darkFallback}>
          <Ionicons name="camera-outline" size={42} color={Colors.accent} />
          <Text style={styles.darkFallbackTitle}>Camera access needed</Text>
          <Text style={styles.darkFallbackBody}>Use the camera or choose a pet photo from your library.</Text>
          <Pressable style={styles.darkPrimaryButton} onPress={() => void requestPermission()}>
            <Text style={styles.darkPrimaryButtonText}>Allow camera</Text>
          </Pressable>
          <Pressable style={styles.darkSecondaryButton} onPress={() => void importPhoto()}>
            <Text style={styles.darkSecondaryButtonText}>Choose photo</Text>
          </Pressable>
        </View>
      )}

      {captureError ? <Text style={styles.errorText}>{captureError}</Text> : null}

      {permission?.granted ? (
        <View style={styles.controls}>
          <Pressable
            accessibilityLabel="Toggle flash"
            style={styles.roundButton}
            onPress={() => {
              HapticsManager.selection();
              setFlashOn((value) => !value);
            }}
          >
            <Ionicons name={flashOn ? 'flash' : 'flash-off'} size={22} color="#f8ead7" />
          </Pressable>

          <Pressable
            accessibilityLabel="Take photo"
            style={[styles.shutterButton, (!cameraReady || isProcessingPhoto) && styles.disabledControl]}
            onPress={() => void capturePhoto()}
            disabled={!cameraReady || isProcessingPhoto}
          >
            {isProcessingPhoto ? <ActivityIndicator color="#24130d" /> : <View style={styles.shutterInner} />}
          </Pressable>

          <Pressable
            accessibilityLabel="Switch camera"
            style={styles.roundButton}
            onPress={() => {
              HapticsManager.selection();
              setCameraFacing((value) => (value === 'back' ? 'front' : 'back'));
            }}
          >
            <Ionicons name="camera-reverse" size={22} color="#f8ead7" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // ---- dark (camera) surfaces ----
  darkRoot: {
    backgroundColor: Colors.background,
    flex: 1,
    paddingHorizontal: 16,
    gap: 12,
  },
  darkHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  darkHeaderButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 244, 223, 0.1)',
    borderColor: 'rgba(255, 244, 223, 0.22)',
    borderRadius: 8,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  darkTitle: {
    color: '#fff4df',
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 20,
  },
  darkInstruction: {
    color: 'rgba(255, 244, 223, 0.72)',
    fontFamily: 'Outfit_500Medium',
    fontSize: 14,
    textAlign: 'center',
  },
  viewport: {
    backgroundColor: '#0b1515',
    borderColor: 'rgba(255, 244, 223, 0.26)',
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    borderColor: 'rgba(255, 244, 223, 0.18)',
    borderWidth: 12,
  },
  viewfinder: {
    alignItems: 'center',
    borderColor: 'rgba(255, 244, 223, 0.78)',
    borderRadius: 8,
    borderWidth: 2,
    height: 250,
    justifyContent: 'center',
    left: '50%',
    marginLeft: -125,
    marginTop: -125,
    position: 'absolute',
    top: '50%',
    width: 250,
  },
  viewfinderCorner: {
    borderColor: Colors.accent,
    borderRadius: 8,
    borderWidth: 3,
    height: 96,
    width: 96,
  },
  darkFallback: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    gap: 14,
    justifyContent: 'center',
    padding: 24,
  },
  darkFallbackTitle: {
    color: '#fff4df',
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 22,
    textAlign: 'center',
  },
  darkFallbackBody: {
    color: '#d7b88f',
    fontFamily: 'Outfit_500Medium',
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
  },
  darkPrimaryButton: {
    alignItems: 'center',
    backgroundColor: Colors.accent,
    borderRadius: 8,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  darkPrimaryButtonText: {
    color: '#24130d',
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 16,
  },
  darkSecondaryButton: {
    alignItems: 'center',
    borderColor: Colors.border,
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  darkSecondaryButtonText: {
    color: '#f8ead7',
    fontFamily: 'Outfit_700Bold',
    fontSize: 16,
  },
  errorText: {
    color: '#ffd1ba',
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 14,
    textAlign: 'center',
  },
  controls: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  roundButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 244, 223, 0.12)',
    borderColor: 'rgba(255, 244, 223, 0.22)',
    borderRadius: 8,
    borderWidth: 1,
    height: 54,
    justifyContent: 'center',
    width: 54,
  },
  shutterButton: {
    alignItems: 'center',
    backgroundColor: Colors.accent,
    borderColor: '#fff4df',
    borderRadius: 8,
    borderWidth: 4,
    height: 74,
    justifyContent: 'center',
    width: 74,
  },
  shutterInner: {
    backgroundColor: '#24130d',
    borderRadius: 8,
    height: 42,
    width: 42,
  },
  disabledControl: {
    opacity: 0.52,
  },

  // ---- cream (creation ritual) surfaces ----
  creamRoot: {
    backgroundColor: cream.bg,
    flex: 1,
    paddingHorizontal: 20,
    gap: 16,
  },
  creamHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  creamHeaderButton: {
    alignItems: 'center',
    backgroundColor: cream.card,
    borderColor: cream.border,
    borderRadius: 8,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  creamHeaderTitle: {
    color: cream.ink,
    fontFamily: 'Outfit_700Bold',
    fontSize: 16,
  },
  previewCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.lg,
  },
  form: {
    gap: Spacing.sm,
  },
  label: {
    ...Typography.subhead,
    color: cream.inkSoft,
  },
  input: {
    backgroundColor: cream.card,
    borderColor: cream.border,
    borderRadius: Radius.md,
    borderWidth: 1,
    color: cream.ink,
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 16,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
  },
  typeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  typeChip: {
    borderColor: cream.border,
    borderRadius: Radius.full,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  typeChipActive: {
    backgroundColor: 'rgba(238, 185, 121, 0.28)',
    borderColor: Colors.accent,
  },
  typeChipText: {
    ...Typography.subhead,
    color: cream.inkSoft,
  },
  typeChipTextActive: {
    color: cream.ink,
    fontWeight: '700',
  },
  creamCenter: {
    alignItems: 'center',
    flex: 1,
    gap: 10,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  creamEyebrow: {
    color: cream.inkSoft,
    fontFamily: 'Outfit_700Bold',
    fontSize: 12,
    letterSpacing: 1.2,
    marginTop: 8,
  },
  resultTitle: {
    color: cream.ink,
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 26,
    textAlign: 'center',
  },
  generatingMessage: {
    color: cream.ink,
    fontFamily: 'Outfit_700Bold',
    fontSize: 19,
    textAlign: 'center',
  },
  generatingSub: {
    color: cream.inkSoft,
    fontFamily: 'Outfit_500Medium',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 280,
  },
  motifWrap: {
    alignItems: 'center',
    height: 84,
    justifyContent: 'center',
    width: 84,
  },
  motifRing: {
    borderColor: Colors.accent,
    borderRadius: 42,
    borderWidth: 2,
    height: 84,
    position: 'absolute',
    width: 84,
  },
  errorIconRing: {
    alignItems: 'center',
    backgroundColor: cream.card,
    borderColor: cream.border,
    borderRadius: 34,
    borderWidth: 1,
    height: 68,
    justifyContent: 'center',
    marginBottom: 6,
    width: 68,
  },
  creamActions: {
    gap: 10,
    paddingBottom: 4,
  },
  creamPrimaryButton: {
    alignItems: 'center',
    backgroundColor: cream.ink,
    borderRadius: Radius.full,
    flexDirection: 'row',
    gap: 10,
    height: 54,
    justifyContent: 'center',
  },
  creamPrimaryButtonText: {
    color: cream.card,
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 16,
  },
  creamSecondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  creamSecondaryButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderColor: cream.border,
    borderRadius: Radius.full,
    borderWidth: 1,
    flex: 1,
    height: 46,
    justifyContent: 'center',
  },
  creamSecondaryButtonWide: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderColor: cream.border,
    borderRadius: Radius.full,
    borderWidth: 1,
    height: 46,
    justifyContent: 'center',
  },
  creamSecondaryButtonText: {
    color: cream.ink,
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
  },
});
