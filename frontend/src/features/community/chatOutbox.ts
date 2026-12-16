import { create } from 'zustand';

import { sendGroupMessage } from './groupsApi';

export type PendingMessage = {
  client_id: string;
  text: string;
  created_at: string;
  status: 'sending' | 'failed' | 'delivered';
};

type Outbox = { items: Record<string, PendingMessage[]> };

const EMPTY: PendingMessage[] = [];
const useOutbox = create<Outbox>(() => ({ items: {} }));
const queues = new Map<string, Promise<void>>();

function update(key: string, change: (items: PendingMessage[]) => PendingMessage[]) {
  useOutbox.setState(({ items }) => {
    const current = items[key] ?? EMPTY;
    const next = change(current);
    return next === current ? { items } : { items: { ...items, [key]: next } };
  });
}

function setStatus(key: string, clientId: string, status: PendingMessage['status']) {
  update(key, (items) =>
    items.map((item) => (item.client_id === clientId ? { ...item, status } : item)),
  );
}

function newClientId(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );
}

function enqueue(key: string, groupId: string, { client_id, text }: PendingMessage) {
  const previous = queues.get(key) ?? Promise.resolve();
  const delivery = previous.then(async () => {
    try {
      await sendGroupMessage(groupId, client_id, text);
      setStatus(key, client_id, 'delivered');
    } catch {
      setStatus(key, client_id, 'failed');
    }
  });
  queues.set(key, delivery);
  return delivery;
}

export function usePendingMessages(key: string): PendingMessage[] {
  return useOutbox((state) => state.items[key] ?? EMPTY);
}

export function deliveredIds(key: string): string[] {
  return (useOutbox.getState().items[key] ?? EMPTY)
    .filter((item) => item.status === 'delivered')
    .map((item) => item.client_id);
}

export function discardMessages(key: string, clientIds: string[]) {
  const ids = new Set(clientIds);
  update(key, (items) =>
    items.some((item) => ids.has(item.client_id))
      ? items.filter((item) => !ids.has(item.client_id))
      : items,
  );
}

export function sendMessage(key: string, groupId: string, text: string): Promise<void> {
  const item: PendingMessage = {
    client_id: newClientId(),
    text: text.trim(),
    created_at: new Date().toISOString(),
    status: 'sending',
  };
  update(key, (items) => [item, ...items]);
  return enqueue(key, groupId, item);
}

export function retryMessage(key: string, groupId: string, item: PendingMessage): Promise<void> {
  setStatus(key, item.client_id, 'sending');
  return enqueue(key, groupId, item);
}
