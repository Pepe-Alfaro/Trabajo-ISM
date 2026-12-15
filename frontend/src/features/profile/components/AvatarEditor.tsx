import { Ionicons } from '@expo/vector-icons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/core/auth';
import { ActionSheet, type ActionSheetOption, UserAvatar, useToast } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { removeAvatar, uploadAvatar } from '../api';

const AVATAR_SIZE = 512;

async function shrink(uri: string): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: AVATAR_SIZE, height: AVATAR_SIZE });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return result.uri;
}

export function AvatarEditor(): React.JSX.Element {
  const { user, setUser } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const name = user?.display_name || user?.username || '?';
  const hasPhoto = Boolean(user?.avatar_url);

  const pick = async (source: 'library' | 'camera') => {
    setSheetOpen(false);
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showToast({
        message:
          source === 'camera'
            ? 'Sin acceso a la cámara. Actívalo en Ajustes.'
            : 'Sin acceso a tus fotos. Actívalo en Ajustes.',
        type: 'error',
      });
      if (!permission.canAskAgain) void Linking.openSettings();
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return;

    setBusy(true);
    try {
      const uri = await shrink(result.assets[0].uri);
      setUser(await uploadAvatar(uri));
      showToast({ message: 'Foto actualizada', type: 'success' });
    } catch {
      showToast({ message: 'No se pudo subir la foto', type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setSheetOpen(false);
    setBusy(true);
    try {
      setUser(await removeAvatar());
    } catch {
      showToast({ message: 'No se pudo quitar la foto', type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const options: ActionSheetOption[] = [
    { label: 'Elegir de la galería', icon: 'images-outline', onPress: () => void pick('library') },
    { label: 'Hacer una foto', icon: 'camera-outline', onPress: () => void pick('camera') },
  ];
  if (hasPhoto) {
    options.push({
      label: 'Quitar foto',
      icon: 'trash-outline',
      tone: 'danger',
      onPress: () => void remove(),
    });
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setSheetOpen(true)}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Cambiar foto de perfil"
        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }] })}
      >
        <UserAvatar name={name} url={user?.avatar_url} size={104} tone="primary" />
        <View
          style={[
            styles.badge,
            { backgroundColor: colors.surfaceStrong, borderColor: colors.background },
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.text} />
          ) : (
            <Ionicons name="camera" size={16} color={colors.text} />
          )}
        </View>
      </Pressable>
      <Pressable onPress={() => setSheetOpen(true)} disabled={busy} hitSlop={8}>
        <Text style={[styles.link, { color: colors.primaryStrong }]}>
          {hasPhoto ? 'Cambiar foto' : 'Añadir foto'}
        </Text>
      </Pressable>
      <ActionSheet
        visible={sheetOpen}
        title="Foto de perfil"
        options={options}
        onClose={() => setSheetOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: {
    ...font('600'),
    fontSize: 15,
  },
});
