import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';

import { Colors, Radius } from '@/constants/theme';

interface GlassCardProps extends ViewProps {
  intensity?: number;
  padding?: number;
}

export function GlassCard({ children, style, intensity = 40, padding = 16, ...props }: GlassCardProps) {
  if (Platform.OS === 'web') {
    return (
      <View style={[styles.fallback, { padding }, style]} {...props}>
        {children}
      </View>
    );
  }

  return (
    <View style={[styles.container, style]} {...props}>
      <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[styles.content, { padding }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceGlass,
  },
  content: {
    position: 'relative',
  },
  fallback: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
});
