import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'dark' | 'light' | 'system';
export type AccentId = 'lime' | 'blue' | 'orange' | 'pink' | 'violet' | 'mint';

interface SettingsState {
  theme: ThemePreference;
  accent: AccentId;
  weightIncrement: number;
  defaultRestSeconds: number;
  weeklyGoal: number;
  haptics: boolean;
  setTheme: (theme: ThemePreference) => void;
  setAccent: (accent: AccentId) => void;
  setWeightIncrement: (value: number) => void;
  setDefaultRestSeconds: (value: number) => void;
  setWeeklyGoal: (value: number) => void;
  setHaptics: (value: boolean) => void;
}

export const WEIGHT_INCREMENT_OPTIONS = [1, 1.25, 2.5, 5];
export const REST_OPTIONS_SECONDS = [60, 90, 120, 150, 180, 240];
export const WEEKLY_GOAL_OPTIONS = [2, 3, 4, 5, 6];

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      accent: 'lime',
      weightIncrement: 2.5,
      defaultRestSeconds: 120,
      weeklyGoal: 4,
      haptics: true,
      setTheme: (theme) => set({ theme }),
      setAccent: (accent) => set({ accent }),
      setWeightIncrement: (weightIncrement) => set({ weightIncrement }),
      setDefaultRestSeconds: (defaultRestSeconds) => set({ defaultRestSeconds }),
      setWeeklyGoal: (weeklyGoal) => set({ weeklyGoal }),
      setHaptics: (haptics) => set({ haptics }),
    }),
    {
      name: 'gymtracker-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        theme: state.theme,
        accent: state.accent,
        weightIncrement: state.weightIncrement,
        defaultRestSeconds: state.defaultRestSeconds,
        weeklyGoal: state.weeklyGoal,
        haptics: state.haptics,
      }),
    },
  ),
);
