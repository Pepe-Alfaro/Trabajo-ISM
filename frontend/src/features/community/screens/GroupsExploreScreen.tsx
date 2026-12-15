import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import {
  Button,
  IconButton,
  NavBar,
  Overline,
  Screen,
  SearchField,
  TextField,
  useToast,
} from '@/core/components';
import { pluralize } from '@/core/format';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

import { CreateGroupSheet } from '../components/CreateGroupModal';
import { PillButton } from '../components/PersonRow';
import { joinGroupByCode, joinPublicGroup, listGroups } from '../groupsApi';
import type { GroupListItem } from '../types';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

const SEARCH_DEBOUNCE_MS = 300;

export function GroupsExploreScreen(): React.JSX.Element {
  const navigation = useNavigation<NavProp>();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [inviteCode, setInviteCode] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState<GroupListItem[] | null>(null);
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const loadPublicGroups = useCallback(async (searchText: string) => {
    try {
      const res = await listGroups('discover', searchText, 30, 0);
      setGroups(res.items);
    } catch {
      setGroups((prev) => prev ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadPublicGroups(query);
    }, [loadPublicGroups, query]),
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPublicGroups(query);
    }, query.trim() ? SEARCH_DEBOUNCE_MS : 0);
    return () => clearTimeout(timer);
  }, [loadPublicGroups, query]);

  const handleJoinCode = async () => {
    const cleaned = inviteCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      setCodeError('Introduce un código válido');
      return;
    }
    setCodeError(null);
    setJoiningCode(true);
    try {
      const joined = await joinGroupByCode(cleaned);
      setInviteCode('');
      showToast({ message: `Te uniste a "${joined.name}"`, type: 'success' });
      navigation.replace('GroupDetail', { groupId: joined.id });
    } catch (err) {
      const msg = isApiError(err) ? err.message : 'No se pudo unir al grupo';
      setCodeError(msg);
    } finally {
      setJoiningCode(false);
    }
  };

  const handleJoinPublic = async (group: GroupListItem) => {
    if (group.is_member) {
      navigation.navigate('GroupDetail', { groupId: group.id });
      return;
    }
    setBusyGroupId(group.id);
    try {
      const joined = await joinPublicGroup(group.id);
      showToast({ message: `Te uniste a "${joined.name}"`, type: 'success' });
      navigation.navigate('GroupDetail', { groupId: joined.id });
    } catch (err) {
      showToast({
        message: isApiError(err) ? err.message : 'No se pudo unir al grupo',
        type: 'error',
      });
    } finally {
      setBusyGroupId(null);
    }
  };

  return (
    <Screen>
      <NavBar
        title="Grupos"
        onBack={() => navigation.goBack()}
        right={
          <IconButton
            icon="add"
            accessibilityLabel="Crear grupo"
            onPress={() => setCreateOpen(true)}
          />
        }
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Overline style={styles.section}>Unirse con código</Overline>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <TextField
            value={inviteCode}
            onChangeText={(value) => {
              setInviteCode(value.toUpperCase());
              if (codeError) setCodeError(null);
            }}
            placeholder="Código de invitación (ej. A7K9M2PQ)"
            autoCapitalize="characters"
            maxLength={12}
            error={codeError}
            returnKeyType="go"
            onSubmitEditing={() => void handleJoinCode()}
          />
          <Button
            title="Unirme por código"
            size="md"
            loading={joiningCode}
            loadingTitle="Entrando..."
            onPress={() => void handleJoinCode()}
            style={styles.joinCodeBtn}
          />
        </View>

        <Overline style={styles.section}>Grupos públicos</Overline>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar grupos públicos"
          style={styles.search}
        />

        <View style={[styles.listCard, { backgroundColor: colors.surface }]}>
          {groups === null ? (
            <ActivityIndicator color={colors.textMuted} style={styles.loader} />
          ) : groups.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={26} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                {query.trim()
                  ? 'No encontramos grupos públicos con ese nombre.'
                  : 'Todavía no hay grupos públicos. ¡Crea el primero!'}
              </Text>
            </View>
          ) : (
            groups.map((group, index) => (
              <Pressable
                key={group.id}
                onPress={() => navigation.navigate('GroupDetail', { groupId: group.id })}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.groupRow,
                  {
                    borderTopColor: colors.border,
                    borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                    backgroundColor: pressed ? colors.surfaceVariant : 'transparent',
                  },
                ]}
              >
                <View style={[styles.groupIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name="people" size={20} color={colors.primaryStrong} />
                </View>
                <View style={styles.groupInfo}>
                  <Text style={[styles.groupName, { color: colors.text }]} numberOfLines={1}>
                    {group.name}
                  </Text>
                  <Text style={[styles.groupMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                    {pluralize(group.member_count, 'miembro', 'miembros')}
                    {group.description ? ` · ${group.description}` : ''}
                  </Text>
                </View>
                <PillButton
                  label={group.is_member ? 'Entrar' : 'Unirme'}
                  tone={group.is_member ? 'neutral' : 'primary'}
                  disabled={busyGroupId === group.id}
                  onPress={() => void handleJoinPublic(group)}
                />
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>

      <CreateGroupSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          setCreateOpen(false);
          navigation.replace('GroupDetail', { groupId: created.id });
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  section: {
    marginTop: 18,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 18,
    padding: 16,
  },
  joinCodeBtn: {
    marginTop: 12,
  },
  search: {
    marginBottom: 12,
  },
  listCard: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  loader: {
    paddingVertical: 28,
  },
  empty: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  emptyText: {
    ...font('400'),
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  groupIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupInfo: {
    flex: 1,
    gap: 2,
  },
  groupName: {
    ...font('600'),
    fontSize: 15,
  },
  groupMeta: {
    ...font('400'),
    fontSize: 13,
  },
});
