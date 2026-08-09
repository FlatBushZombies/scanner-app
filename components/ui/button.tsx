import { Pressable, StyleSheet, Text, type PressableProps, type ViewStyle } from 'react-native';

import { Colors, Radius, Typography } from '@/constants/theme';
import { HapticsManager } from '@/utils/haptics';

interface ButtonProps extends PressableProps {
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'md' | 'lg';
}

export function Button({
  label,
  variant = 'primary',
  size = 'lg',
  style,
  onPress,
  ...props
}: ButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        variant === 'primary' ? styles.primary : undefined,
        variant === 'secondary' ? styles.secondary : undefined,
        variant === 'ghost' ? styles.ghost : undefined,
        pressed ? styles.pressed : undefined,
        style as ViewStyle,
      ]}
      onPress={(event) => {
        HapticsManager.light();
        onPress?.(event);
      }}
      {...props}
    >
      <Text
        style={[
          styles.label,
          variant === 'primary' ? styles.labelPrimary : styles.labelSecondary,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lg: {
    minHeight: 56,
    paddingHorizontal: 24,
  },
  md: {
    minHeight: 44,
    paddingHorizontal: 20,
  },
  primary: {
    backgroundColor: Colors.accent,
  },
  secondary: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  label: {
    ...Typography.headline,
  },
  labelPrimary: {
    color: '#FFFFFF',
  },
  labelSecondary: {
    color: Colors.text,
  },
});
