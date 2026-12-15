import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { StyleSheet, View, ScrollView } from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { Button, NavBar, Screen, TextField, useToast } from '@/core/components';
import { useTheme } from '@/core/theme';
import { validateEmail, validateUsername } from '@/features/auth';

import { updateProfile } from '../api';
import { AvatarEditor } from '../components/AvatarEditor';

export function EditProfileScreen(): React.JSX.Element {
  const navigation = useNavigation();
  const { user, setUser } = useAuth();
  const { spacing } = useTheme();
  const { showToast } = useToast();

  const [username, setUsername] = useState(user?.username ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [displayName, setDisplayName] = useState(user?.display_name ?? '');
  const [heightText, setHeightText] = useState(
    user?.height_cm !== null && user?.height_cm !== undefined
      ? String(user.height_cm)
      : '',
  );
  const [weightText, setWeightText] = useState(
    user?.weight_kg !== null && user?.weight_kg !== undefined
      ? String(user.weight_kg)
      : '',
  );

  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);
  const [heightError, setHeightError] = useState<string | null>(null);
  const [weightError, setWeightError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const uErr = validateUsername(username);
    const eErr = validateEmail(email);

    const trimmedDisplay = displayName.trim();
    const dErr =
      trimmedDisplay.length > 60
        ? 'El nombre visible no puede superar los 60 caracteres.'
        : null;

    let parsedHeight: number | null = null;
    let hErr: string | null = null;
    if (heightText.trim()) {
      const n = Number(heightText.trim());
      if (!Number.isInteger(n) || n < 50 || n > 260) {
        hErr = 'Introduce una altura entera entre 50 y 260 cm.';
      } else {
        parsedHeight = n;
      }
    }

    let parsedWeight: number | null = null;
    let wErr: string | null = null;
    if (weightText.trim()) {
      const normalized = weightText.trim().replace(',', '.');
      const n = Number(normalized);
      if (Number.isNaN(n) || n <= 0 || n >= 1000) {
        wErr = 'Introduce un peso válido mayor que 0 kg.';
      } else {
        parsedWeight = Math.round(n * 100) / 100;
      }
    }

    setUsernameError(uErr);
    setEmailError(eErr);
    setDisplayNameError(dErr);
    setHeightError(hErr);
    setWeightError(wErr);

    if (uErr || eErr || dErr || hErr || wErr) return;

    setSaving(true);
    try {
      const updated = await updateProfile({
        username: username.trim(),
        email: email.trim(),
        display_name: trimmedDisplay || null,
        height_cm: parsedHeight,
        weight_kg: parsedWeight,
      });
      setUser(updated);
      showToast({ message: 'Perfil actualizado', type: 'success' });
      navigation.goBack();
    } catch (err) {
      if (isApiError(err)) {
        if (err.code === 'USERNAME_TAKEN' || err.field === 'username') {
          setUsernameError(err.message);
        } else if (err.code === 'EMAIL_TAKEN' || err.field === 'email') {
          setEmailError(err.message);
        } else {
          showToast({ message: err.message, type: 'error' });
        }
      } else {
        showToast({
          message: 'Error de conexión. Se conservan los datos anteriores.',
          type: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <NavBar onBack={() => navigation.goBack()} title="Editar perfil" />
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={[styles.container, { padding: spacing.md, gap: spacing.md }]}
        keyboardShouldPersistTaps="handled"
      >
      <AvatarEditor />
      <TextField
        label="Usuario"
        value={username}
        onChangeText={(text) => {
          setUsername(text);
          if (usernameError) setUsernameError(null);
        }}
        autoCapitalize="none"
        maxLength={30}
        error={usernameError}
      />

      <TextField
        label="Correo electrónico"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          if (emailError) setEmailError(null);
        }}
        autoCapitalize="none"
        keyboardType="email-address"
        maxLength={255}
        error={emailError}
      />

      <TextField
        label="Nombre visible"
        value={displayName}
        onChangeText={(text) => {
          setDisplayName(text);
          if (displayNameError) setDisplayNameError(null);
        }}
        placeholder="Cómo quieres mostrarte"
        maxLength={60}
        error={displayNameError}
      />

      <TextField
        label="Altura (cm)"
        value={heightText}
        onChangeText={(text) => {
          setHeightText(text);
          if (heightError) setHeightError(null);
        }}
        placeholder="ej. 178"
        keyboardType="number-pad"
        error={heightError}
      />

      <TextField
        label="Peso (kg)"
        value={weightText}
        onChangeText={(text) => {
          setWeightText(text);
          if (weightError) setWeightError(null);
        }}
        placeholder="ej. 75.5"
        keyboardType="decimal-pad"
        error={weightError}
      />

      <View style={[styles.actions, { marginTop: spacing.sm, gap: spacing.sm }]}>
        <Button
          title="Guardar cambios"
          onPress={() => void handleSave()}
          loading={saving}
        />
        <Button
          title="Cancelar"
          variant="secondary"
          onPress={() => navigation.goBack()}
          disabled={saving}
        />
      </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
  },
  actions: {
    width: '100%',
  },
});
