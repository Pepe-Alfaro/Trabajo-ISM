import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';
import { getMockAuthUser } from '@/core/auth';
import { MOCK_MUSCLE_GROUPS } from '@/features/exercises/mocks';

import {
  INITIAL_MOCK_NEARBY,
  INITIAL_MOCK_RECEIVED_REQUESTS,
  INITIAL_MOCK_SENT_REQUESTS,
} from './mocks';
import type {
  AcceptRequestResponse,
  InviteAcceptResponse,
  PartnerCandidate,
  WorkoutInvite,
  MuscleGroupRef,
  NearbyUser,
  LiveProgressPayload,
  RequestStatus,
  SharedSession,
  TrainingRequestItem,
  VisibilityPayload,
  VisibilityStatus,
} from './types';

let mockVisible = false;
let mockMuscleGroup: MuscleGroupRef | null = null;
let mockUpdatedAt = new Date().toISOString();
let mockNearby: NearbyUser[] = INITIAL_MOCK_NEARBY.map((u) => ({ ...u }));
let mockReceived: TrainingRequestItem[] = INITIAL_MOCK_RECEIVED_REQUESTS.map((r) => ({ ...r }));
let mockSent: TrainingRequestItem[] = INITIAL_MOCK_SENT_REQUESTS.map((r) => ({ ...r }));
let mockSession: SharedSession | null = null;
let mockSentInvites: WorkoutInvite[] = [];
const MOCK_PARTNERS: PartnerCandidate[] = [
  {
    user_id: 'u-mock-carlos',
    username: 'carlos_c',
    display_name: 'Carlos',
    sessions_together: 12,
    last_trained_at: new Date(Date.now() - 86_400_000).toISOString(),
  },
  {
    user_id: 'u-mock-laura',
    username: 'laura_fit',
    display_name: 'Laura',
    sessions_together: 3,
    last_trained_at: new Date(Date.now() - 5 * 86_400_000).toISOString(),
  },
  {
    user_id: 'u-mock-dani',
    username: 'dani_lifts',
    display_name: null,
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
    mockReceived = mockReceived.map((r) =>
      r.status === 'pending' ? { ...r, status: 'cancelled' } : r,
    );
    mockSent = mockSent.map((r) =>
      r.status === 'pending' ? { ...r, status: 'cancelled' } : r,
    );
    mockNearby = mockNearby.map((u) => ({ ...u, request_status: null }));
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

export async function listRequests(
  box: 'received' | 'sent',
  status?: RequestStatus,
): Promise<TrainingRequestItem[]> {
  if (USE_MOCKS) {
    await mockDelay(180);
    const source = box === 'received' ? mockReceived : mockSent;
    const filtered = status ? source.filter((r) => r.status === status) : source;
    return filtered.map((r) => ({ ...r }));
  }
  return apiClient.get<TrainingRequestItem[]>('/social/requests', {
    params: { box, status },
  });
}

export async function sendRequest(
  receiverId: string,
  message?: string,
): Promise<TrainingRequestItem> {
  if (USE_MOCKS) {
    await mockDelay(220);
    const target = mockNearby.find((u) => u.user_id === receiverId);
    if (!target) {
      throw {
        status: 409,
        code: 'RECEIVER_NOT_AVAILABLE',
        message: 'Ya no está disponible',
      };
    }
    if (!target.accepts_requests) {
      throw {
        status: 409,
        code: 'REQUESTS_DISABLED',
        message: 'No acepta solicitudes',
      };
    }
    if (target.request_status !== null) {
      throw {
        status: 409,
        code: 'REQUEST_ALREADY_PENDING',
        message: 'Ya hay una solicitud pendiente',
      };
    }

    const me = getMockAuthUser();
    const created: TrainingRequestItem = {
      id: `req-mock-${Date.now()}`,
      from: { user_id: me.id, username: me.username },
      to: { user_id: target.user_id, username: target.username },
      message: message?.trim() || null,
      status: 'pending',
      created_at: new Date().toISOString(),
      from_muscle_group: mockMuscleGroup?.name ?? null,
      distance_label: target.distance_label,
    };
    mockSent = [created, ...mockSent];
    mockNearby = mockNearby.map((u) =>
      u.user_id === receiverId ? { ...u, request_status: 'sent' } : u,
    );
    return created;
  }

  return apiClient.post<TrainingRequestItem>('/social/requests', {
    receiver_id: receiverId,
    message: message?.trim() || undefined,
  });
}

export async function acceptRequest(id: string): Promise<AcceptRequestResponse> {
  if (USE_MOCKS) {
    await mockDelay(220);
    const target = mockReceived.find((r) => r.id === id);
    if (!target || target.status !== 'pending') {
      throw {
        status: 409,
        code: 'REQUEST_NOT_PENDING',
        message: 'La solicitud ya no está disponible',
      };
    }
    mockReceived = mockReceived.map((r) =>
      r.id === id
        ? { ...r, status: 'accepted' }
        : r.status === 'pending'
          ? { ...r, status: 'cancelled' }
          : r,
    );
    mockSession = {
      id: `shared-mock-${Date.now()}`,
      partner: { ...target.from },
      started_at: new Date().toISOString(),
      partner_status: 'training',
      partner_progress: {
        workout_started_at: new Date(Date.now() - 23 * 60_000).toISOString(),
        exercises: [
          {
            name: 'Press banca',
            sets: [
              { weight_kg: 60, reps: 10, completed: true },
              { weight_kg: 70, reps: 8, completed: true },
              { weight_kg: 75, reps: 6, completed: true },
              { weight_kg: 75, reps: null, completed: false },
            ],
          },
          {
            name: 'Press inclinado con mancuernas',
            sets: [
              { weight_kg: 24, reps: 10, completed: true },
              { weight_kg: 24, reps: null, completed: false },
              { weight_kg: 24, reps: null, completed: false },
            ],
          },
          {
            name: 'Fondos en paralelas',
            sets: [
              { weight_kg: null, reps: null, completed: false },
              { weight_kg: null, reps: null, completed: false },
            ],
          },
        ],
        current_exercise: 'Press banca',
        completed_sets: 4,
        total_sets: 9,
        resting_until: new Date(Date.now() + 75_000).toISOString(),
        updated_at: new Date().toISOString(),
      },
    };
    return {
      request_id: id,
      status: 'accepted',
      shared_session_id: mockSession.id,
      partner: { ...target.from },
    };
  }
  return apiClient.post<AcceptRequestResponse>(`/social/requests/${id}/accept`);
}

export async function rejectRequest(id: string): Promise<{ status: 'rejected' }> {
  if (USE_MOCKS) {
    await mockDelay(180);
    mockReceived = mockReceived.map((r) =>
      r.id === id ? { ...r, status: 'rejected' } : r,
    );
    return { status: 'rejected' };
  }
  return apiClient.post<{ status: 'rejected' }>(`/social/requests/${id}/reject`);
}

export async function cancelRequest(id: string): Promise<{ status: 'cancelled' }> {
  if (USE_MOCKS) {
    await mockDelay(180);
    const req = mockSent.find((r) => r.id === id);
    mockSent = mockSent.map((r) =>
      r.id === id ? { ...r, status: 'cancelled' } : r,
    );
    if (req) {
      mockNearby = mockNearby.map((u) =>
        u.user_id === req.to.user_id ? { ...u, request_status: null } : u,
      );
    }
    return { status: 'cancelled' };
  }
  return apiClient.post<{ status: 'cancelled' }>(`/social/requests/${id}/cancel`);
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
      : MOCK_PARTNERS.filter((p) => p.sessions_together > 0);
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
    const target = MOCK_PARTNERS.find((p) => p.user_id === receiverId) ?? MOCK_PARTNERS[0];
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

