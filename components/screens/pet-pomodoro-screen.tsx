import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer } from 'expo-audio';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { GardenCompanion, type TimerState } from '@/components/ui/garden-companion';
import { PetSelectorModal } from '@/components/ui/pet-selector-modal';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { usePetStore } from '@/stores/pet-store';
import { SOFA_STYLES } from '@/types/pet';
import { shadeColor } from '@/utils/color';
import { HapticsManager } from '@/utils/haptics';
import {
  DEFAULT_POMODORO_CONFIG,
  nextSession,
  sessionLabel,
  sessionMinutes,
  sessionPositionInCycle,
  type PomodoroConfig,
  type SessionKind,
} from '@/utils/pomodoro';

const AmbientLofiTrack = require('@/assets/audio/ambient-lofi.mp3');

const KEEP_AWAKE_TAG = 'pet-pomodoro-focus';
const SCENE_VIEWBOX_W = 320;
const SCENE_VIEWBOX_H = 440;
const GLITTER_DOTS = Array.from({ length: 16 }, (_, i) => ({
  x: 14 + ((i * 53) % 292),
  y: 274 + ((i * 37) % 150),
  r: 0.8 + ((i * 7) % 5) * 0.2,
  o: 0.18 + ((i * 3) % 5) * 0.07,
}));

// The two flower bushes in the scene below (cx 44/276, cy 368/382 in the
// 320x440 viewBox), expressed as ratios so GardenCompanion can walk the pet
// to them regardless of the rendered scene's actual pixel size.
const GARDEN_POINTS_OF_INTEREST = [
  { xRatio: 44 / SCENE_VIEWBOX_W, yRatio: 368 / SCENE_VIEWBOX_H },
  { xRatio: 276 / SCENE_VIEWBOX_W, yRatio: 382 / SCENE_VIEWBOX_H },
];

const DURATION_STEP = 5;
const LONG_BREAK_STEP = 5;
const CYCLE_STEP = 1;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function formatRemaining(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function clampMinutes(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function DustMote({ delay, originX, originY, scale }: { delay: number; originX: number; originY: number; scale: number }) {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    translateY.value = withDelay(
      delay,
      withRepeat(withTiming(-30, { duration: 3200, easing: Easing.out(Easing.quad) }), -1, false),
    );
    opacity.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(0.75, { duration: 700 }),
          withTiming(0.5, { duration: 1600 }),
          withTiming(0, { duration: 900 }),
        ),
        -1,
        false,
      ),
    );
  }, [delay, translateY, opacity]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }, { scale }],
    opacity: opacity.value,
    left: originX,
    top: originY,
  }));

  return <Animated.View pointerEvents="none" style={[styles.dustMote, style]} />;
}

export function PetPomodoroScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { activePet, pets, setActivePetId, recordCompletedSession } = usePetStore();

  // "sofaStyle" now drives the garden's mood/time-of-day rather than indoor
  // furniture — reusing the exact same unlock system and theme config so the
  // Collection tab's progression logic doesn't need to change, only what the
  // colors render as.
  const gardenTheme = useMemo(() => {
    const config = SOFA_STYLES.find((s) => s.id === activePet?.sofaStyle) ?? SOFA_STYLES[0];
    return {
      skyTop: shadeColor(config.primaryColor, 34),
      skyBottom: shadeColor(config.primaryColor, 6),
      sunGlow: config.accentColor,
      hills: shadeColor(config.primaryColor, -8),
    };
  }, [activePet?.sofaStyle]);

  const [pomodoroConfig, setPomodoroConfig] = useState<PomodoroConfig>(DEFAULT_POMODORO_CONFIG);
  const [sessionKind, setSessionKind] = useState<SessionKind>('focus');
  const [completedFocusCount, setCompletedFocusCount] = useState(0);
  const [remaining, setRemaining] = useState(DEFAULT_POMODORO_CONFIG.focusMinutes * 60);
  const [runState, setRunState] = useState<'idle' | 'running' | 'paused'>('idle');
  const [justCompleted, setJustCompleted] = useState(false);
  const [isPetModalOpen, setIsPetModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [sceneSize, setSceneSize] = useState({ width: 0, height: 0 });

  const endAtRef = useRef<number | null>(null);
  const keepAwakeActive = useRef(false);

  const glowPulse = useSharedValue(0.5);
  const sceneDrift = useSharedValue(0);
  const colonOpacity = useSharedValue(1);

  const player = useAudioPlayer(AmbientLofiTrack);

  const totalSeconds = sessionMinutes(sessionKind, pomodoroConfig) * 60;
  const progress = useMemo(() => {
    if (totalSeconds <= 0) return 0;
    return Math.min(1, Math.max(0, 1 - remaining / totalSeconds));
  }, [remaining, totalSeconds]);

  useEffect(() => {
    glowPulse.value = withRepeat(
      withSequence(
        withTiming(0.85, { duration: 2600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.5, { duration: 2600, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    );
    sceneDrift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 12000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 12000, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
    );
  }, [glowPulse, sceneDrift]);

  useEffect(() => {
    if (runState === 'running') {
      colonOpacity.value = withRepeat(
        withSequence(
          withTiming(0.2, { duration: 500, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 500, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
      );
      void activateKeepAwakeAsync(KEEP_AWAKE_TAG);
      keepAwakeActive.current = true;
    } else {
      colonOpacity.value = withTiming(1, { duration: 250 });
      if (keepAwakeActive.current) {
        void deactivateKeepAwake(KEEP_AWAKE_TAG);
        keepAwakeActive.current = false;
      }
    }

    return () => {
      if (keepAwakeActive.current) {
        void deactivateKeepAwake(KEEP_AWAKE_TAG);
        keepAwakeActive.current = false;
      }
    };
  }, [colonOpacity, runState]);

  const advance = useCallback(
    (countsAsCompleted: boolean) => {
      if (sessionKind === 'focus' && countsAsCompleted) {
        void recordCompletedSession(pomodoroConfig.focusMinutes);
      }
      const next = nextSession(sessionKind, completedFocusCount, pomodoroConfig, countsAsCompleted);
      setSessionKind(next.kind);
      setCompletedFocusCount(next.completedFocusCount);
      setRemaining(sessionMinutes(next.kind, pomodoroConfig) * 60);
      endAtRef.current = null;
      setRunState('idle');
      setJustCompleted(countsAsCompleted);
    },
    [sessionKind, completedFocusCount, pomodoroConfig, recordCompletedSession],
  );

  const checkTick = useCallback(() => {
    if (endAtRef.current == null) return;
    const secondsLeft = Math.max(0, Math.round((endAtRef.current - Date.now()) / 1000));
    setRemaining(secondsLeft);
    if (secondsLeft <= 0) {
      HapticsManager.success();
      advance(true);
    }
  }, [advance]);

  // Timestamp-based countdown: always derives remaining time from a fixed end
  // timestamp rather than counting interval callbacks, so it stays accurate
  // through re-renders, animation load, and any missed ticks — the interval
  // is just a polling cadence, not the source of truth.
  useEffect(() => {
    if (runState !== 'running') return;
    checkTick();
    const interval = setInterval(checkTick, 500);
    return () => clearInterval(interval);
  }, [runState, checkTick]);

  // Recompute immediately on foreground return (rather than waiting up to
  // 500ms for the next tick), and catch a completion that happened entirely
  // while backgrounded.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') checkTick();
    });
    return () => subscription.remove();
  }, [checkTick]);

  // Ambient lofi track: loop while this tab is focused, respect the mute toggle.
  useEffect(() => {
    player.loop = true;
  }, [player]);

  useFocusEffect(
    useCallback(() => {
      try {
        if (!isMuted) player.play();
      } catch {
        // Placeholder/invalid audio asset — ignore until a real track is provided.
      }
      return () => {
        try {
          player.pause();
        } catch {
          // no-op
        }
      };
    }, [player, isMuted]),
  );

  const toggleMute = () => {
    HapticsManager.selection();
    setIsMuted((value) => {
      const next = !value;
      try {
        player.muted = next;
        if (next) player.pause();
        else player.play();
      } catch {
        // no-op
      }
      return next;
    });
  };

  const startSession = () => {
    HapticsManager.medium();
    endAtRef.current = Date.now() + remaining * 1000;
    setRunState('running');
    setJustCompleted(false);
  };

  const pauseSession = () => {
    HapticsManager.light();
    checkTick();
    endAtRef.current = null;
    setRunState('paused');
  };

  const resumeSession = () => {
    HapticsManager.medium();
    endAtRef.current = Date.now() + remaining * 1000;
    setRunState('running');
  };

  const stopSession = () => {
    HapticsManager.heavy();
    endAtRef.current = null;
    setRunState('idle');
    setRemaining(totalSeconds);
    setJustCompleted(false);
  };

  const skipSession = () => {
    HapticsManager.selection();
    advance(false);
  };

  const cyclePet = (direction: 1 | -1) => {
    if (pets.length < 2) return;
    HapticsManager.selection();
    const currentIndex = pets.findIndex((p) => p.id === activePet?.id);
    const nextIndex = (currentIndex + direction + pets.length) % pets.length;
    void setActivePetId(pets[nextIndex].id);
  };

  const onSceneLayout = (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setSceneSize({ width, height: width * (SCENE_VIEWBOX_H / SCENE_VIEWBOX_W) });
  };

  const scale = sceneSize.width > 0 ? sceneSize.width / SCENE_VIEWBOX_W : 0;
  const toPx = (x: number, y: number) => ({ left: x * scale, top: y * scale });

  const sceneDriftStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.02 * sceneDrift.value }],
  }));

  const glowAnimatedProps = useAnimatedProps(() => ({
    opacity: glowPulse.value,
  }));

  const colonStyle = useAnimatedStyle(() => ({ opacity: colonOpacity.value }));

  const time = formatRemaining(remaining);
  const [minutesText, secondsText] = time.split(':');

  const timerState: TimerState = justCompleted ? 'complete' : runState === 'paused' ? 'paused' : runState === 'running' ? 'running' : 'idle';

  const sessionEyebrow =
    sessionKind === 'focus'
      ? `FOCUS · Session ${sessionPositionInCycle(completedFocusCount, pomodoroConfig)} of ${pomodoroConfig.sessionsUntilLongBreak}`
      : sessionLabel(sessionKind).toUpperCase();

  if (!activePet) {
    return (
      <View style={styles.root}>
        <LinearGradient
          colors={[Colors.gradientStart, Colors.gradientMid, '#b9825c', '#f1bd79']}
          locations={[0, 0.44, 0.78, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.emptyState, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <Ionicons name="paw-outline" size={40} color="#f8ead7" />
          <Text style={styles.emptyStateTitle}>Scan a pet to start focusing</Text>
          <Text style={styles.emptyStateBody}>Your focus companion appears here once you create one.</Text>
          <Pressable style={styles.emptyStateCta} onPress={() => router.push('/scan')}>
            <Ionicons name="camera" size={18} color="#24130d" />
            <Text style={styles.emptyStateCtaText}>Scan your pet</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={[Colors.gradientStart, Colors.gradientMid, '#b9825c', '#f1bd79']}
        locations={[0, 0.44, 0.78, 1]}
        style={StyleSheet.absoluteFill}
      />

      <ScrollView
        style={styles.scrollFlex}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <View style={styles.petSwitchGroup}>
            {pets.length > 1 && (
              <Pressable accessibilityLabel="Previous companion" style={styles.cycleBtn} onPress={() => cyclePet(-1)}>
                <Ionicons name="chevron-back" size={16} color="#f8ead7" />
              </Pressable>
            )}
            <Pressable
              accessibilityLabel="Switch pet"
              style={styles.petSwitchBtn}
              onPress={() => {
                HapticsManager.selection();
                setIsPetModalOpen(true);
              }}
            >
              <Image source={{ uri: activePet.imageUri }} style={styles.petSwitchThumb} contentFit="cover" />
            </Pressable>
            {pets.length > 1 && (
              <Pressable accessibilityLabel="Next companion" style={styles.cycleBtn} onPress={() => cyclePet(1)}>
                <Ionicons name="chevron-forward" size={16} color="#f8ead7" />
              </Pressable>
            )}
          </View>

          <View style={styles.topBarRight}>
            <Pressable accessibilityLabel="Toggle ambient sounds" style={styles.ambientPill} onPress={toggleMute}>
              <Ionicons name={isMuted ? 'volume-mute' : 'musical-notes'} size={14} color="#f8ead7" />
              {!isMuted && (
                <View style={styles.eqBars}>
                  <Animated.View style={[styles.eqBar, colonStyle]} />
                  <View style={styles.eqBar} />
                  <Animated.View style={[styles.eqBar, colonStyle]} />
                </View>
              )}
            </Pressable>
            <Pressable
              accessibilityLabel="Session settings"
              style={styles.settingsBtn}
              onPress={() => {
                HapticsManager.selection();
                setIsSettingsOpen(true);
              }}
            >
              <Ionicons name="settings-outline" size={16} color="#f8ead7" />
            </Pressable>
          </View>
        </View>

        <Text style={styles.sessionEyebrow}>{sessionEyebrow}</Text>

        <View style={styles.timeRow}>
          <Text style={styles.digit}>{minutesText}</Text>
          <Animated.Text style={[styles.digit, styles.colon, colonStyle]}>:</Animated.Text>
          <Text style={styles.digit}>{secondsText}</Text>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>

        <Animated.View style={[styles.sceneFrame, sceneDriftStyle]} onLayout={onSceneLayout}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${SCENE_VIEWBOX_W} ${SCENE_VIEWBOX_H}`}>
            <Defs>
              <SvgLinearGradient id="skyGrad" x1="0%" y1="0%" x2="20%" y2="100%">
                <Stop offset="0%" stopColor={gardenTheme.skyTop} stopOpacity={1} />
                <Stop offset="100%" stopColor={gardenTheme.skyBottom} stopOpacity={1} />
              </SvgLinearGradient>
              <RadialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={gardenTheme.sunGlow} stopOpacity={0.85} />
                <Stop offset="100%" stopColor={gardenTheme.sunGlow} stopOpacity={0} />
              </RadialGradient>
            </Defs>

            {/* Sky */}
            <Rect x={0} y={0} width={SCENE_VIEWBOX_W} height={252} fill="url(#skyGrad)" />

            {/* Sun / moon, glowing gently */}
            <AnimatedCircle cx={236} cy={78} r={44} fill="url(#sunGlow)" animatedProps={glowAnimatedProps} />
            <Circle cx={236} cy={78} r={17} fill="#fff3d6" stroke="#2b2018" strokeWidth={1.4} opacity={0.95} />

            {/* Soft clouds */}
            <Ellipse cx={64} cy={54} rx={26} ry={9} fill="#fff8ea" opacity={0.55} />
            <Ellipse cx={88} cy={48} rx={18} ry={7} fill="#fff8ea" opacity={0.5} />

            {/* Distant rolling hills */}
            <Path
              d="M0,248 Q40,222 82,238 T164,232 T246,240 T320,224 L320,252 L0,252 Z"
              fill={gardenTheme.hills}
              opacity={0.4}
            />

            {/* Grass */}
            <Rect x={0} y={248} width={SCENE_VIEWBOX_W} height={SCENE_VIEWBOX_H - 248} fill="#79ab5c" />
            <Line x1={0} y1={250} x2={SCENE_VIEWBOX_W} y2={250} stroke="#5c8a45" strokeWidth={3} />
            {GLITTER_DOTS.map((dot, i) => (
              <Circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill="#e9f0c9" opacity={dot.o} />
            ))}

            {/* Winding garden path */}
            <G opacity={0.9}>
              {[
                { cx: 168, cy: 424, rx: 17, ry: 8 },
                { cx: 154, cy: 400, rx: 14, ry: 7 },
                { cx: 172, cy: 378, rx: 13, ry: 6.5 },
                { cx: 156, cy: 356, rx: 11, ry: 5.5 },
              ].map((stone, i) => (
                <Ellipse key={i} cx={stone.cx} cy={stone.cy} rx={stone.rx} ry={stone.ry} fill="#d9b784" stroke="#8a6b3f" strokeWidth={1.6} />
              ))}
            </G>

            {/* Flower bushes flanking the garden */}
            <G>
              <Ellipse cx={44} cy={368} rx={26} ry={18} fill="#5b8a4c" stroke="#345c2d" strokeWidth={1.8} />
              {[
                { cx: 34, cy: 356, c: '#f28fb0' },
                { cx: 50, cy: 350, c: '#f4c95d' },
                { cx: 58, cy: 364, c: '#f28fb0' },
              ].map((flower, i) => (
                <Circle key={i} cx={flower.cx} cy={flower.cy} r={4.4} fill={flower.c} stroke="#2b2018" strokeWidth={0.9} />
              ))}
            </G>
            <G>
              <Ellipse cx={276} cy={382} rx={30} ry={20} fill="#4c7a44" stroke="#2d4c26" strokeWidth={1.8} />
              {[
                { cx: 264, cy: 368, c: '#f4c95d' },
                { cx: 282, cy: 362, c: '#f28fb0' },
                { cx: 292, cy: 376, c: '#f4c95d' },
              ].map((flower, i) => (
                <Circle key={i} cx={flower.cx} cy={flower.cy} r={4.6} fill={flower.c} stroke="#2b2018" strokeWidth={0.9} />
              ))}
            </G>
          </Svg>

          {sceneSize.width > 0 && (
            <>
              <GardenCompanion
                uri={activePet.imageUri}
                isAiGenerated={activePet.isAiGenerated}
                species={activePet.type}
                petId={activePet.id}
                sceneWidth={sceneSize.width}
                sceneHeight={sceneSize.height}
                portraitSize={sceneSize.width * 0.3}
                timerState={timerState}
                pointsOfInterest={GARDEN_POINTS_OF_INTEREST}
              />

              {(timerState === 'running' || timerState === 'complete') && (
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <DustMote delay={0} originX={toPx(50, 350).left} originY={toPx(50, 350).top} scale={0.9} />
                  <DustMote delay={1200} originX={toPx(280, 365).left} originY={toPx(280, 365).top} scale={1.1} />
                  <DustMote delay={2400} originX={toPx(160, 340).left} originY={toPx(160, 340).top} scale={0.8} />
                </View>
              )}
            </>
          )}
        </Animated.View>

        <View style={styles.footer}>
          {runState === 'idle' && (
            <Pressable style={styles.startButton} onPress={startSession}>
              <Ionicons name="play" size={20} color="#24130d" />
              <Text style={styles.startButtonText}>Start {sessionLabel(sessionKind)}</Text>
            </Pressable>
          )}

          {runState !== 'idle' && (
            <View style={styles.runningControls}>
              <Pressable
                style={styles.startButton}
                onPress={runState === 'running' ? pauseSession : resumeSession}
              >
                <Ionicons name={runState === 'running' ? 'pause' : 'play'} size={20} color="#24130d" />
                <Text style={styles.startButtonText}>{runState === 'running' ? 'Pause' : 'Resume'}</Text>
              </Pressable>
              <Pressable accessibilityLabel="Stop session" style={styles.iconButton} onPress={stopSession}>
                <Ionicons name="stop" size={18} color="#f8ead7" />
              </Pressable>
            </View>
          )}

          <Pressable style={styles.skipLink} onPress={skipSession}>
            <Text style={styles.skipLinkText}>Skip to {sessionKind === 'focus' ? 'break' : 'focus'}</Text>
            <Ionicons name="play-skip-forward" size={13} color="rgba(255, 244, 223, 0.72)" />
          </Pressable>
        </View>
      </ScrollView>

      <PetSelectorModal visible={isPetModalOpen} onClose={() => setIsPetModalOpen(false)} />

      <SessionSettingsModal
        visible={isSettingsOpen}
        config={pomodoroConfig}
        onClose={() => setIsSettingsOpen(false)}
        onChange={(next) => {
          setPomodoroConfig(next);
          if (runState === 'idle') {
            setRemaining(sessionMinutes(sessionKind, next) * 60);
          }
        }}
      />
    </View>
  );
}

function SessionSettingsModal({
  visible,
  config,
  onClose,
  onChange,
}: {
  visible: boolean;
  config: PomodoroConfig;
  onClose: () => void;
  onChange: (config: PomodoroConfig) => void;
}) {
  const rows: { key: keyof PomodoroConfig; label: string; step: number; min: number; max: number; unit: string }[] = [
    { key: 'focusMinutes', label: 'Focus', step: DURATION_STEP, min: 5, max: 90, unit: 'min' },
    { key: 'shortBreakMinutes', label: 'Short Break', step: DURATION_STEP, min: 5, max: 30, unit: 'min' },
    { key: 'longBreakMinutes', label: 'Long Break', step: LONG_BREAK_STEP, min: 5, max: 60, unit: 'min' },
    { key: 'sessionsUntilLongBreak', label: 'Sessions per cycle', step: CYCLE_STEP, min: 2, max: 8, unit: '' },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.settingsOverlay}>
        <View style={styles.settingsSheet}>
          <View style={styles.settingsHeader}>
            <Text style={styles.settingsTitle}>Session lengths</Text>
            <Pressable accessibilityLabel="Close" style={styles.iconButton} onPress={onClose}>
              <Ionicons name="close" size={20} color="#f8ead7" />
            </Pressable>
          </View>

          {rows.map((row) => (
            <View key={row.key} style={styles.settingsRow}>
              <Text style={styles.settingsRowLabel}>{row.label}</Text>
              <View style={styles.stepper}>
                <Pressable
                  style={styles.stepperBtn}
                  onPress={() => {
                    HapticsManager.selection();
                    onChange({ ...config, [row.key]: clampMinutes(config[row.key] - row.step, row.min, row.max) });
                  }}
                >
                  <Ionicons name="remove" size={16} color="#f8ead7" />
                </Pressable>
                <Text style={styles.stepperValue}>
                  {config[row.key]}
                  {row.unit}
                </Text>
                <Pressable
                  style={styles.stepperBtn}
                  onPress={() => {
                    HapticsManager.selection();
                    onChange({ ...config, [row.key]: clampMinutes(config[row.key] + row.step, row.min, row.max) });
                  }}
                >
                  <Ionicons name="add" size={16} color="#f8ead7" />
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollFlex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 18,
    gap: 10,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
  },
  emptyStateTitle: {
    color: '#fff4df',
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 22,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  emptyStateBody: {
    color: 'rgba(255, 244, 223, 0.75)',
    fontFamily: 'Outfit_500Medium',
    fontSize: 15,
    textAlign: 'center',
  },
  emptyStateCta: {
    alignItems: 'center',
    backgroundColor: '#eeb979',
    borderRadius: Radius.full,
    flexDirection: 'row',
    gap: 8,
    height: 52,
    justifyContent: 'center',
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  emptyStateCtaText: {
    color: '#24130d',
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 16,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  petSwitchGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  petSwitchBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 244, 223, 0.4)',
  },
  petSwitchThumb: {
    width: '100%',
    height: '100%',
  },
  cycleBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20, 43, 44, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 244, 223, 0.28)',
  },
  ambientPill: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(20, 43, 44, 0.55)',
    borderColor: 'rgba(255, 244, 223, 0.28)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  settingsBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20, 43, 44, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 244, 223, 0.28)',
  },
  eqBars: {
    flexDirection: 'row',
    gap: 2,
  },
  eqBar: {
    width: 2,
    height: 9,
    borderRadius: 1,
    backgroundColor: '#eeb979',
  },
  sessionEyebrow: {
    color: '#eeb979',
    fontFamily: 'Outfit_700Bold',
    fontSize: 13,
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  timeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  digit: {
    color: '#fff4df',
    fontFamily: 'SpaceMono_700Bold',
    fontSize: 56,
    lineHeight: 62,
  },
  colon: {
    marginHorizontal: 2,
    marginTop: -4,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 244, 223, 0.16)',
    overflow: 'hidden',
    marginHorizontal: 40,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#eeb979',
  },
  sceneFrame: {
    aspectRatio: SCENE_VIEWBOX_W / SCENE_VIEWBOX_H,
    alignSelf: 'center',
    width: '100%',
    borderRadius: 26,
    borderWidth: 2,
    borderColor: 'rgba(255, 244, 223, 0.34)',
    overflow: 'hidden',
    position: 'relative',
  },
  dustMote: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#fff6df',
  },
  footer: {
    paddingTop: 4,
    gap: 10,
    alignItems: 'center',
  },
  runningControls: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  startButton: {
    alignItems: 'center',
    backgroundColor: '#eeb979',
    borderRadius: 999,
    flexDirection: 'row',
    flex: 1,
    gap: 10,
    height: 56,
    justifyContent: 'center',
  },
  startButtonText: {
    color: '#24130d',
    fontFamily: 'Outfit_800ExtraBold',
    fontSize: 17,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 56,
    height: 56,
    borderRadius: 999,
    backgroundColor: 'rgba(20, 43, 44, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 244, 223, 0.28)',
  },
  skipLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  skipLinkText: {
    color: 'rgba(255, 244, 223, 0.72)',
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 13,
  },
  settingsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  settingsSheet: {
    backgroundColor: '#1f2a25',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255, 244, 223, 0.16)',
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  settingsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsTitle: {
    ...Typography.title2,
    color: Colors.text,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsRowLabel: {
    ...Typography.body,
    color: Colors.text,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepperBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 244, 223, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 244, 223, 0.22)',
  },
  stepperValue: {
    color: Colors.text,
    fontFamily: 'SpaceMono_700Bold',
    fontSize: 15,
    minWidth: 48,
    textAlign: 'center',
  },
});
