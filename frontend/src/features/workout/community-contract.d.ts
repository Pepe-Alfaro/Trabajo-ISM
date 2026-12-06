/**
 * Temporary ambient declaration for Aitor's `VisibilityToggle` component
 * until `src/features/community` is pushed to the repository.
 */
declare module '@/features/community' {
  import type React from 'react';

  export type VisibilityToggleProps = {
    workoutActive: boolean;
    muscleGroupId: number | null;
  };

  export function VisibilityToggle(props: VisibilityToggleProps): React.JSX.Element;
}
