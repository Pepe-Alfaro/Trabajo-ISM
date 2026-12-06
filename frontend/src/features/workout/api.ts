import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';

import {
  buildMockPreviousMap,
  mockDiscardWorkout,
  mockFinishWorkout,
  mockGetActiveWorkout,
  mockStartWorkout,
} from './mocks';
import type {
  ActiveWorkoutRemote,
  FinishWorkoutPayload,
  FinishWorkoutResponse,
  PreviousSetsMap,
  WorkoutStartResponse,
} from './types';

const PREVIOUS_IDS_BATCH_SIZE = 50;

function readStringField(obj: unknown, key: string): string | null {
  if (typeof obj !== 'object' || obj === null) return null;
  const record = obj as Record<string, unknown>;
  const value = record[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function extractActiveWorkoutId(error: unknown): string | null {
  const direct = readStringField(error, 'active_workout_id');
  if (direct) return direct;

  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>;
    const nested = readStringField(record.detail, 'active_workout_id');
    if (nested) return nested;
  }
  return null;
}

export function hasApiErrorCode(error: unknown, status: number, code: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const record = error as Record<string, unknown>;
  return record.status === status && record.code === code;
}

export function isActiveWorkoutConflict(error: unknown): boolean {
  return hasApiErrorCode(error, 409, 'ACTIVE_WORKOUT_EXISTS');
}

export async function startWorkoutRequest(
  routineId: string | null,
): Promise<WorkoutStartResponse> {
  if (USE_MOCKS) {
    await mockDelay(200);
    return mockStartWorkout(routineId);
  }

  return apiClient.post<WorkoutStartResponse>('/workouts', {
    routine_id: routineId,
  });
}

export async function getActiveWorkoutRequest(): Promise<ActiveWorkoutRemote | null> {
  if (USE_MOCKS) {
    await mockDelay(150);
    return mockGetActiveWorkout();
  }

  try {
    return await apiClient.get<ActiveWorkoutRemote>('/workouts/active');
  } catch (error) {
    if (hasApiErrorCode(error, 404, 'NO_ACTIVE_WORKOUT')) {
      return null;
    }
    throw error;
  }
}

export async function getPreviousSetsRequest(
  exerciseIds: number[],
): Promise<PreviousSetsMap> {
  const uniqueIds = Array.from(new Set(exerciseIds));
  if (uniqueIds.length === 0) {
    return {};
  }

  if (USE_MOCKS) {
    await mockDelay(150);
    return buildMockPreviousMap(uniqueIds);
  }

  const merged: PreviousSetsMap = {};
  for (let i = 0; i < uniqueIds.length; i += PREVIOUS_IDS_BATCH_SIZE) {
    const batch = uniqueIds.slice(i, i + PREVIOUS_IDS_BATCH_SIZE);
    const response = await apiClient.get<PreviousSetsMap>('/workouts/previous', {
      params: { exercise_ids: batch.join(',') },
    });
    Object.assign(merged, response);
  }
  return merged;
}

export async function finishWorkoutRequest(
  workoutId: string,
  payload: FinishWorkoutPayload,
): Promise<FinishWorkoutResponse> {
  if (USE_MOCKS) {
    await mockDelay(200);
    return mockFinishWorkout(workoutId, payload);
  }

  return apiClient.post<FinishWorkoutResponse>(`/workouts/${workoutId}/finish`, payload);
}

export async function discardWorkoutRequest(workoutId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(150);
    mockDiscardWorkout(workoutId);
    return;
  }

  await apiClient.delete(`/workouts/${workoutId}`);
}
