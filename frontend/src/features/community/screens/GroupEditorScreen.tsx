import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { isApiError } from '@/core/api';
import {
  Button,
  ConfirmDialog,
  NavBar,
  Overline,
  Screen,
  TextField,
  useToast,
} from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

import { listFriends } from '../api';
import { FriendChecklist } from '../components/FriendChecklist';
import { LoadError } from '../components/LoadError';
import { PillButton } from '../components/PersonRow';
import { createGroup, renameGroup } from '../groupsApi';
import type { Friend } from '../types';

export function GroupEditorScreen(): React.JSX.Element {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const editing = useRoute<RouteProp<RootStackParamList, 'GroupEditor'>>().params;
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [name, setName] = useState(editing?.name ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [friendsFailed, setFriendsFailed] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const isEditing = editing !== undefined;

  const loadFriends = useCallback(async () => {
    setFriendsFailed(false);
    try {
      setFriends(await listFriends());
    } catch {
      setFriendsFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!isEditing) void loadFriends();
    }, [isEditing, loadFriends]),
  );

  const toggle = (userId: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(userId)) next.add(userId);
      return next;
    });

  const submit = () => {
    if (name.trim().length < 2) {
      setNameError('Escribe un nombre de al menos 2 letras');
      return;
    }
    if (isEditing) {
      void save();
      return;
    }
    Keyboard.dismiss();
    setConfirming(true);
  };

  const save = async () => {
    const trimmed = name.trim();
    setSaving(true);
    try {
      if (editing) {
        await renameGroup(editing.groupId, trimmed);
        navigation.goBack();
      } else {
        const created = await createGroup({ name: trimmed, friend_ids: [...selected] });
        navigation.replace('GroupDetail', { groupId: created.id });
      }
    } catch (error) {
      setSaving(false);
      showToast({
        message: isApiError(error) ? error.message : 'No se pudo guardar el grupo',
        type: 'error',
      });
    }
  };

  return (
    <Screen>
      <NavBar
        onBack={() => navigation.goBack()}
        title={isEditing ? 'Cambiar nombre' : 'Nuevo grupo'}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label="Nombre"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setNameError(null);
          }}
          placeholder="Ej. Los de las 8"
          maxLength={60}
          error={nameError}
          autoFocus
        />
        {isEditing ? null : (
          <View>
            <Overline style={styles.section}>Invitar amigos</Overline>
            {friendsFailed ? (
              <LoadError onRetry={() => void loadFriends()} />
            ) : friends === null ? (
              <ActivityIndicator color={colors.textMuted} style={styles.loader} />
            ) : friends.length === 0 ? (
              <View style={styles.noFriends}>
                <PillButton
                  label="Buscar amigos"
                  onPress={() => navigation.navigate('AddFriends')}
                />
              </View>
            ) : (
              <FriendChecklist people={friends} selected={selected} onToggle={toggle} />
            )}
          </View>
        )}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          title={isEditing ? 'Guardar' : 'Crear grupo'}
          onPress={submit}
          loading={saving}
        />
      </View>
      <ConfirmDialog
        visible={confirming}
        title={`Crear ${name.trim()}`}
        message="El grupo verá los entrenos que termines a partir de ahora, con ejercicios, series y kilos."
        confirmText="Crear"
        onConfirm={() => {
          setConfirming(false);
          void save();
        }}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 24,
  },
  section: {
    marginBottom: 8,
  },
  loader: {
    paddingVertical: 24,
  },
  noFriends: {
    alignItems: 'flex-start',
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
