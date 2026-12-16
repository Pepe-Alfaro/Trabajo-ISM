import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isApiError } from '@/core/api';

import {
  deliveredIds,
  discardMessages,
  type PendingMessage,
  retryMessage,
  sendMessage,
  usePendingMessages,
} from '../chatOutbox';
import {
  deleteGroupMessage,
  listGroupMessages,
  markGroupRead,
} from '../groupsApi';
import type { GroupMessage } from '../types';

const POLL_MS = 3_000;
const PAGE_SIZE = 30;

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
  const outboxKey = `${userId}:${groupId}`;
  const pending = usePendingMessages(outboxKey);
  const [messages, setMessages] = useState<GroupMessage[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [readId, setReadId] = useState(0);
  const [focused, setFocused] = useState(false);
  const messagesRef = useRef<GroupMessage[]>([]);
  const changeRef = useRef(0);
  const loadingRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const sentReadRef = useRef(0);
  const settledRef = useRef<string[]>([]);
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;

  const store = useCallback((next: GroupMessage[]) => {
    changeRef.current += 1;
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const change = changeRef.current;
    const delivered = deliveredIds(outboxKey);
    try {
      const page = await listGroupMessages(groupId, PAGE_SIZE);
      if (change !== changeRef.current) return;
      const newestKnown = messagesRef.current[0]?.id ?? 0;
      const oldest = page.items[page.items.length - 1]?.id ?? 0;
      const connected = page.has_more && oldest <= newestKnown;
      const older = connected ? messagesRef.current.filter((item) => item.id < oldest) : [];
      store([...page.items, ...older]);
      settledRef.current = [...delivered, ...page.items.map((message) => message.client_id)];
      setReadId((prev) => Math.max(prev, page.last_read_id));
      if (older.length === 0) setHasMore(page.has_more);
      setFailed(false);
    } catch (error) {
      if (isApiError(error) && error.status === 404) onUnavailableRef.current();
      setFailed(true);
    } finally {
      loadingRef.current = false;
    }
  }, [groupId, outboxKey, store]);

  useEffect(() => discardMessages(outboxKey, settledRef.current), [outboxKey, messages]);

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

  useEffect(() => {
    const newestId = messages?.[0]?.id ?? 0;
    if (!reading || !focused || newestId === 0) return;
    setReadId((prev) => Math.max(prev, newestId));
    if (newestId <= sentReadRef.current) return;
    const previous = sentReadRef.current;
    sentReadRef.current = newestId;
    markGroupRead(groupId, newestId).catch(() => {
      sentReadRef.current = previous;
    });
  }, [reading, focused, messages, groupId]);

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

  const send = (text: string) => {
    void sendMessage(outboxKey, groupId, text).then(load);
  };

  const retry = (item: PendingMessage) => {
    void retryMessage(outboxKey, groupId, item).then(load);
  };

  const discard = (clientId: string) => discardMessages(outboxKey, [clientId]);

  const remove = async (message: GroupMessage) => {
    await deleteGroupMessage(groupId, message.id);
    store(messagesRef.current.filter((item) => item.id !== message.id));
  };

  const unread = (messages ?? []).filter(
    (message) => message.id > readId && message.user.user_id !== userId,
  ).length;

  const unsettled = useMemo(() => {
    const arrived = new Set(messages?.map((message) => message.client_id));
    return pending.filter((item) => !arrived.has(item.client_id));
  }, [messages, pending]);

  return {
    messages,
    pending: unsettled,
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
