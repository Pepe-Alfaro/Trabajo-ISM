import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';
import { getMockAuthUser } from '@/core/auth';
import { addDays, startOfWeek } from '@/core/format';

import { listFriends } from './api';
import type {
  GroupCandidate,
  GroupCreatePayload,
  GroupDetail,
  GroupFeedResponse,
  GroupInvite,
  GroupListItem,
  GroupMessage,
  GroupMessagesPage,
  GroupWeeklyRanking,
  UserCard,
} from './types';

const MOCK_CARLOS: UserCard = {
  user_id: 'u-mock-carlos',
  username: 'carlos_c',
  display_name: 'Carlos',
  avatar_url: null,
};

let mockGroups: GroupDetail[] = [];
let mockMessages: (GroupMessage & { group_id: string })[] = [];
let mockInvites: GroupInvite[] = [
  {
    id: 'inv-mock-1',
    group_id: 'grp-mock-1',
    group_name: 'Los de las 8',
    member_count: 1,
    sender: MOCK_CARLOS,
    created_at: new Date().toISOString(),
  },
];

function mockMe(): UserCard {
  const me = getMockAuthUser();
  return {
    user_id: me.id,
    username: me.username,
    display_name: me.display_name,
    avatar_url: me.avatar_url ?? null,
  };
}

function findMockGroup(groupId: string): GroupDetail {
  const group = mockGroups.find((item) => item.id === groupId);
  if (!group) throw { status: 404, code: 'GROUP_NOT_FOUND', message: 'Grupo no encontrado' };
  return group;
}

function addMockGroup(id: string, name: string, role: 'admin' | 'member', others: UserCard[]) {
  const now = new Date().toISOString();
  const members = [
    ...others.map((user) => ({ user, role: 'admin' as const, joined_at: now })),
    { user: mockMe(), role, joined_at: now },
  ];
  const group: GroupDetail = {
    id,
    name,
    member_count: members.length,
    my_role: role,
    created_at: now,
    members,
  };
  mockGroups = [...mockGroups, group];
  return group;
}

export async function listGroups(): Promise<GroupListItem[]> {
  if (USE_MOCKS) {
    await mockDelay(150);
    return mockGroups.map((group) => ({
      ...group,
      unread_count: 0,
      last_message: mockMessages.find((item) => item.group_id === group.id) ?? null,
    }));
  }
  return apiClient.get<GroupListItem[]>('/social/groups');
}

export async function createGroup(payload: GroupCreatePayload): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(180);
    return addMockGroup(`grp-mock-${Date.now()}`, payload.name, 'admin', []);
  }
  return apiClient.post<GroupDetail>('/social/groups', payload);
}

export async function getGroupDetail(groupId: string): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(140);
    return { ...findMockGroup(groupId) };
  }
  return apiClient.get<GroupDetail>(`/social/groups/${groupId}`);
}

export async function renameGroup(groupId: string, name: string): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(150);
    return Object.assign(findMockGroup(groupId), { name });
  }
  return apiClient.patch<GroupDetail>(`/social/groups/${groupId}`, { name });
}

export async function deleteGroup(groupId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(140);
    mockGroups = mockGroups.filter((group) => group.id !== groupId);
    return;
  }
  await apiClient.delete<void>(`/social/groups/${groupId}`);
}

export async function leaveGroup(groupId: string): Promise<void> {
  if (USE_MOCKS) return deleteGroup(groupId);
  await apiClient.delete<void>(`/social/groups/${groupId}/members/me`);
}

export async function removeGroupMember(groupId: string, userId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(140);
    const group = findMockGroup(groupId);
    group.members = group.members.filter((member) => member.user.user_id !== userId);
    group.member_count = group.members.length;
    return;
  }
  await apiClient.delete<void>(`/social/groups/${groupId}/members/${userId}`);
}

export async function listGroupCandidates(groupId: string): Promise<GroupCandidate[]> {
  if (USE_MOCKS) {
    const friends = await listFriends();
    return friends.map((friend) => ({ ...friend, invited: false }));
  }
  return apiClient.get<GroupCandidate[]>(`/social/groups/${groupId}/candidates`);
}

export async function inviteToGroup(groupId: string, friendIds: string[]): Promise<void> {
  if (USE_MOCKS) return mockDelay(150);
  await apiClient.post<void>(`/social/groups/${groupId}/invites`, { friend_ids: friendIds });
}

export async function listGroupInvites(): Promise<GroupInvite[]> {
  if (USE_MOCKS) {
    await mockDelay(120);
    return [...mockInvites];
  }
  return apiClient.get<GroupInvite[]>('/social/groups/invites');
}

export async function acceptGroupInvite(invite: GroupInvite): Promise<GroupDetail> {
  if (USE_MOCKS) {
    await mockDelay(150);
    mockInvites = mockInvites.filter((item) => item.id !== invite.id);
    return addMockGroup(invite.group_id, invite.group_name, 'member', [invite.sender]);
  }
  return apiClient.post<GroupDetail>(`/social/groups/invites/${invite.id}/accept`);
}

export async function rejectGroupInvite(inviteId: string): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(120);
    mockInvites = mockInvites.filter((item) => item.id !== inviteId);
    return;
  }
  await apiClient.post<void>(`/social/groups/invites/${inviteId}/reject`);
}

export async function listGroupMessages(
  groupId: string,
  limit: number,
  before?: number,
): Promise<GroupMessagesPage> {
  if (USE_MOCKS) {
    await mockDelay(120);
    const items = mockMessages.filter(
      (item) => item.group_id === groupId && (before === undefined || item.id < before),
    );
    return { items: items.slice(0, limit), has_more: items.length > limit, last_read_id: 0 };
  }
  return apiClient.get<GroupMessagesPage>(`/social/groups/${groupId}/messages`, {
    params: { limit, before },
  });
}

export async function sendGroupMessage(
  groupId: string,
  clientId: string,
  text: string,
): Promise<GroupMessage> {
  if (USE_MOCKS) {
    await mockDelay(150);
    const message = {
      id: (mockMessages[0]?.id ?? 0) + 1,
      group_id: groupId,
      client_id: clientId,
      user: mockMe(),
      text,
      created_at: new Date().toISOString(),
    };
    mockMessages = [message, ...mockMessages];
    return message;
  }
  return apiClient.post<GroupMessage>(`/social/groups/${groupId}/messages`, {
    client_id: clientId,
    text,
  });
}

export async function deleteGroupMessage(groupId: string, messageId: number): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(120);
    mockMessages = mockMessages.filter((item) => item.id !== messageId);
    return;
  }
  await apiClient.delete<void>(`/social/groups/${groupId}/messages/${messageId}`);
}

export async function markGroupRead(groupId: string, messageId: number): Promise<void> {
  if (USE_MOCKS) return;
  await apiClient.put<void>(`/social/groups/${groupId}/messages/read`, { message_id: messageId });
}

export async function getGroupFeed(
  groupId: string,
  limit: number,
  offset: number,
): Promise<GroupFeedResponse> {
  if (USE_MOCKS) {
    await mockDelay(160);
    const item = {
      workout_id: 'w-mock-feed-1',
      user: MOCK_CARLOS,
      routine_name: 'Empuje',
      finished_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      duration_seconds: 3420,
      completed_sets: 3,
      total_volume_kg: 2160,
      exercises: [
        {
          id: 1,
          name: 'Press banca con barra',
          muscle_group: { id: 1, name: 'Pecho' },
          completed_sets: 3,
          total_volume_kg: 2160,
          max_weight_kg: 80,
        },
      ],
    };
    return { items: [item].slice(offset, offset + limit), total: 1 };
  }
  return apiClient.get<GroupFeedResponse>(`/social/groups/${groupId}/feed`, {
    params: { limit, offset },
  });
}

export async function getGroupWeeklyRanking(
  groupId: string,
  weekOffset: number,
): Promise<GroupWeeklyRanking> {
  if (USE_MOCKS) {
    await mockDelay(160);
    const monday = addDays(startOfWeek(new Date()), weekOffset * 7);
    const toDate = (date: Date) =>
      [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((part) => String(part).padStart(2, '0'))
        .join('-');
    return {
      week_start: toDate(monday),
      week_end: toDate(addDays(monday, 6)),
      has_previous: false,
      items: findMockGroup(groupId).members.map((member) => ({
        rank: 1,
        user: member.user,
        workouts_count: 1,
        total_volume_kg: 2160,
        total_duration_seconds: 3420,
      })),
    };
  }
  return apiClient.get<GroupWeeklyRanking>(`/social/groups/${groupId}/ranking`, {
    params: { week_offset: weekOffset },
  });
}
