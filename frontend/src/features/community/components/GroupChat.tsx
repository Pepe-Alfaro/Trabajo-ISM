import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isApiError } from '@/core/api';
import { ActionSheet, type ActionSheetOption, useToast } from '@/core/components';
import { daysBetween, formatDayMonth, formatTime, isSameDay } from '@/core/format';
import { haptics } from '@/core/haptics';
import { useReducedMotion } from '@/core/hooks';
import { font, useTheme } from '@/core/theme';

import type { PendingMessage } from '../chatOutbox';
import type { GroupChatState } from '../hooks/useGroupChat';
import { personName } from '../personName';
import type { GroupMessage, UserCard } from '../types';
import { LoadError } from './LoadError';
import { PersonLink } from './PersonLink';

const MAX_LENGTH = 1000;
const SHOW_EVENT = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const HIDE_EVENT = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

type Row = {
  key: string;
  text: string;
  date: Date;
  author: UserCard | null;
  message: GroupMessage | null;
  pending: PendingMessage | null;
  day: string | null;
  first: boolean;
};

function dayLabel(date: Date): string {
  const days = daysBetween(date, new Date());
  if (days <= 0) return 'Hoy';
  if (days === 1) return 'Ayer';
  return formatDayMonth(date);
}

function buildRows(
  messages: GroupMessage[],
  pending: PendingMessage[],
  hasMore: boolean,
  userId: string | undefined,
): Row[] {
  const rows: Row[] = [
    ...pending.map((item) => ({
      key: item.client_id,
      text: item.text,
      date: new Date(item.created_at),
      author: null,
      message: null,
      pending: item,
      day: null,
      first: false,
    })),
    ...messages.map((item) => ({
      key: item.client_id,
      text: item.text,
      date: new Date(item.created_at),
      author: item.user.user_id === userId ? null : item.user,
      message: item,
      pending: null,
      day: null,
      first: false,
    })),
  ];
  return rows.map((row, index) => {
    const older = rows[index + 1];
    const newDay = older ? !isSameDay(older.date, row.date) : !hasMore;
    return {
      ...row,
      day: newDay ? dayLabel(row.date) : null,
      first: newDay || !older || older.author?.user_id !== row.author?.user_id,
    };
  });
}

export function GroupChat({
  chat,
  userId,
  isAdmin,
  draftRef,
  onPressUser,
}: {
  chat: GroupChatState;
  userId: string | undefined;
  isAdmin: boolean;
  draftRef: React.RefObject<string>;
  onPressUser: (user: UserCard) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const reducedMotion = useReducedMotion();
  const listRef = useRef<FlatList<Row>>(null);
  const [selected, setSelected] = useState<Row | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [awayFromEnd, setAwayFromEnd] = useState(false);
  const { messages, pending, hasMore } = chat;

  const rows = useMemo(
    () => buildRows(messages ?? [], pending, hasMore, userId),
    [messages, pending, hasMore, userId],
  );

  const scrollToEnd = () => listRef.current?.scrollToOffset({ offset: 0, animated: !reducedMotion });

  const handleRemove = async (message: GroupMessage) => {
    try {
      await chat.remove(message);
    } catch (error) {
      showToast({
        message: isApiError(error) ? error.message : 'No se pudo borrar el mensaje',
        type: 'error',
      });
    }
  };

  const options: ActionSheetOption[] = [];
  if (selected) {
    const { message, pending: unsent, text } = selected;
    options.push({
      label: 'Copiar',
      icon: 'copy-outline',
      onPress: () => void Clipboard.setStringAsync(text),
    });
    if (message && (message.user.user_id === userId || isAdmin)) {
      options.push({
        label: 'Borrar',
        icon: 'trash-outline',
        tone: 'danger',
        onPress: () => void handleRemove(message),
      });
    }
    if (unsent?.status === 'failed') {
      options.push({
        label: 'Descartar',
        icon: 'trash-outline',
        tone: 'danger',
        onPress: () => chat.discard(unsent.client_id),
      });
    }
  }

  const renderRow = ({ item }: { item: Row }) => {
    const mine = item.author === null;
    const failed = item.pending?.status === 'failed';
    const sending = item.pending?.status === 'sending';
    const name = item.author ? personName(item.author) : null;
    return (
      <View style={item.first ? styles.firstOfRun : styles.inRun}>
        {item.day ? (
          <Text style={[styles.day, { color: colors.textMuted }]}>{item.day}</Text>
        ) : null}
        {item.first && name ? (
          <Text style={[styles.author, { color: colors.textSecondary }]} numberOfLines={1}>
            {name}
          </Text>
        ) : null}
        <View style={[styles.line, mine ? styles.lineMine : null]}>
          {item.author ? (
            <View style={styles.avatar}>
              {item.first ? (
                <PersonLink user={item.author} size={30} onPress={onPressUser} />
              ) : null}
            </View>
          ) : null}
          <Pressable
            onLongPress={() => {
              if (sending) return;
              haptics.tap();
              setSelected(item);
              setMenuOpen(true);
            }}
            accessibilityLabel={`${name ?? 'Tú'}, ${formatTime(item.date)}: ${item.text}`}
            accessibilityHint="Mantén pulsado para ver opciones"
            style={({ pressed }) => [
              styles.bubble,
              {
                backgroundColor: mine ? colors.primary : colors.surface,
                opacity: pressed || sending ? 0.6 : 1,
              },
            ]}
          >
            <Text style={[styles.text, { color: mine ? colors.primaryText : colors.text }]}>
              {item.text}
            </Text>
          </Pressable>
          <Text style={[styles.time, { color: colors.textMuted }]}>{formatTime(item.date)}</Text>
        </View>
        {failed && item.pending ? (
          <Pressable
            onPress={() => item.pending && chat.retry(item.pending)}
            accessibilityRole="button"
            accessibilityLabel="Reintentar"
            hitSlop={8}
            style={styles.failed}
          >
            <Ionicons name="alert-circle" size={15} color={colors.danger} />
            <Text style={[styles.failedText, { color: colors.danger }]}>
              No enviado · Reintentar
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.flex}>
      <View style={styles.flex}>
        {messages === null && rows.length === 0 ? (
          chat.failed ? (
            <LoadError onRetry={() => void chat.reload()} />
          ) : (
            <ActivityIndicator color={colors.textMuted} style={styles.loader} />
          )
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="chatbubbles-outline" size={32} color={colors.textMuted} />
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              Aún no hay mensajes
            </Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            inverted
            data={rows}
            keyExtractor={(row) => row.key}
            renderItem={renderRow}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
            onScroll={(event) => setAwayFromEnd(event.nativeEvent.contentOffset.y > 240)}
            scrollEventThrottle={100}
            onEndReached={() => {
              if (hasMore) void chat.loadOlder();
            }}
            onEndReachedThreshold={0.4}
          />
        )}
        {awayFromEnd && rows.length > 0 ? (
          <Pressable
            onPress={scrollToEnd}
            accessibilityRole="button"
            accessibilityLabel="Ir al último mensaje"
            style={[styles.toEnd, { backgroundColor: colors.surfaceStrong }]}
          >
            <Ionicons name="chevron-down" size={22} color={colors.text} />
          </Pressable>
        ) : null}
      </View>

      <Composer
        draftRef={draftRef}
        onSend={(text) => {
          chat.send(text);
          scrollToEnd();
        }}
      />

      <ActionSheet visible={menuOpen} options={options} onClose={() => setMenuOpen(false)} />
    </View>
  );
}

function Composer({
  draftRef,
  onSend,
}: {
  draftRef: React.RefObject<string>;
  onSend: (text: string) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(() => draftRef.current);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const canSend = text.trim().length > 0;

  useEffect(() => {
    const opened = Keyboard.addListener(SHOW_EVENT, () => setKeyboardOpen(true));
    const closed = Keyboard.addListener(HIDE_EVENT, () => setKeyboardOpen(false));
    return () => {
      opened.remove();
      closed.remove();
    };
  }, []);

  const changeText = (next: string) => {
    draftRef.current = next;
    setText(next);
  };

  const handleSend = () => {
    if (!canSend) return;
    changeText('');
    onSend(text);
  };

  return (
    <View
      style={[
        styles.composer,
        {
          borderTopColor: colors.border,
          paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 8),
        },
      ]}
    >
      <TextInput
        value={text}
        onChangeText={changeText}
        placeholder="Mensaje"
        placeholderTextColor={colors.textFaint}
        accessibilityLabel="Mensaje"
        multiline
        maxLength={MAX_LENGTH}
        selectionColor={colors.primary}
        cursorColor={colors.primary}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface }]}
      />
      <Pressable
        onPress={handleSend}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel="Enviar"
        style={[
          styles.send,
          { backgroundColor: canSend ? colors.primary : colors.surfaceStrong },
        ]}
      >
        <Ionicons
          name="arrow-up"
          size={22}
          color={canSend ? colors.primaryText : colors.textMuted}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  loader: {
    paddingVertical: 40,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyText: {
    ...font('500'),
    fontSize: 15,
  },
  firstOfRun: {
    marginTop: 12,
  },
  inRun: {
    marginTop: 3,
  },
  day: {
    ...font('600'),
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  author: {
    ...font('600'),
    fontSize: 12,
    marginLeft: 50,
    marginBottom: 3,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  lineMine: {
    flexDirection: 'row-reverse',
  },
  avatar: {
    width: 30,
    alignSelf: 'flex-start',
  },
  bubble: {
    maxWidth: '72%',
    flexShrink: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  text: {
    ...font('400'),
    fontSize: 16,
    lineHeight: 21,
  },
  time: {
    ...font('400'),
    fontSize: 11,
    marginBottom: 3,
  },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 4,
    marginTop: 4,
  },
  failedText: {
    ...font('500'),
    fontSize: 12,
  },
  toEnd: {
    position: 'absolute',
    right: 14,
    bottom: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    ...font('400'),
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    borderRadius: 21,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 16,
  },
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
