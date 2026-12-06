/**
 * Ambient module declarations for shared modules owned by Aitor (`core/*`)
 * and Marcos (`features/workout`).
 *
 * These declarations allow Pepe's modules (`exercises`, `routines`, `history`,
 * `progress`) to be type-checked independently before Aitor and Marcos push
 * their implementations. Remove this file once `src/core` and
 * `src/features/workout` are present in the repository.
 */

declare module '@/core/api' {
  export interface ApiValidationErrorItem {
    loc: (string | number)[];
    msg: string;
    type: string;
  }

  export interface ApiError {
    status: number;
    code: string;
    message: string;
    field?: string | null;
    details?: ApiValidationErrorItem[];
  }

  export function isApiError(error: unknown): error is ApiError;

  export interface RequestOptions {
    params?: Record<string, string | number | boolean | undefined | null>;
    headers?: Record<string, string>;
    signal?: AbortSignal;
  }

  export const apiClient: {
    get<T>(path: string, options?: RequestOptions): Promise<T>;
    post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
    put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
    patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
    delete<T = void>(path: string, options?: RequestOptions): Promise<T>;
  };

  export const USE_MOCKS: boolean;
}

declare module '@/core/api/mock' {
  export const isMockMode: boolean;
  export function mockDelay(ms?: number): Promise<void>;
}

declare module '@/core/theme' {
  export interface ThemeColors {
    background: string;
    surface: string;
    surfaceVariant: string;
    card: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    primary: string;
    primaryText: string;
    danger: string;
    dangerText: string;
    success: string;
    warning: string;
    border: string;
    chipBackground: string;
    chipText: string;
    chipSelectedBackground: string;
    chipSelectedText: string;
  }

  export interface ThemeSpacing {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  }

  export interface ThemeBorderRadius {
    sm: number;
    md: number;
    lg: number;
    full: number;
  }

  export interface Theme {
    colors: ThemeColors;
    spacing: ThemeSpacing;
    borderRadius: ThemeBorderRadius;
    isDark: boolean;
  }

  export function useTheme(): Theme;
}

declare module '@/core/components' {
  import type { ReactNode } from 'react';
  import type { StyleProp, TextInputProps, ViewStyle } from 'react-native';

  export interface ButtonProps {
    title: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    loading?: boolean;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
    icon?: ReactNode;
    testID?: string;
  }
  export function Button(props: ButtonProps): React.JSX.Element;

  export interface TextFieldProps {
    label?: string;
    value: string;
    onChangeText: (text: string) => void;
    placeholder?: string;
    error?: string | null;
    secureTextEntry?: boolean;
    maxLength?: number;
    autoFocus?: boolean;
    returnKeyType?: TextInputProps['returnKeyType'];
    onSubmitEditing?: () => void;
    style?: StyleProp<ViewStyle>;
    testID?: string;
  }
  export function TextField(props: TextFieldProps): React.JSX.Element;

  export interface ConfirmDialogProps {
    visible: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'default' | 'danger';
    loading?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
  }
  export function ConfirmDialog(props: ConfirmDialogProps): React.JSX.Element;

  export interface ScreenProps {
    children: ReactNode;
    scroll?: boolean;
    style?: StyleProp<ViewStyle>;
    contentContainerStyle?: StyleProp<ViewStyle>;
  }
  export function Screen(props: ScreenProps): React.JSX.Element;

  export interface EmptyStateProps {
    icon?: string;
    title?: string;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  }
  export function EmptyState(props: EmptyStateProps): React.JSX.Element;

  export interface ErrorStateProps {
    message: string;
    onRetry?: () => void;
    retryLabel?: string;
  }
  export function ErrorState(props: ErrorStateProps): React.JSX.Element;

  export interface LoadingViewProps {
    message?: string;
  }
  export function LoadingView(props: LoadingViewProps): React.JSX.Element;

  export interface ToastOptions {
    message: string;
    type?: 'success' | 'error' | 'info';
    duration?: number;
  }
  export function useToast(): {
    showToast: (options: ToastOptions) => void;
  };
}

declare module '@/core/navigation/types' {
  import type { NavigatorScreenParams } from '@react-navigation/native';

  export type MainTabParamList = {
    Routines: undefined;
    History: undefined;
    Progress: undefined;
    Community: undefined;
    Profile: undefined;
  };

  export type RootStackParamList = {
    MainTabs: NavigatorScreenParams<MainTabParamList>;
    ActiveWorkout: undefined;
    RoutineDetail: { routineId: string };
    RoutineEditor: { routineId?: string };
    WorkoutDetail: { workoutId: string };
    ExerciseProgress: { exerciseId: number; exerciseName?: string };
  };
}

declare module '@/features/workout' {
  export function startWorkout(routineId: string | null): Promise<void>;
  export function useActiveWorkout(): {
    hasActive: boolean;
    workoutId: string | null;
    startedAt: string | null;
  };
}
