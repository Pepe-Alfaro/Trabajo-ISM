import { File } from 'expo-file-system';

import { apiClient, USE_MOCKS } from '@/core/api';
import { mockDelay } from '@/core/api/mock';
import { getMockAuthUser, updateMockAuthUser } from '@/core/auth';

import type {
  ChangePasswordPayload,
  DeleteAccountPayload,
  UpdateProfilePayload,
  UserProfile,
} from './types';

function toProfile(user: ReturnType<typeof getMockAuthUser>): UserProfile {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    display_name: user.display_name,
    height_cm: user.height_cm ?? null,
    weight_kg: user.weight_kg ?? null,
    accepts_requests: user.accepts_requests ?? true,
    shares_workouts: user.shares_workouts ?? true,
    created_at: user.created_at ?? '2026-11-01T10:00:00Z',
    avatar_url: user.avatar_url ?? null,
  };
}

export async function getProfile(): Promise<UserProfile> {
  if (USE_MOCKS) {
    await mockDelay(180);
    return toProfile(getMockAuthUser());
  }
  return apiClient.get<UserProfile>('/users/me');
}

export async function updateProfile(payload: UpdateProfilePayload): Promise<UserProfile> {
  if (USE_MOCKS) {
    await mockDelay(220);
    const current = getMockAuthUser();
    const updated: UserProfile = {
      ...toProfile(current),
      ...payload,
    };
    updateMockAuthUser(updated);
    return updated;
  }
  return apiClient.patch<UserProfile>('/users/me', payload);
}

export async function changePassword(payload: ChangePasswordPayload): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(220);
    if (!payload.current_password) {
      throw {
        status: 403,
        code: 'WRONG_PASSWORD',
        message: 'Contraseña incorrecta',
        field: 'current_password',
      };
    }
    return;
  }
  await apiClient.put<void>('/users/me/password', payload);
}

export async function deleteAccount(payload: DeleteAccountPayload): Promise<void> {
  if (USE_MOCKS) {
    await mockDelay(250);
    if (!payload.password) {
      throw {
        status: 403,
        code: 'WRONG_PASSWORD',
        message: 'Contraseña incorrecta',
        field: 'password',
      };
    }
    return;
  }
  await apiClient.deleteWithBody<void>('/users/me', payload);
}

export async function uploadAvatar(uri: string): Promise<UserProfile> {
  if (USE_MOCKS) {
    await mockDelay(400);
    updateMockAuthUser({ ...getMockAuthUser(), avatar_url: uri });
    return toProfile(getMockAuthUser());
  }
  const form = new FormData();
  if (uri.startsWith('data:') || uri.startsWith('blob:')) {
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, 'avatar.jpg');
  } else {
    form.append('file', new File(uri), 'avatar.jpg');
  }
  return apiClient.put<UserProfile>('/users/me/avatar', form);
}

export async function removeAvatar(): Promise<UserProfile> {
  if (USE_MOCKS) {
    await mockDelay(200);
    updateMockAuthUser({ ...getMockAuthUser(), avatar_url: null });
    return toProfile(getMockAuthUser());
  }
  return apiClient.delete<UserProfile>('/users/me/avatar');
}

