import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';
import { getMockAuthUser } from '@/core/auth';
import { addDays, startOfWeek } from '@/core/format';

import type {
  GroupCreatePayload,
  GroupDetail,
  GroupFeedResponse,
  GroupFeedWorkout,
  GroupListItem,
  GroupListResponse,
  GroupListScope,
  GroupRankingEntry,
  GroupUpdatePayload,
  GroupWeeklyRanking,
} from './types';

function makeInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

const MOCK_GROUPS: GroupDetail[] = [
  {
    id: 'grp-mock-1',
    name: 'Fuerza Córdoba',
    description: 'Grupo de entrenos de fuerza por las mañanas',
    is_public: true,
    invite_code: 'FUERZA26',
    created_by: 'u-mock-carlos',
    created_at: new Date(Date.now() - 10 * 86_400_000).toISOString(),
    updated_at: new Date(Date.now() - 86_400_000).toISOString(),
    member_count: 3,
    my_role: 'member',
    members: [
      {
        user: { id: 'u-mock-carlos', username: 'carlos_c', display_name: 'Carlos', avatar_url: null },
        role: 'admin',
        joined_at: new Date(Date.now() - 10 * 86_400_000).toISOString(),
      },
      {
        user: { id: 'u-mock-laura', username: 'laura_fit', display_name: 'Laura', avatar_url: null },
        role: 'member',
        joined_at: new Date(Date.now() - 7 * 86_400_000).toISOString(),
      },
    ],
  },
];

let mockGroupsState: GroupDetail[] = [...MOCK_GROUPS];

function toListItem(group: GroupDetail, userId: string): GroupListItem {
  const me = group.members.find((m) => m.user.id === userId) ?? null;
  const isMember = me !== null || group.my_role !== null;
  const myRole = me?.role ?? group.my_role ?? null;
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    is_public: group.is_public,
    member_count: group.members.length,
    is_member: isMember,
    my_role: myRole,
    invite_code: isMember ? group.invite_code : null,
    created_at: group.created_at,
  };
}

export async function listGroups(
  scope: GroupListScope = 'mine',
  query?: string,
  limit = 20,
  offset = 0,
): Promise<GroupListResponse> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const me = getMockAuthUser();
    const term = (query ?? '').trim().toLowerCase();
    const filtered = mockGroupsState.filter((g) => {
      const isMember = g.members.some((m) => m.user.id === me.id) || g.my_role !== null;
      if (scope === 'mine' && !isMember) return false;
      if (scope === 'discover' && !g.is_public) return false;
      if (term && !g.name.toLowerCase().includes(term)) return false;
      return true;
    });
    const page = filtered.slice(offset, offset + limit).map((g) => toListItem(g, me.id));
    return { items: page, total: filtered.length };
  }

  return apiClient.get<GroupListResponse>('/social/groups', {
    params: {
      scope,
      q: query?.trim() ? query.trim() : undefined,
      limit,
      offset,
    },
  });
}

export async function createGroup(payload: GroupCreatePayload): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(180);
    const me = getMockAuthUser();
    const now = new Date().toISOString();
    const created: GroupDetail = {
      id: `grp-mock-${Date.now()}`,
      name: payload.name.trim(),
      description: payload.description?.trim() || null,
      is_public: payload.is_public,
      invite_code: makeInviteCode(),
      created_by: me.id,
      created_at: now,
      updated_at: now,
      member_count: 1,
      my_role: 'admin',
      members: [
        {
          user: {
            id: me.id,
            username: me.username,
            display_name: me.display_name,
            avatar_url: me.avatar_url ?? null,
          },
          role: 'admin',
          joined_at: now,
        },
      ],
    };
    mockGroupsState = [created, ...mockGroupsState];
    return created;
  }

  return apiClient.post<GroupDetail>('/social/groups', payload);
}

export async function joinGroupByCode(inviteCode: string): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(160);
    const code = inviteCode.trim().toUpperCase();
    const target = mockGroupsState.find((g) => g.invite_code === code);
    if (!target) {
      throw { status: 404, code: 'INVALID_INVITE_CODE', message: 'Código de invitación no válido' };
    }
    return joinPublicGroup(target.id);
  }
  return apiClient.post<GroupDetail>('/social/groups/join', { invite_code: inviteCode });
}

export async function joinPublicGroup(groupId: string): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(160);
    const me = getMockAuthUser();
    const target = mockGroupsState.find((g) => g.id === groupId);
    if (!target) {
      throw { status: 404, code: 'GROUP_NOT_FOUND', message: 'Grupo no encontrado' };
    }
    if (!target.members.some((m) => m.user.id === me.id)) {
      target.members = [
        ...target.members,
        {
          user: {
            id: me.id,
            username: me.username,
            display_name: me.display_name,
            avatar_url: me.avatar_url ?? null,
          },
          role: 'member',
          joined_at: new Date().toISOString(),
        },
      ];
      target.member_count = target.members.length;
      target.my_role = 'member';
    }
    return { ...target };
  }
  return apiClient.post<GroupDetail>(`/social/groups/${groupId}/join`);
}

export async function getGroupDetail(groupId: string): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(140);
    const found = mockGroupsState.find((g) => g.id === groupId);
    if (!found) {
      throw { status: 404, code: 'GROUP_NOT_FOUND', message: 'Grupo no encontrado' };
    }
    return { ...found };
  }
  return apiClient.get<GroupDetail>(`/social/groups/${groupId}`);
}

export async function updateGroup(
  groupId: string,
  payload: GroupUpdatePayload,
): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const found = mockGroupsState.find((g) => g.id === groupId);
    if (!found) throw { status: 404, code: 'GROUP_NOT_FOUND', message: 'Grupo no encontrado' };
    if (payload.name !== undefined) found.name = payload.name;
    if (payload.description !== undefined) found.description = payload.description;
    if (payload.is_public !== undefined) found.is_public = payload.is_public;
    found.updated_at = new Date().toISOString();
    return { ...found };
  }
  return apiClient.patch<GroupDetail>(`/social/groups/${groupId}`, payload);
}

export async function regenerateInviteCode(groupId: string): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const found = mockGroupsState.find((g) => g.id === groupId);
    if (!found) throw { status: 404, code: 'GROUP_NOT_FOUND', message: 'Grupo no encontrado' };
    found.invite_code = makeInviteCode();
    return { ...found };
  }
  return apiClient.post<GroupDetail>(`/social/groups/${groupId}/invite-code/regenerate`);
}

export async function leaveGroup(groupId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(140);
    mockGroupsState = mockGroupsState.filter((g) => g.id !== groupId);
    return;
  }
  await apiClient.delete<void>(`/social/groups/${groupId}/members/me`);
}

export async function removeGroupMember(groupId: string, memberUserId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(140);
    const found = mockGroupsState.find((g) => g.id === groupId);
    if (found) {
      found.members = found.members.filter((m) => m.user.id !== memberUserId);
      found.member_count = found.members.length;
    }
    return;
  }
  await apiClient.delete<void>(`/social/groups/${groupId}/members/${memberUserId}`);
}

export async function deleteGroup(groupId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(140);
    mockGroupsState = mockGroupsState.filter((g) => g.id !== groupId);
    return;
  }
  await apiClient.delete<void>(`/social/groups/${groupId}`);
}

export async function getGroupFeed(
  groupId: string,
  limit = 20,
  offset = 0,
): Promise<GroupFeedResponse> {
  if (USE_MOCKS) {
    await mockDelay(160);
    const now = Date.now();
    const items: GroupFeedWorkout[] = [
      {
        workout_id: 'w-mock-feed-1',
        user: { id: 'u-mock-carlos', username: 'carlos_c', display_name: 'Carlos', avatar_url: null },
        routine_name: 'Empuje A',
        started_at: new Date(now - 3 * 3_600_000).toISOString(),
        finished_at: new Date(now - 2 * 3_600_000).toISOString(),
        duration_seconds: 3420,
        exercise_count: 2,
        completed_sets: 6,
        total_volume_kg: 3240,
        exercises: [
          {
            id: 1,
            name: 'Press banca',
            muscle_group: { id: 1, name: 'Pecho' },
            completed_sets: 3,
            total_volume_kg: 2160,
            max_weight_kg: 80,
          },
          {
            id: 2,
            name: 'Press militar',
            muscle_group: { id: 3, name: 'Hombro' },
            completed_sets: 3,
            total_volume_kg: 1080,
            max_weight_kg: 45,
          },
        ],
      },
    ];
    return { items: items.slice(offset, offset + limit), total: items.length };
  }

  return apiClient.get<GroupFeedResponse>(`/social/groups/${groupId}/feed`, {
    params: { limit, offset },
  });
}

export async function getGroupWeeklyRanking(
  groupId: string,
  weekOffset = 0,
): Promise<GroupWeeklyRanking> {
  if (USE_MOCKS) {
    await mockDelay(160);
    const monday = addDays(startOfWeek(new Date()), weekOffset * 7);
    const sunday = addDays(monday, 6);
    const group = mockGroupsState.find((g) => g.id === groupId);
    const items: GroupRankingEntry[] = (group?.members ?? []).map((member, index) => ({
      rank: index + 1,
      user: member.user,
      role: member.role,
      workouts_count: index === 0 ? 3 : 1,
      total_volume_kg: index === 0 ? 9400 : 3240,
      total_duration_seconds: index === 0 ? 9800 : 3420,
    }));
    return {
      group_id: groupId,
      week_start: monday.toISOString().slice(0, 10),
      week_end: sunday.toISOString().slice(0, 10),
      items,
    };
  }

  return apiClient.get<GroupWeeklyRanking>(`/social/groups/${groupId}/ranking`, {
    params: { week_offset: weekOffset },
  });
}
