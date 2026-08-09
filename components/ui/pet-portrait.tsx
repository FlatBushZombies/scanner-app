import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  ClipPath,
  Defs,
  G,
  Image as SvgImage,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Svg,
} from 'react-native-svg';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

// Hand-authored irregular "painted blob" outline: 8 points at uneven radii
// (37-46, breaking radial symmetry) around the center, joined through their
// midpoints with quadratic curves so the frame reads as brush-painted rather
// than a vector-perfect circle, diamond, or rounded-rect. Same path is used
// both as the SVG clip and, stroked on top, as the ink outline — matching the
// ink-outline convention used for the armchair/rug in pet-pomodoro-screen.tsx.
const BLOB_PATH =
  'M86.5,35.5 ' +
  'Q94,50 85.45,63.45 ' +
  'Q76.9,76.9 63.45,86.45 ' +
  'Q50,96 35.85,87.15 ' +
  'Q21.7,78.3 13.35,64.15 ' +
  'Q5,50 14.4,36.9 ' +
  'Q23.8,23.8 36.9,15.4 ' +
  'Q50,7 64.5,14 ' +
  'Q79,21 86.5,35.5 Z';

// Fine ink hatching, deterministic (index-derived, not Math.random) so renders
// stay stable — short curved strokes scattered across the portrait to evoke
// the fur-texture linework in a hand-drawn ink+watercolor portrait, without
// needing per-photo edge detection.
const HATCH_STROKES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i * 47) % 360;
  const cx = 18 + ((i * 13) % 64);
  const cy = 16 + ((i * 19) % 68);
  const len = 5 + ((i * 7) % 6);
  const rad = (angle * Math.PI) / 180;
  const dx = Math.cos(rad) * len;
  const dy = Math.sin(rad) * len;
  return {
    d: `M${(cx - dx / 2).toFixed(1)},${(cy - dy / 2).toFixed(1)} Q${cx.toFixed(1)},${(cy - len * 0.15).toFixed(1)} ${(cx + dx / 2).toFixed(1)},${(cy + dy / 2).toFixed(1)}`,
    opacity: 0.1 + ((i * 5) % 6) * 0.018,
  };
});

const BREATH_DURATION = 2600;

interface PetPortraitProps {
  uri: string;
  size: number;
  /** Drives the continuous breathing loop — "is the pet currently awake," not literally "is the timer running." Default false renders a static/resting pose. */
  breathing?: boolean;
  /** Occasional brief eye-shade flicker to read as a blink. Off by default — only worth it at a size where it'll actually be seen. */
  blink?: boolean;
  /** Sustained partial eye-shade for a drowsy/sleeping look. Suppresses the blink flicker while true. */
  eyesClosed?: boolean;
  /**
   * Applies the ink-hatching + color-wash overlay that makes a raw photo read as
   * hand-illustrated. Default true (for photos). Real AI-generated character art
   * is already an illustration — layering this on top would just muddy it, so
   * callers pass false for `Pet.isAiGenerated` sources. The organic clip + ink
   * outline (the "character asset" framing) still applies either way.
   */
  stylize?: boolean;
}

export function PetPortrait({
  uri,
  size,
  breathing = false,
  blink = false,
  eyesClosed = false,
  stylize = true,
}: PetPortraitProps) {
  const breath = useSharedValue(0);
  const blinkOpacity = useSharedValue(0);

  useEffect(() => {
    if (breathing) {
      breath.value = withRepeat(
        withSequence(
          withTiming(1, { duration: BREATH_DURATION, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: BREATH_DURATION, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
      );
    } else {
      breath.value = withTiming(0, { duration: 500, easing: Easing.inOut(Easing.ease) });
    }
  }, [breathing, breath]);

  useEffect(() => {
    if (eyesClosed) {
      blinkOpacity.value = withTiming(0.4, { duration: 400 });
      return;
    }

    if (!blink) {
      blinkOpacity.value = withTiming(0, { duration: 200 });
      return;
    }

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleBlink = () => {
      const delay = 2600 + Math.random() * 3400;
      timeoutId = setTimeout(() => {
        if (cancelled) return;
        blinkOpacity.value = withSequence(withTiming(0.5, { duration: 70 }), withTiming(0, { duration: 130 }));
        scheduleBlink();
      }, delay);
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [blink, eyesClosed, blinkOpacity]);

  const blinkAnimatedProps = useAnimatedProps(() => ({ opacity: blinkOpacity.value }));

  const motionStyle = useAnimatedStyle(() => {
    // Same bottom-anchored scaleY/scaleX growth as pet-pomodoro-screen's petMotionStyle:
    // grows upward like a chest rising instead of scaling from the center.
    const growth = 0.05 * breath.value;
    return {
      transform: [
        { translateY: -(size * growth) / 2 },
        { scaleY: 1 + growth },
        { scaleX: 1 + growth * 0.35 },
      ],
    };
  });

  const shadowHeight = Math.max(6, size * 0.09);

  return (
    <View style={{ width: size, height: size }}>
      <View
        pointerEvents="none"
        style={[
          styles.shadow,
          { height: shadowHeight, borderRadius: shadowHeight, bottom: -shadowHeight * 0.2 },
        ]}
      />
      <Animated.View style={[{ width: size, height: size }, motionStyle]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <ClipPath id="petBlobClip">
              <Path d={BLOB_PATH} />
            </ClipPath>
            <RadialGradient id="petCreamHighlight" cx="32%" cy="28%" r="65%">
              <Stop offset="0%" stopColor="#f7ecd4" stopOpacity={0.5} />
              <Stop offset="100%" stopColor="#f7ecd4" stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id="petGoldWash" x1="10%" y1="10%" x2="90%" y2="90%">
              <Stop offset="0%" stopColor="#c9a06a" stopOpacity={0} />
              <Stop offset="100%" stopColor="#c9a06a" stopOpacity={0.24} />
            </LinearGradient>
            <LinearGradient id="petInkShadow" x1="100%" y1="100%" x2="40%" y2="40%">
              <Stop offset="0%" stopColor="#1f2b1f" stopOpacity={0.3} />
              <Stop offset="100%" stopColor="#1f2b1f" stopOpacity={0} />
            </LinearGradient>
          </Defs>

          <G clipPath="url(#petBlobClip)">
            <SvgImage
              href={{ uri }}
              x={0}
              y={0}
              width={100}
              height={100}
              preserveAspectRatio="xMidYMid slice"
            />
            {stylize && (
              <>
                <Path d={BLOB_PATH} fill="url(#petCreamHighlight)" />
                <Path d={BLOB_PATH} fill="url(#petGoldWash)" />
                <Path d={BLOB_PATH} fill="url(#petInkShadow)" />
                {HATCH_STROKES.map((stroke, i) => (
                  <Path key={i} d={stroke.d} stroke="#2b2018" strokeWidth={0.7} strokeLinecap="round" opacity={stroke.opacity} fill="none" />
                ))}
              </>
            )}
            {(blink || eyesClosed) && (
              <AnimatedRect x={20} y={36} width={60} height={18} rx={9} fill="#1f2b1f" animatedProps={blinkAnimatedProps} />
            )}
          </G>

          <Path d={BLOB_PATH} fill="none" stroke="#2b2018" strokeWidth={2.4} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    position: 'absolute',
    left: '8%',
    right: '8%',
    backgroundColor: 'rgba(20, 24, 18, 0.2)',
  },
});
