import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';

import { MOCK_HISTORY_ITEMS, MOCK_WORKOUT_DETAILS } from './mocks';
import type { ListHistoryParams, PaginatedHistoryResponse, WorkoutDetail } from './types';

export async function listHistory(
  params: ListHistoryParams = {},
): Promise<PaginatedHistoryResponse> {
  const { limit = 20, offset = 0 } = params;

  if (USE_MOCKS) {
    await mockDelay(200);
    return {
      items: MOCK_HISTORY_ITEMS.slice(offset, offset + limit),
      total: MOCK_HISTORY_ITEMS.length,
    };
  }

  return apiClient.get<PaginatedHistoryResponse>('/history', {
    params: { limit, offset },
  });
}

export async function getWorkoutDetail(id: string): Promise<WorkoutDetail> {
  if (USE_MOCKS) {
    await mockDelay(180);
    const found = MOCK_WORKOUT_DETAILS.find((item) => item.id === id);
    if (!found) {
      throw {
        status: 404,
        code: 'WORKOUT_NOT_FOUND',
        message: 'Entrenamiento no encontrado',
      };
    }
    return found;
  }

  return apiClient.get<WorkoutDetail>(`/history/${id}`);
}

