import React, { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop, Svg } from 'react-native-svg';

// Reuses the RadialGradient+Defs glow technique from the hanging-lamp glow in
// pet-pomodoro-screen.tsx, plus the withRepeat/withTiming glow-pulse pattern
// (a `glowPulse` shared value) for a slow breathing pulse on each open bloom.
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface GlowingFlowerProps {
  /** 0-4, matching GARDEN_STAGES index: seed, sprout, bud, bloom, radiant-bloom. */
  stage: number;
  width?: number;
  height?: number;
}

const PETAL_ANGLES = Array.from({ length: 7 }, (_, i) => (360 / 7) * i);

function Petals({ cx, cy, scale }: { cx: number; cy: number; scale: number }) {
  return (
    <G>
      {PETAL_ANGLES.map((angle) => (
        <G key={`outer-${angle}`} origin={`${cx},${cy}`} rotation={angle}>
          <Path
            d={`M${cx},${cy} C${cx - 7 * scale},${cy - 16 * scale} ${cx - 7 * scale},${cy - 34 * scale} ${cx},${cy - 42 * scale} C${cx + 7 * scale},${cy - 34 * scale} ${cx + 7 * scale},${cy - 16 * scale} ${cx},${cy} Z`}
            fill="url(#petalOuterGrad)"
            stroke="#ff3fa5"
            strokeWidth={0.6}
            opacity={0.62}
          />
        </G>
      ))}
      {PETAL_ANGLES.map((angle) => (
        <G key={`inner-${angle}`} origin={`${cx},${cy}`} rotation={angle + 360 / 14}>
          <Path
            d={`M${cx},${cy} C${cx - 3 * scale},${cy - 10 * scale} ${cx - 3 * scale},${cy - 22 * scale} ${cx},${cy - 28 * scale} C${cx + 3 * scale},${cy - 22 * scale} ${cx + 3 * scale},${cy - 10 * scale} ${cx},${cy} Z`}
            fill="none"
            stroke="#8fe8ff"
            strokeWidth={0.8}
            opacity={0.85}
          />
        </G>
      ))}
      <Circle cx={cx} cy={cy} r={3.2 * scale} fill="#fff6ff" opacity={0.95} />
    </G>
  );
}

export function GlowingFlower({ stage, width = 200, height = 260 }: GlowingFlowerProps) {
  const glowPulse = useSharedValue(0.5);

  useEffect(() => {
    if (stage >= 3) {
      // Bloom / Radiant Bloom: a stronger, wider pulse — noticeably faster at stage 4.
      const duration = stage >= 4 ? 1800 : 2600;
      glowPulse.value = withRepeat(
        withSequence(
          withTiming(1, { duration, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.55, { duration, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
      );
    } else if (stage === 2) {
      // Bud: faint glow starting.
      glowPulse.value = withRepeat(
        withSequence(
          withTiming(0.45, { duration: 3000, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.15, { duration: 3000, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
      );
    } else {
      glowPulse.value = withTiming(0, { duration: 400 });
    }
  }, [stage, glowPulse]);

  const glowAnimatedProps = useAnimatedProps(() => ({ opacity: glowPulse.value }));
  const glowAnimatedProps2 = useAnimatedProps(() => ({ opacity: glowPulse.value * 0.85 }));

  const showLeaves = stage >= 1;
  const showBud = stage === 2;
  const showMainBloom = stage >= 3;
  const showSecondBloom = stage >= 4;

  const stemTopY = showMainBloom ? 74 : showBud ? 96 : showLeaves ? 130 : 220;

  return (
    <Svg width={width} height={height} viewBox="0 0 200 260">
      <Defs>
        <RadialGradient id="flowerGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor="#ff4fd8" stopOpacity={0.9} />
          <Stop offset="55%" stopColor="#7a5cff" stopOpacity={0.35} />
          <Stop offset="100%" stopColor="#7a5cff" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="petalOuterGrad" cx="50%" cy="30%" r="70%">
          <Stop offset="0%" stopColor="#ff8fd6" stopOpacity={0.9} />
          <Stop offset="100%" stopColor="#c92e93" stopOpacity={0.5} />
        </RadialGradient>
      </Defs>

      {/* Soil mound */}
      <Ellipse cx={100} cy={238} rx={42} ry={13} fill="#3a2a1c" stroke="#241a11" strokeWidth={2} />
      <Ellipse cx={100} cy={235} rx={30} ry={7} fill="#4a361f" opacity={0.7} />

      {/* Stem */}
      {stage === 0 ? (
        <Path d="M100,228 C99,220 101,214 100,208" stroke="#4c7a44" strokeWidth={3} fill="none" strokeLinecap="round" />
      ) : (
        <Path
          d={`M100,228 C97,190 103,150 100,${stemTopY}`}
          stroke="#4c7a44"
          strokeWidth={4}
          fill="none"
          strokeLinecap="round"
        />
      )}

      {/* Leaves */}
      {showLeaves && (
        <G opacity={0.95}>
          <Path d="M100,196 C80,190 64,200 58,216 C76,214 94,204 100,196 Z" fill="#5b8a4c" stroke="#345c2d" strokeWidth={1.4} />
          <Path d="M100,168 C120,162 136,172 142,188 C124,186 106,176 100,168 Z" fill="#4c7a44" stroke="#2d4c26" strokeWidth={1.4} />
          {stage >= 3 && (
            <Path d="M100,140 C82,135 68,144 63,158 C80,157 96,148 100,140 Z" fill="#5b8a4c" stroke="#345c2d" strokeWidth={1.2} />
          )}
        </G>
      )}

      {/* Side branch + second bloom (Radiant Bloom only, echoing a twin-bloom composition) */}
      {showSecondBloom && (
        <G>
          <Path d="M100,150 C118,140 136,126 148,112" stroke="#4c7a44" strokeWidth={3} fill="none" strokeLinecap="round" />
          <AnimatedCircle cx={148} cy={106} r={30} fill="url(#flowerGlow)" animatedProps={glowAnimatedProps2} />
          <Petals cx={148} cy={106} scale={0.62} />
        </G>
      )}

      {/* Bud (Bud stage only) */}
      {showBud && (
        <G>
          <AnimatedCircle cx={100} cy={96} r={20} fill="url(#flowerGlow)" animatedProps={glowAnimatedProps} />
          <Path
            d="M100,80 C108,84 112,94 108,104 C104,112 96,112 92,104 C88,94 92,84 100,80 Z"
            fill="#8a4a9a"
            stroke="#3a1f42"
            strokeWidth={1.8}
          />
          <Path d="M92,104 C88,108 90,114 96,116" stroke="#4c7a44" strokeWidth={2} fill="none" strokeLinecap="round" />
          <Path d="M108,104 C112,108 110,114 104,116" stroke="#4c7a44" strokeWidth={2} fill="none" strokeLinecap="round" />
        </G>
      )}

      {/* Main bloom */}
      {showMainBloom && (
        <G>
          <AnimatedCircle cx={100} cy={70} r={showSecondBloom ? 44 : 36} fill="url(#flowerGlow)" animatedProps={glowAnimatedProps} />
          <Petals cx={100} cy={70} scale={1} />
        </G>
      )}

      {/* Sprout tip (Seed stage only) */}
      {stage === 0 && (
        <Path
          d="M100,208 C96,204 96,198 100,194 C104,198 104,204 100,208 Z"
          fill="#6a9b5e"
          stroke="#345c2d"
          strokeWidth={1.2}
        />
      )}
    </Svg>
  );
}
