import type { UserCard } from './types';

export function personName(user: UserCard): string {
  return user.display_name || `@${user.username}`;
}

export function shortPersonName(user: UserCard): string {
  return user.display_name?.trim().split(/\s+/)[0] || `@${user.username}`;
}
