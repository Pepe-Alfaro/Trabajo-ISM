import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';
import { MOCK_EXERCISES } from '@/features/exercises/mocks';

import { MOCK_EXERCISE_PROGRESS, MOCK_PROGRESS_SECTIONS } from './mocks';
import type { ExerciseProgressResponse, ProgressMuscleGroupSection } from './types';

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export async function listProgressExercises(q?: string): Promise<ProgressMuscleGroupSection[]> {
  if (USE_MOCKS) {
    await mockDelay(200);
    const query = q ? normalizeText(q) : '';
    if (!query) {
      return MOCK_PROGRESS_SECTIONS;
    }
    return MOCK_PROGRESS_SECTIONS.map((section) => ({
      ...section,
      exercises: section.exercises.filter((ex) => normalizeText(ex.name).includes(query)),
    })).filter((section) => section.exercises.length > 0);
  }

  return apiClient.get<ProgressMuscleGroupSection[]>('/progress/exercises', {
    params: { q: q?.trim() || undefined },
  });
}

export async function getExerciseProgress(id: number): Promise<ExerciseProgressResponse> {
  if (USE_MOCKS) {
    await mockDelay(200);
    const existing = MOCK_EXERCISE_PROGRESS[id];
    if (existing) {
      return existing;
    }
    const exercise = MOCK_EXERCISES.find((ex) => ex.id === id);
    return {
      exercise: {
        id,
        name: exercise?.name ?? `Ejercicio #${id}`,
      },
      points: [],
      best_kg: null,
      last_kg: null,
      has_weight_data: true,
    };
  }

  return apiClient.get<ExerciseProgressResponse>(`/progress/exercises/${id}`);
}

