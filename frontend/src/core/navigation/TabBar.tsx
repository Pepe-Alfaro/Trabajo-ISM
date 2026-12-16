import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { font, useTheme } from '@/core/theme';
import { useOptionalCommunity } from '@/features/community/CommunityContext';
import { WorkoutMiniBar } from '@/features/workout';

import type { MainTabParamList } from './types';

const TABS: Record<
  keyof MainTabParamList,
  { label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }
> = {
  Home: { label: 'Inicio', icon: 'home-outline', activeIcon: 'home' },
  Routines: { label: 'Rutinas', icon: 'barbell-outline', activeIcon: 'barbell' },
  Community: { label: 'Comunidad', icon: 'people-outline', activeIcon: 'people' },
  History: { label: 'Historial', icon: 'calendar-clear-outline', activeIcon: 'calendar-clear' },
  Profile: { label: 'Perfil', icon: 'person-outline', activeIcon: 'person' },
};

export function TabBar({ state, navigation }: BottomTabBarProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const community = useOptionalCommunity();
  const badges: Partial<Record<keyof MainTabParamList, number>> = {
    Community: community?.pendingCount ?? 0,
  };

  return (
    <View style={{ backgroundColor: colors.background }}>
      <WorkoutMiniBar />
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.tabBar,
            borderTopColor: colors.tabBarBorder,
            paddingBottom: Math.max(insets.bottom, 10) + 6,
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
              <View>
                <Ionicons name={focused ? tab.activeIcon : tab.icon} size={24} color={color} />
                {badges[route.name as keyof MainTabParamList] ? (
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: colors.primary, borderColor: colors.tabBar },
                    ]}
                  >
                    <Text style={[styles.badgeText, { color: colors.primaryText }]}>
                      {Math.min(badges[route.name as keyof MainTabParamList] ?? 0, 99)}
                    </Text>
                  </View>
                ) : null}
              </View>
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
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...font('700'),
    fontSize: 10,
  },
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
