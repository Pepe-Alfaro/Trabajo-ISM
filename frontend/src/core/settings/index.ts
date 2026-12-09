import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'dark' | 'light' | 'system';

interface SettingsState {
  theme: ThemePreference;
  weightIncrement: number;
  defaultRestSeconds: number;
  weeklyGoal: number;
  setTheme: (theme: ThemePreference) => void;
  setWeightIncrement: (value: number) => void;
  setDefaultRestSeconds: (value: number) => void;
  setWeeklyGoal: (value: number) => void;
}

export const WEIGHT_INCREMENT_OPTIONS = [1, 1.25, 2.5, 5];
export const REST_OPTIONS_SECONDS = [60, 90, 120, 150, 180, 240];
export const WEEKLY_GOAL_OPTIONS = [2, 3, 4, 5, 6];

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      weightIncrement: 2.5,
      defaultRestSeconds: 120,
      weeklyGoal: 4,
      setTheme: (theme) => set({ theme }),
      setWeightIncrement: (weightIncrement) => set({ weightIncrement }),
      setDefaultRestSeconds: (defaultRestSeconds) => set({ defaultRestSeconds }),
      setWeeklyGoal: (weeklyGoal) => set({ weeklyGoal }),
    }),
    {
      name: 'gymtracker-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        theme: state.theme,
        weightIncrement: state.weightIncrement,
        defaultRestSeconds: state.defaultRestSeconds,
        weeklyGoal: state.weeklyGoal,
      }),
    },
  ),
);
