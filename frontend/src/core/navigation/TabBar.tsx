import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { font, useTheme } from '@/core/theme';
import { WorkoutMiniBar } from '@/features/workout';

import type { MainTabParamList } from './types';

const TABS: Record<
  keyof MainTabParamList,
  { label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }
> = {
  Home: { label: 'Inicio', icon: 'home-outline', activeIcon: 'home' },
  Routines: { label: 'Rutinas', icon: 'barbell-outline', activeIcon: 'barbell' },
  History: { label: 'Historial', icon: 'calendar-clear-outline', activeIcon: 'calendar-clear' },
  Profile: { label: 'Perfil', icon: 'person-outline', activeIcon: 'person' },
};

export function TabBar({ state, navigation }: BottomTabBarProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ backgroundColor: colors.background }}>
      <WorkoutMiniBar />
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.tabBar,
            borderTopColor: colors.tabBarBorder,
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}
        accessibilityRole="tablist"
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const tab = TABS[route.name as keyof MainTabParamList];
          const color = focused ? colors.tabActive : colors.tabInactive;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              onPress={onPress}
              style={styles.tab}
            >
              <Ionicons name={focused ? tab.activeIcon : tab.icon} size={24} color={color} />
              <Text style={[styles.label, focused ? styles.labelActive : null, { color }]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 10,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 48,
  },
  label: {
    ...font('500'),
    fontSize: 11,
  },
  labelActive: {
    ...font('600'),
  },
});
