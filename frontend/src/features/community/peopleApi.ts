import { apiClient, mockDelay, USE_MOCKS } from '@/core/api';

import { MOCK_PEOPLE } from './api';
import { getGroupFeed } from './groupsApi';
import type { GroupFeedResponse, PersonProfile } from './types';

export async function getPersonProfile(userId: string): Promise<PersonProfile> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const user = MOCK_PEOPLE.find((person) => person.user_id === userId);
    if (!user) throw { status: 404, code: 'PROFILE_NOT_FOUND', message: 'No puedes ver este perfil' };
    return {
      user,
      relation: 'friend',
      request_id: null,
      workouts_visible: true,
      workouts_this_week: 1,
      workouts_total: 1,
      best_lifts: [],
    };
  }
  return apiClient.get<PersonProfile>(`/users/${userId}/profile`);
}

export async function listPersonWorkouts(
  userId: string,
  limit: number,
  offset: number,
): Promise<GroupFeedResponse> {
  if (USE_MOCKS) return getGroupFeed('', limit, offset);
  return apiClient.get<GroupFeedResponse>(`/users/${userId}/workouts`, {
    params: { limit, offset },
  });
}
