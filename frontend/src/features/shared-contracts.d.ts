/**
 * Ambient module declarations for the shared module owned by Marcos (`features/workout`).
 *
 * `src/core/*` is now implemented directly in the repository, so only `@/features/workout`
 * remains declared here until Marcos pushes `src/features/workout`. Remove this file once
 * `src/features/workout` is present in the repository.
 */

declare module '@/features/workout' {
  export function startWorkout(routineId: string | null): Promise<void>;
  export function useActiveWorkout(): {
    hasActive: boolean;
    workoutId: string | null;
    startedAt: string | null;
  };
}
