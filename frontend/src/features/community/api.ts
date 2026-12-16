import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';
import { getMockAuthUser } from '@/core/auth';
import { MOCK_MUSCLE_GROUPS } from '@/features/exercises/mocks';

import { INITIAL_MOCK_NEARBY } from './mocks';
import type {
  Friend,
  FriendRequestResult,
  FriendRequests,
  UserCard,
  UserSearchResult,
  InviteAcceptResponse,
  PartnerCandidate,
  WorkoutInvite,
  MuscleGroupRef,
  NearbyUser,
  LiveProgressPayload,
  SharedSession,
  VisibilityPayload,
  VisibilityStatus,
} from './types';

let mockVisible = false;
let mockMuscleGroup: MuscleGroupRef | null = null;
let mockUpdatedAt = new Date().toISOString();
let mockNearby: NearbyUser[] = INITIAL_MOCK_NEARBY.map((u) => ({ ...u }));
let mockSession: SharedSession | null = null;
let mockSentInvites: WorkoutInvite[] = [];
const MOCK_PARTNERS: PartnerCandidate[] = [
  {
    user_id: 'u-mock-carlos',
    username: 'carlos_c',
    display_name: 'Carlos',
    is_friend: true,
    sessions_together: 12,
    last_trained_at: new Date(Date.now() - 86_400_000).toISOString(),
  },
  {
    user_id: 'u-mock-laura',
    username: 'laura_fit',
    display_name: 'Laura',
    is_friend: true,
    sessions_together: 3,
    last_trained_at: new Date(Date.now() - 5 * 86_400_000).toISOString(),
  },
  {
    user_id: 'u-mock-dani',
    username: 'dani_lifts',
    display_name: null,
    is_friend: true,
    sessions_together: 0,
    last_trained_at: null,
  },
];

function mockSessionWith(partner: { user_id: string; username: string }): SharedSession {
  return {
    id: `shared-mock-${Date.now()}`,
    partner: { ...partner },
    started_at: new Date().toISOString(),
    partner_status: 'training',
    partner_progress: {
      workout_started_at: new Date().toISOString(),
      exercises: [],
      current_exercise: null,
      completed_sets: 0,
      total_sets: 0,
      resting_until: null,
      updated_at: null,
    },
  };
}

function resolveMuscleGroup(id: number | null): MuscleGroupRef | null {
  if (!id) return null;
  const found = MOCK_MUSCLE_GROUPS.find((mg) => mg.id === id);
  return found ?? { id, name: 'General' };
}

export async function getVisibility(): Promise<VisibilityStatus> {
  if (USE_MOCKS) {
    await mockDelay(150);
    if (!mockVisible) return { visible: false };
    return {
      visible: true,
      muscle_group: mockMuscleGroup,
      updated_at: mockUpdatedAt,
    };
  }
  return apiClient.get<VisibilityStatus>('/social/visibility');
}

export async function activateVisibility(
  payload: VisibilityPayload,
): Promise<VisibilityStatus> {
  if (USE_MOCKS) {
    await mockDelay(200);
    mockVisible = true;
    mockMuscleGroup = resolveMuscleGroup(payload.muscle_group_id);
    mockUpdatedAt = new Date().toISOString();
    return {
      visible: true,
      muscle_group: mockMuscleGroup,
      updated_at: mockUpdatedAt,
    };
  }
  return apiClient.post<VisibilityStatus>('/social/visibility', payload);
}

export async function updateVisibility(
  payload: VisibilityPayload,
): Promise<VisibilityStatus> {
  if (USE_MOCKS) {
    await mockDelay(100);
    if (!mockVisible) {
      throw {
        status: 404,
        code: 'NOT_VISIBLE',
        message: 'No estás visible actualmente',
      };
    }
    mockMuscleGroup = resolveMuscleGroup(payload.muscle_group_id);
    mockUpdatedAt = new Date().toISOString();
    return {
      visible: true,
      muscle_group: mockMuscleGroup,
      updated_at: mockUpdatedAt,
    };
  }
  return apiClient.put<VisibilityStatus>('/social/visibility', payload);
}

export async function deactivateVisibility(): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(150);
    mockVisible = false;
    mockMuscleGroup = null;
    return;
  }
  await apiClient.delete<void>('/social/visibility');
}

export async function getNearbyUsers(lat: number, lon: number): Promise<NearbyUser[]> {
  if (USE_MOCKS) {
    await mockDelay(200);
    if (!mockVisible) {
      throw {
        status: 403,
        code: 'MUST_BE_VISIBLE',
        message: 'Debes estar visible para ver usuarios cercanos',
      };
    }
    return mockNearby.map((u) => ({ ...u }));
  }
  return apiClient.get<NearbyUser[]>('/social/nearby', {
    params: { lat, lon },
  });
}

export async function getSharedSession(): Promise<SharedSession | null> {
  if (USE_MOCKS) {
    await mockDelay(120);
    return mockSession ? { ...mockSession } : null;
  }
  const res = await apiClient.get<{ session: SharedSession | null }>('/social/session');
  return res.session;
}

export async function updateLiveProgress(payload: LiveProgressPayload): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(60);
    return;
  }
  await apiClient.put<void>('/social/session/progress', payload);
}

export async function leaveSharedSession(): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(150);
    mockSession = null;
    return;
  }
  await apiClient.post<void>('/social/session/leave');
}

export async function listPartnerCandidates(query?: string): Promise<PartnerCandidate[]> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const term = (query ?? '').trim().replace(/^@/, '').toLowerCase();
    return term
      ? MOCK_PARTNERS.filter((p) => p.username.startsWith(term))
      : MOCK_PARTNERS.filter((p) => p.is_friend || p.sessions_together > 0);
  }
  return apiClient.get<PartnerCandidate[]>('/social/partners', {
    params: query?.trim() ? { q: query.trim() } : undefined,
  });
}

export async function listInvites(box: 'received' | 'sent'): Promise<WorkoutInvite[]> {
  if (USE_MOCKS) {
    await mockDelay(120);
    return box === 'sent' ? mockSentInvites.map((i) => ({ ...i })) : [];
  }
  return apiClient.get<WorkoutInvite[]>('/social/invites', { params: { box } });
}

export async function sendInvite(receiverId: string): Promise<WorkoutInvite> {
  if (USE_MOCKS) {
    await mockDelay(200);
    const me = getMockAuthUser();
    const target =
      MOCK_PARTNERS.find((p) => p.user_id === receiverId) ??
      MOCK_PEOPLE.find((p) => p.user_id === receiverId) ??
      MOCK_PARTNERS[0];
    const invite: WorkoutInvite = {
      id: `inv-mock-${Date.now()}`,
      from: { user_id: me.id, username: me.username },
      to: { user_id: target.user_id, username: target.username },
      routine_name: null,
      exercise_count: 0,
      muscle_groups: [],
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    mockSentInvites = [invite];
    setTimeout(() => {
      if (mockSentInvites[0]?.id !== invite.id || mockSentInvites[0].status !== 'pending') return;
      mockSentInvites = [{ ...invite, status: 'accepted' }];
      mockSession = mockSessionWith(invite.to);
    }, 6000);
    return invite;
  }
  return apiClient.post<WorkoutInvite>('/social/invites', { receiver_id: receiverId });
}

export async function acceptInvite(
  id: string,
  discardActive: boolean,
): Promise<InviteAcceptResponse> {
  if (USE_MOCKS) {
    await mockDelay(200);
    throw { status: 409, code: 'INVITE_NOT_PENDING', message: 'La invitación ya no está disponible' };
  }
  return apiClient.post<InviteAcceptResponse>(`/social/invites/${id}/accept`, {
    discard_active: discardActive,
  });
}

export async function rejectInvite(id: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(120);
    return;
  }
  await apiClient.post<void>(`/social/invites/${id}/reject`);
}

export async function cancelInvite(id: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(120);
    mockSentInvites = mockSentInvites.map((i) => (i.id === id ? { ...i, status: 'cancelled' } : i));
    return;
  }
  await apiClient.post<void>(`/social/invites/${id}/cancel`);
}

export const MOCK_PEOPLE: UserCard[] = [
  { user_id: 'u-mock-carlos', username: 'carlos_c', display_name: 'Carlos', avatar_url: null },
  { user_id: 'u-mock-laura', username: 'laura_fit', display_name: 'Laura', avatar_url: null },
  { user_id: 'u-mock-dani', username: 'dani_lifts', display_name: null, avatar_url: null },
  { user_id: 'u-mock-marcos', username: 'marcos_r', display_name: 'Marcos Ruiz', avatar_url: null },
  { user_id: 'u-mock-pepe', username: 'pepe_l', display_name: null, avatar_url: null },
  { user_id: 'u-mock-elias', username: 'elias_m', display_name: 'Elías', avatar_url: null },
];

let mockFriends: Friend[] = [
  {
    ...MOCK_PEOPLE[0],
    activity: 'training',
    muscle_group: { id: 1, name: 'Pecho' },
    sessions_together: 12,
    last_trained_at: new Date(Date.now() - 86_400_000).toISOString(),
    friends_since: '2026-09-01T10:00:00Z',
  },
  {
    ...MOCK_PEOPLE[1],
    activity: 'visible',
    muscle_group: null,
    sessions_together: 3,
    last_trained_at: new Date(Date.now() - 5 * 86_400_000).toISOString(),
    friends_since: '2026-10-12T10:00:00Z',
  },
  {
    ...MOCK_PEOPLE[2],
    activity: 'offline',
    muscle_group: null,
    sessions_together: 0,
    last_trained_at: null,
    friends_since: '2026-11-20T10:00:00Z',
  },
];

let mockFriendRequests: FriendRequests = {
  received: [{ id: 'fr-mock-1', user: MOCK_PEOPLE[3], created_at: new Date().toISOString() }],
  sent: [],
};

function mockRelation(userId: string): { relation: UserSearchResult['relation']; request_id: string | null } {
  if (mockFriends.some((f) => f.user_id === userId)) return { relation: 'friend', request_id: null };
  const received = mockFriendRequests.received.find((r) => r.user.user_id === userId);
  if (received) return { relation: 'received', request_id: received.id };
  const sent = mockFriendRequests.sent.find((r) => r.user.user_id === userId);
  if (sent) return { relation: 'sent', request_id: sent.id };
  return { relation: 'none', request_id: null };
}

export async function listFriends(): Promise<Friend[]> {
  if (USE_MOCKS) {
    await mockDelay(160);
    return mockFriends.map((f) => ({ ...f }));
  }
  return apiClient.get<Friend[]>('/friends');
}

export async function listFriendRequests(): Promise<FriendRequests> {
  if (USE_MOCKS) {
    await mockDelay(120);
    return { received: [...mockFriendRequests.received], sent: [...mockFriendRequests.sent] };
  }
  return apiClient.get<FriendRequests>('/friends/requests');
}

export async function searchUsers(query: string): Promise<UserSearchResult[]> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const term = query.trim().replace(/^@/, '').toLowerCase();
    if (!term) return [];
    return MOCK_PEOPLE.filter(
      (p) => p.username.startsWith(term) || (p.display_name ?? '').toLowerCase().includes(term),
    ).map((p) => ({ ...p, ...mockRelation(p.user_id) }));
  }
  return apiClient.get<UserSearchResult[]>('/friends/search', { params: { q: query.trim() } });
}

export async function sendFriendRequest(userId: string): Promise<FriendRequestResult> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const current = mockRelation(userId);
    if (current.relation === 'received' && current.request_id) {
      return acceptFriendRequest(current.request_id);
    }
    if (current.relation !== 'none') return current;
    const person = MOCK_PEOPLE.find((p) => p.user_id === userId);
    if (!person) throw { status: 404, code: 'USER_NOT_FOUND', message: 'Usuario no encontrado' };
    const request = { id: `fr-mock-${Date.now()}`, user: person, created_at: new Date().toISOString() };
    mockFriendRequests = { ...mockFriendRequests, sent: [request, ...mockFriendRequests.sent] };
    return { relation: 'sent', request_id: request.id };
  }
  return apiClient.post<FriendRequestResult>('/friends/requests', { user_id: userId });
}

export async function acceptFriendRequest(requestId: string): Promise<FriendRequestResult> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const request = mockFriendRequests.received.find((r) => r.id === requestId);
    if (request) {
      mockFriendRequests = {
        ...mockFriendRequests,
        received: mockFriendRequests.received.filter((r) => r.id !== requestId),
      };
      mockFriends = [
        ...mockFriends,
        {
          ...request.user,
          activity: 'offline',
          muscle_group: null,
          sessions_together: 0,
          last_trained_at: null,
          friends_since: new Date().toISOString(),
        },
      ];
    }
    return { relation: 'friend', request_id: requestId };
  }
  return apiClient.post<FriendRequestResult>(`/friends/requests/${requestId}/accept`);
}

export async function deleteFriendRequest(requestId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(120);
    mockFriendRequests = {
      received: mockFriendRequests.received.filter((r) => r.id !== requestId),
      sent: mockFriendRequests.sent.filter((r) => r.id !== requestId),
    };
    return;
  }
  await apiClient.delete<void>(`/friends/requests/${requestId}`);
}

export async function removeFriend(userId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(120);
    mockFriends = mockFriends.filter((f) => f.user_id !== userId);
    return;
  }
  await apiClient.delete<void>(`/friends/${userId}`);
}

