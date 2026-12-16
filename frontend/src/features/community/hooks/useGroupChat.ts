import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isApiError } from '@/core/api';

import {
  deleteGroupMessage,
  listGroupMessages,
  markGroupRead,
  sendGroupMessage,
} from '../groupsApi';
import type { GroupMessage } from '../types';

const POLL_MS = 3_000;
const PAGE_SIZE = 30;

export type PendingMessage = {
  client_id: string;
  text: string;
  created_at: string;
  failed: boolean;
};

function newClientId(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );
}

export function useGroupChat({
  groupId,
  userId,
  reading,
  onUnavailable,
}: {
  groupId: string;
  userId: string | undefined;
  reading: boolean;
  onUnavailable: () => void;
}) {
  const [messages, setMessages] = useState<GroupMessage[] | null>(null);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [readId, setReadId] = useState(0);
  const [focused, setFocused] = useState(false);
  const messagesRef = useRef<GroupMessage[]>([]);
  const changeRef = useRef(0);
  const loadingRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const sentReadRef = useRef(0);
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;

  const store = useCallback((next: GroupMessage[]) => {
    changeRef.current += 1;
    messagesRef.current = next;
    setMessages(next);
    const arrived = new Set(next.map((message) => message.client_id));
    setPending((prev) =>
      prev.some((item) => arrived.has(item.client_id))
        ? prev.filter((item) => !arrived.has(item.client_id))
        : prev,
    );
  }, []);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const change = changeRef.current;
    try {
      const page = await listGroupMessages(groupId, PAGE_SIZE);
      if (change !== changeRef.current) return;
      const newestKnown = messagesRef.current[0]?.id ?? 0;
      const oldest = page.items[page.items.length - 1]?.id ?? 0;
      const connected = page.has_more && oldest <= newestKnown;
      const older = connected ? messagesRef.current.filter((item) => item.id < oldest) : [];
      store([...page.items, ...older]);
      if (older.length === 0) setHasMore(page.has_more);
      setFailed(false);
    } catch (error) {
      if (isApiError(error) && error.status === 404) onUnavailableRef.current();
      setFailed(true);
    } finally {
      loadingRef.current = false;
    }
  }, [groupId, store]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      void load();
      const intervalId = setInterval(() => {
        if (AppState.currentState !== 'background') void load();
      }, POLL_MS);
      return () => {
        setFocused(false);
        clearInterval(intervalId);
      };
    }, [load]),
  );

  const newestId = messages?.[0]?.id ?? 0;
  useEffect(() => {
    if (!reading || !focused || newestId === 0) return;
    setReadId((prev) => Math.max(prev, newestId));
    if (newestId <= sentReadRef.current) return;
    const previous = sentReadRef.current;
    sentReadRef.current = newestId;
    markGroupRead(groupId, newestId).catch(() => {
      sentReadRef.current = previous;
    });
  }, [reading, focused, newestId, groupId]);

  const loadOlder = useCallback(async () => {
    const oldest = messagesRef.current[messagesRef.current.length - 1]?.id;
    if (!oldest || loadingOlderRef.current) return;
    loadingOlderRef.current = true;
    try {
      const page = await listGroupMessages(groupId, PAGE_SIZE, oldest);
      const current = messagesRef.current;
      if (current[current.length - 1]?.id !== oldest) return;
      store([...current, ...page.items]);
      setHasMore(page.has_more);
    } catch {
      return;
    } finally {
      loadingOlderRef.current = false;
    }
  }, [groupId, store]);

  const deliver = async (item: PendingMessage) => {
    try {
      const sent = await sendGroupMessage(groupId, item.client_id, item.text);
      const rest = messagesRef.current.filter((message) => message.id !== sent.id);
      store([...rest, sent].sort((a, b) => b.id - a.id));
    } catch {
      setPending((prev) =>
        prev.map((entry) =>
          entry.client_id === item.client_id ? { ...entry, failed: true } : entry,
        ),
      );
    }
  };

  const send = (text: string) => {
    const item: PendingMessage = {
      client_id: newClientId(),
      text: text.trim(),
      created_at: new Date().toISOString(),
      failed: false,
    };
    setPending((prev) => [item, ...prev]);
    void deliver(item);
  };

  const retry = (item: PendingMessage) => {
    const again = { ...item, failed: false };
    setPending((prev) =>
      prev.map((entry) => (entry.client_id === item.client_id ? again : entry)),
    );
    void deliver(again);
  };

  const discard = (clientId: string) =>
    setPending((prev) => prev.filter((item) => item.client_id !== clientId));

  const remove = async (message: GroupMessage) => {
    await deleteGroupMessage(groupId, message.id);
    store(messagesRef.current.filter((item) => item.id !== message.id));
  };

  const unread = (messages ?? []).filter(
    (message) => message.id > readId && message.user.user_id !== userId,
  ).length;

  return {
    messages,
    pending,
    hasMore,
    failed,
    unread,
    reload: load,
    loadOlder,
    send,
    retry,
    discard,
    remove,
  };
}

export type GroupChatState = ReturnType<typeof useGroupChat>;
