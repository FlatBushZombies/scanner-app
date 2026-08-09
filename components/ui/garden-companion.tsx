import React, { useEffect, useRef, useState } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { PetPortrait } from '@/components/ui/pet-portrait';
import type { PetType } from '@/types/pet';
import {
  derivePersonality,
  getSpeciesProfile,
  nextBeatDelayMs,
  pickNextState,
  type BehaviorMode,
  type BehaviorState,
} from '@/utils/pet-behavior';

export type TimerState = 'idle' | 'running' | 'paused' | 'complete';

export interface PointOfInterest {
  /** 0-1, fraction of scene width/height — resolution-independent. */
  xRatio: number;
  yRatio: number;
}

interface GardenCompanionProps {
  uri: string;
  /** False (default) applies the illustrated-photo stylization; pass true when uri is already real AI-generated character art. */
  isAiGenerated?: boolean;
  /** Drives species-aware behavior (walk style, grooming, etc). */
  species: PetType;
  /** Stable id used to derive a consistent personality for this pet. */
  petId: string;
  sceneWidth: number;
  sceneHeight: number;
  portraitSize: number;
  timerState: TimerState;
  pointsOfInterest?: PointOfInterest[];
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function modeFromTimerState(timerState: TimerState): BehaviorMode {
  if (timerState === 'paused') return 'paused';
  if (timerState === 'complete') return 'celebrate';
  if (timerState === 'running') return 'active';
  return 'settled';
}

/**
 * Drives the pet's position, pose, and behavior state within the garden as a
 * small JS-timer state machine (not a worklet loop) — the planner in
 * utils/pet-behavior.ts decides WHAT happens next (species + personality +
 * timer-mode aware, genuinely randomized so it doesn't visibly repeat); this
 * component only decides HOW each beat is animated, via layered whole-image
 * transform choreography (position, tilt, squash/stretch, vertical bob).
 *
 * Why not per-limb rigging: the AI provider (Gemini image editing) returns one
 * flat illustration, not separate head/leg/tail layers or a segmentation mask.
 * Real independent-limb animation would require a dedicated segmentation/rigging
 * model this project doesn't have access to — faking limb boundaries with blind
 * geometric crops would produce exactly the "dissected puppet" look this is
 * meant to avoid. This is the richest honest alternative: one coherent image,
 * choreographed like a believable animal rather than a floating sticker.
 */
export function GardenCompanion({
  uri,
  isAiGenerated = false,
  species,
  petId,
  sceneWidth,
  sceneHeight,
  portraitSize,
  timerState,
  pointsOfInterest = [],
}: GardenCompanionProps) {
  const bounds = useRef({ minX: 0, maxX: 0, minY: 0, maxY: 0, homeX: 0, homeY: 0 });
  const hasPosition = useRef(false);
  const personality = useRef(derivePersonality(petId)).current;
  const speciesProfile = getSpeciesProfile(species);

  const [breathingActive, setBreathingActive] = useState(true);
  const [eyesClosed, setEyesClosed] = useState(false);

  const posX = useSharedValue(0);
  const posY = useSharedValue(0);
  const tilt = useSharedValue(0);
  const stepBob = useSharedValue(0);
  const squashY = useSharedValue(1);
  const squashX = useSharedValue(1);
  const hop = useSharedValue(0);

  useEffect(() => {
    if (sceneWidth <= 0 || sceneHeight <= 0) return;

    const minX = sceneWidth * 0.1;
    const maxX = sceneWidth * 0.66 - portraitSize * 0.1;
    const minY = sceneHeight * 0.56;
    const maxY = sceneHeight * 0.8 - portraitSize * 0.1;
    const homeX = (minX + maxX) / 2;
    const homeY = (minY + maxY) / 2;
    bounds.current = { minX, maxX, minY, maxY, homeX, homeY };

    if (!hasPosition.current) {
      posX.value = homeX;
      posY.value = homeY;
      hasPosition.current = true;
    }
  }, [sceneWidth, sceneHeight, portraitSize, posX, posY]);

  useEffect(() => {
    if (sceneWidth <= 0 || sceneHeight <= 0 || !hasPosition.current) return;

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout>;
    let previousState: BehaviorState = 'idle';
    let lastActiveBeatAt = Date.now();
    let celebratePlayed = false;

    const mode = modeFromTimerState(timerState);

    const poiTargets = pointsOfInterest.map((poi) => ({
      x: clamp(poi.xRatio * sceneWidth, portraitSize * 0.2, sceneWidth - portraitSize * 0.2),
      y: clamp(poi.yRatio * sceneHeight, portraitSize * 0.2, sceneHeight - portraitSize * 0.2),
    }));

    const settle = () => {
      tilt.value = withTiming(0, { duration: 400 });
      stepBob.value = withTiming(0, { duration: 300 });
      hop.value = withTiming(0, { duration: 300 });
      squashY.value = withTiming(0.92, { duration: 500, easing: Easing.out(Easing.quad) });
      squashX.value = withTiming(1.05, { duration: 500, easing: Easing.out(Easing.quad) });
    };

    const standUp = () => {
      squashY.value = withTiming(1, { duration: 400 });
      squashX.value = withTiming(1, { duration: 400 });
    };

    const returnToNeutral = (duration = 400) => {
      tilt.value = withTiming(0, { duration });
      stepBob.value = withTiming(0, { duration });
      hop.value = withTiming(0, { duration });
      standUp();
    };

    const walkTo = (tx: number, ty: number, onArrive: () => void) => {
      const dx = tx - posX.value;
      const dy = ty - posY.value;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const duration = clamp(distance * 9, 700, 2600);
      const angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);

      standUp();
      tilt.value = withTiming(clamp(angleDeg * 0.05, -9, 9), { duration: 300 });

      if (speciesProfile.walkStyle === 'hop') {
        // Discrete hop arcs rather than a continuous bob — 2-4 pulses across the trip.
        const hops = Math.max(2, Math.min(4, Math.round(duration / 550)));
        const sequence = [];
        for (let i = 0; i < hops; i++) {
          sequence.push(withTiming(-10, { duration: 160, easing: Easing.out(Easing.quad) }));
          sequence.push(withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) }));
        }
        hop.value = withSequence(...sequence);
      } else {
        const amplitude = speciesProfile.walkStyle === 'bounce' ? -5 : -3;
        const phaseMs = speciesProfile.walkStyle === 'bounce' ? 170 : 210;
        stepBob.value = withRepeat(
          withSequence(
            withTiming(amplitude, { duration: phaseMs, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: phaseMs, easing: Easing.in(Easing.quad) }),
          ),
          Math.max(1, Math.round(duration / (phaseMs * 2))),
          true,
        );
      }

      posX.value = withTiming(tx, { duration, easing: Easing.inOut(Easing.quad) });
      posY.value = withTiming(ty, { duration, easing: Easing.inOut(Easing.quad) });

      timeoutId = setTimeout(() => {
        if (!cancelled) onArrive();
      }, duration);
    };

    /** Runs one behavior beat, then calls `onDone` once it's visually settled. */
    const playState = (state: BehaviorState, onDone: () => void) => {
      setEyesClosed(state === 'sleep');
      setBreathingActive(state !== 'sleep');

      switch (state) {
        case 'idle': {
          returnToNeutral(500);
          timeoutId = setTimeout(onDone, 500);
          return;
        }
        case 'look': {
          tilt.value = withSequence(
            withTiming(7, { duration: 420, easing: Easing.inOut(Easing.sin) }),
            withTiming(-7, { duration: 640, easing: Easing.inOut(Easing.sin) }),
            withTiming(0, { duration: 420, easing: Easing.inOut(Easing.sin) }),
          );
          timeoutId = setTimeout(onDone, 1500);
          return;
        }
        case 'shift': {
          const nudge = Math.random() < 0.5 ? -4 : 4;
          squashY.value = withSequence(
            withTiming(0.97, { duration: 350, easing: Easing.inOut(Easing.quad) }),
            withTiming(1, { duration: 350, easing: Easing.inOut(Easing.quad) }),
          );
          squashX.value = withSequence(
            withTiming(1.03, { duration: 350, easing: Easing.inOut(Easing.quad) }),
            withTiming(1, { duration: 350, easing: Easing.inOut(Easing.quad) }),
          );
          posX.value = withSequence(
            withTiming(posX.value + nudge, { duration: 350, easing: Easing.inOut(Easing.quad) }),
            withTiming(posX.value, { duration: 350, easing: Easing.inOut(Easing.quad) }),
          );
          timeoutId = setTimeout(onDone, 900);
          return;
        }
        case 'curious': {
          const lift = -4 - speciesProfile.motionIntensity * 4;
          hop.value = withSequence(withTiming(lift, { duration: 280 }), withTiming(0, { duration: 420 }));
          squashY.value = withSequence(withTiming(1.05, { duration: 280 }), withTiming(1, { duration: 420 }));
          squashX.value = withSequence(withTiming(0.97, { duration: 280 }), withTiming(1, { duration: 420 }));
          tilt.value = withSequence(
            withTiming(Math.random() < 0.5 ? -6 : 6, { duration: 280 }),
            withTiming(0, { duration: 500 }),
          );
          timeoutId = setTimeout(onDone, 1200);
          return;
        }
        case 'groom': {
          tilt.value = withSequence(
            withTiming(-10, { duration: 260, easing: Easing.out(Easing.quad) }),
            withTiming(-3, { duration: 180 }),
            withTiming(-10, { duration: 220, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 320 }),
          );
          hop.value = withSequence(
            withTiming(4, { duration: 260 }),
            withTiming(1, { duration: 180 }),
            withTiming(4, { duration: 220 }),
            withTiming(0, { duration: 320 }),
          );
          timeoutId = setTimeout(onDone, 1300);
          return;
        }
        case 'walk': {
          const target = poiTargets.length > 0 && Math.random() < 0.35
            ? poiTargets[Math.floor(Math.random() * poiTargets.length)]
            : {
                x: bounds.current.minX + Math.random() * (bounds.current.maxX - bounds.current.minX),
                y: bounds.current.minY + Math.random() * (bounds.current.maxY - bounds.current.minY),
              };

          walkTo(target.x, target.y, () => {
            returnToNeutral(250);
            const shouldSit = Math.random() < 0.4;
            if (shouldSit) settle();
            timeoutId = setTimeout(() => {
              if (shouldSit) standUp();
              onDone();
            }, 500);
          });
          return;
        }
        case 'interact': {
          if (poiTargets.length === 0) {
            // No environment target available — fall back to an in-place investigate beat.
            hop.value = withSequence(withTiming(3, { duration: 300 }), withTiming(0, { duration: 500 }));
            tilt.value = withSequence(withTiming(-5, { duration: 300 }), withTiming(0, { duration: 700 }));
            timeoutId = setTimeout(onDone, 1000);
            return;
          }
          const target = poiTargets[Math.floor(Math.random() * poiTargets.length)];
          walkTo(target.x, target.y, () => {
            returnToNeutral(250);
            hop.value = withSequence(withTiming(4, { duration: 300 }), withTiming(0, { duration: 900 }));
            tilt.value = withSequence(withTiming(-6, { duration: 300 }), withTiming(0, { duration: 900 }));
            timeoutId = setTimeout(onDone, 1200);
          });
          return;
        }
        case 'rest': {
          settle();
          timeoutId = setTimeout(onDone, 500);
          return;
        }
        case 'sleep': {
          settle();
          timeoutId = setTimeout(onDone, 600);
          return;
        }
        case 'celebrate': {
          hop.value = withSequence(
            withTiming(-16, { duration: 260, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 320, easing: Easing.bounce }),
            withTiming(-8, { duration: 220, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 280, easing: Easing.bounce }),
          );
          tilt.value = withSequence(
            withTiming(-6, { duration: 200 }),
            withTiming(6, { duration: 260 }),
            withTiming(0, { duration: 220 }),
          );
          timeoutId = setTimeout(onDone, 1400);
          return;
        }
        default: {
          timeoutId = setTimeout(onDone, 500);
        }
      }
    };

    const runBeat = () => {
      if (cancelled) return;

      let state: BehaviorState;
      if (mode === 'celebrate' && !celebratePlayed) {
        state = 'celebrate';
        celebratePlayed = true;
      } else {
        state = pickNextState({
          mode: mode === 'celebrate' ? 'settled' : mode,
          personality,
          species: speciesProfile,
          previous: previousState,
          msSinceActiveBeat: Date.now() - lastActiveBeatAt,
          hasPointsOfInterest: poiTargets.length > 0,
        });
      }

      if (state === 'walk' || state === 'curious' || state === 'interact') {
        lastActiveBeatAt = Date.now();
      }
      previousState = state;

      playState(state, () => {
        if (cancelled) return;
        timeoutId = setTimeout(runBeat, nextBeatDelayMs(personality));
      });
    };

    runBeat();

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shared values are stable refs, intentionally excluded
  }, [timerState, sceneWidth, sceneHeight, species, personality, pointsOfInterest.length]);

  const wrapStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: posX.value },
      { translateY: posY.value + stepBob.value + hop.value },
      { rotate: `${tilt.value}deg` },
      { scaleY: squashY.value },
      { scaleX: squashX.value },
    ],
  }));

  if (sceneWidth <= 0 || sceneHeight <= 0) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: portraitSize, height: portraitSize }, wrapStyle]}
    >
      <PetPortrait
        uri={uri}
        size={portraitSize}
        breathing={breathingActive}
        blink
        eyesClosed={eyesClosed}
        stylize={!isAiGenerated}
      />
    </Animated.View>
  );
}
