import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: 'rgba(255, 244, 223, 0.5)',
        tabBarStyle: styles.tabBar,
        tabBarBackground: () =>
          Platform.OS === 'web' ? null : (
            <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
          ),
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Companion',
          tabBarIcon: ({ color, size }) => <Ionicons name="paw" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="focus"
        options={{
          title: 'Focus',
          tabBarIcon: ({ color, size }) => <Ionicons name="moon" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="collection"
        options={{
          title: 'Collection',
          tabBarIcon: ({ color, size }) => <Ionicons name="albums" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: Platform.OS === 'web' ? '#1f2a25' : 'rgba(20, 43, 44, 0.86)',
    borderTopColor: 'rgba(255, 244, 223, 0.14)',
    borderTopWidth: 1,
    height: 64,
    paddingTop: 8,
    paddingBottom: 10,
  },
  tabBarLabel: {
    fontFamily: 'Outfit_600SemiBold',
    fontSize: 11,
  },
});
