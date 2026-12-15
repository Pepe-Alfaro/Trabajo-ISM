import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';
import { MOCK_EXERCISES } from '@/features/exercises/mocks';

import { INITIAL_MOCK_ROUTINES } from './mocks';
import type {
  RoutineDetail,
  RoutineExercise,
  RoutineSummary,
  RoutineUpsertPayload,
} from './types';

let mockRoutinesStore: RoutineDetail[] = INITIAL_MOCK_ROUTINES.map((r) => ({
  ...r,
  exercises: r.exercises.map((e) => ({ ...e })),
}));

function toRoutineSummary(routine: RoutineDetail): RoutineSummary {
  const muscleGroups: string[] = [];
  const seen = new Set<string>();
  for (const item of routine.exercises) {
    const mgName = item.exercise.muscle_group.name;
    if (!seen.has(mgName)) {
      seen.add(mgName);
      muscleGroups.push(mgName);
    }
  }
  return {
    id: routine.id,
    name: routine.name,
    exercise_count: routine.exercises.length,
    muscle_groups: muscleGroups,
    updated_at: routine.updated_at,
  };
}

function buildMockExercises(payload: RoutineUpsertPayload): RoutineExercise[] {
  return payload.exercises.map((item, idx) => {
    const ex = MOCK_EXERCISES.find((e) => e.id === item.exercise_id);
    if (!ex) {
      throw {
        status: 422,
        code: 'EXERCISE_NOT_FOUND',
        message: `El ejercicio ${item.exercise_id} no existe`,
        field: 'exercises',
      };
    }
    return {
      id: `re-mock-${Date.now()}-${idx}`,
      position: idx,
      sets: item.sets,
      reps: item.reps,
      rest_seconds: item.rest_seconds,
      exercise: {
        id: ex.id,
        name: ex.name,
        muscle_group: ex.muscle_group,
        is_bodyweight: ex.is_bodyweight,
      },
    };
  });
}

function validateMockPayload(payload: RoutineUpsertPayload, excludeId?: string): string {
  const trimmedName = payload.name.trim();
  if (trimmedName.length < 1 || trimmedName.length > 60) {
    throw {
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'El nombre debe tener entre 1 y 60 caracteres',
      field: 'name',
    };
  }
  if (!payload.exercises || payload.exercises.length === 0) {
    throw {
      status: 422,
      code: 'ROUTINE_EMPTY',
      message: 'La rutina debe incluir al menos un ejercicio',
      field: 'exercises',
    };
  }
  const duplicate = mockRoutinesStore.some(
    (r) => r.id !== excludeId && r.name.trim().toLowerCase() === trimmedName.toLowerCase(),
  );
  if (duplicate) {
    throw {
      status: 409,
      code: 'ROUTINE_NAME_TAKEN',
      message: 'Ya tienes una rutina con ese nombre',
      field: 'name',
    };
  }
  return trimmedName;
}

export async function listRoutines(): Promise<RoutineSummary[]> {
  if (USE_MOCKS) {
    await mockDelay(200);
    return [...mockRoutinesStore]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .map(toRoutineSummary);
  }
  return apiClient.get<RoutineSummary[]>('/routines');
}

export async function getRoutine(id: string): Promise<RoutineDetail> {
  if (USE_MOCKS) {
    await mockDelay(180);
    const found = mockRoutinesStore.find((r) => r.id === id);
    if (!found) {
      throw {
        status: 404,
        code: 'ROUTINE_NOT_FOUND',
        message: 'Rutina no encontrada',
      };
    }
    return {
      ...found,
      exercises: found.exercises.map((e) => ({ ...e })),
    };
  }
  return apiClient.get<RoutineDetail>(`/routines/${id}`);
}

export async function createRoutine(body: RoutineUpsertPayload): Promise<RoutineDetail> {
  if (USE_MOCKS) {
    await mockDelay(250);
    const name = validateMockPayload(body);
    const now = new Date().toISOString();
    const created: RoutineDetail = {
      id: `mock-routine-${Date.now()}`,
      name,
      created_at: now,
      updated_at: now,
      exercises: buildMockExercises(body),
    };
    mockRoutinesStore = [created, ...mockRoutinesStore];
    return { ...created };
  }
  return apiClient.post<RoutineDetail>('/routines', body);
}

export async function updateRoutine(id: string, body: RoutineUpsertPayload): Promise<RoutineDetail> {
  if (USE_MOCKS) {
    await mockDelay(250);
    const index = mockRoutinesStore.findIndex((r) => r.id === id);
    if (index === -1) {
      throw {
        status: 404,
        code: 'ROUTINE_NOT_FOUND',
        message: 'Rutina no encontrada',
      };
    }
    const name = validateMockPayload(body, id);
    const updated: RoutineDetail = {
      ...mockRoutinesStore[index],
      name,
      updated_at: new Date().toISOString(),
      exercises: buildMockExercises(body),
    };
    mockRoutinesStore = mockRoutinesStore.map((r) => (r.id === id ? updated : r));
    return { ...updated };
  }
  return apiClient.put<RoutineDetail>(`/routines/${id}`, body);
}

export async function deleteRoutine(id: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(200);
    const exists = mockRoutinesStore.some((r) => r.id === id);
    if (!exists) {
      throw {
        status: 404,
        code: 'ROUTINE_NOT_FOUND',
        message: 'Rutina no encontrada',
      };
    }
    mockRoutinesStore = mockRoutinesStore.filter((r) => r.id !== id);
    return;
  }
  await apiClient.delete(`/routines/${id}`);
}

