import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';

import { BODYWEIGHT_EQUIPMENT } from './equipment';
import { MOCK_EXERCISES, MOCK_MUSCLE_GROUPS } from './mocks';
import type {
  CreateExercisePayload,
  ExerciseDetail,
  ExerciseSummary,
  MuscleGroup,
  PaginatedExercisesResponse,
  SearchExercisesParams,
} from './types';

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export async function getMuscleGroups(): Promise<MuscleGroup[]> {
  if (USE_MOCKS) {
    await mockDelay(150);
    return [...MOCK_MUSCLE_GROUPS];
  }
  return apiClient.get<MuscleGroup[]>('/muscle-groups');
}

export async function searchExercises(
  params: SearchExercisesParams = {},
): Promise<PaginatedExercisesResponse> {
  const { q, muscleGroupId, limit = 20, offset = 0 } = params;

  if (USE_MOCKS) {
    await mockDelay(200);
    const normalizedQuery = q ? normalizeText(q) : '';

    const filtered = MOCK_EXERCISES.filter((exercise) => {
      if (muscleGroupId && exercise.muscle_group.id !== muscleGroupId) {
        return false;
      }
      if (normalizedQuery && !normalizeText(exercise.name).includes(normalizedQuery)) {
        return false;
      }
      return true;
    }).sort(
      (a, b) =>
        Number(b.is_custom ?? false) - Number(a.is_custom ?? false) ||
        a.name.localeCompare(b.name, 'es'),
    );

    const items: ExerciseSummary[] = filtered
      .slice(offset, offset + limit)
      .map(({ description: _description, ...summary }) => summary);

    return {
      items,
      total: filtered.length,
    };
  }

  return apiClient.get<PaginatedExercisesResponse>('/exercises', {
    params: {
      q: q?.trim() || undefined,
      muscle_group_id: muscleGroupId ?? undefined,
      limit,
      offset,
    },
  });
}

export async function createExercise(payload: CreateExercisePayload): Promise<ExerciseSummary> {
  if (USE_MOCKS) {
    await mockDelay(200);
    const name = payload.name.trim();
    if (MOCK_EXERCISES.some((ex) => normalizeText(ex.name) === normalizeText(name))) {
      throw {
        status: 409,
        code: 'EXERCISE_NAME_TAKEN',
        message: 'Ya existe un ejercicio con ese nombre',
        field: 'name',
      };
    }
    const created: ExerciseDetail = {
      id: Math.max(...MOCK_EXERCISES.map((ex) => ex.id)) + 1,
      name,
      muscle_group:
        MOCK_MUSCLE_GROUPS.find((group) => group.id === payload.muscle_group_id) ??
        MOCK_MUSCLE_GROUPS[0],
      equipment: payload.equipment,
      is_bodyweight: BODYWEIGHT_EQUIPMENT.includes(payload.equipment ?? ''),
      is_custom: true,
      description: null,
    };
    MOCK_EXERCISES.push(created);
    return created;
  }
  return apiClient.post<ExerciseSummary>('/exercises', payload);
}

export async function getExercise(id: number): Promise<ExerciseDetail> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const found = MOCK_EXERCISES.find((ex) => ex.id === id);
    if (!found) {
      throw {
        status: 404,
        code: 'EXERCISE_NOT_FOUND',
        message: 'Ejercicio no encontrado',
      };
    }
    return { ...found };
  }

  return apiClient.get<ExerciseDetail>(`/exercises/${id}`);
}

