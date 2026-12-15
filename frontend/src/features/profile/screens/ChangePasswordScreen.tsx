import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { StyleSheet, View, ScrollView } from 'react-native';

import { isApiError } from '@/core/api';
import { Button, NavBar, Screen, TextField, useToast } from '@/core/components';
import { useTheme } from '@/core/theme';
import { validatePassword } from '@/features/auth';

import { changePassword } from '../api';

export function ChangePasswordScreen(): React.JSX.Element {
  const navigation = useNavigation();
  const { spacing } = useTheme();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    const cErr = !currentPassword ? 'Introduce tu contraseña actual.' : null;
    const nErr = validatePassword(newPassword);
    const cfErr =
      confirmPassword !== newPassword ? 'Las contraseñas no coinciden.' : null;

    setCurrentError(cErr);
    setNewError(nErr);
    setConfirmError(cfErr);

    if (cErr || nErr || cfErr) return;

    setSaving(true);
    try {
      await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      showToast({ message: 'Contraseña actualizada', type: 'success' });
      navigation.goBack();
    } catch (err) {
      if (isApiError(err)) {
        if (err.status === 403 || err.code === 'WRONG_PASSWORD') {
          setCurrentError('Contraseña incorrecta');
        } else {
          showToast({ message: err.message, type: 'error' });
        }
      } else {
        showToast({
          message: 'No se pudo cambiar la contraseña.',
          type: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <NavBar onBack={() => navigation.goBack()} title="Cambiar contraseña" />
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={[styles.container, { padding: spacing.md, gap: spacing.md }]}
        keyboardShouldPersistTaps="handled"
      >
      <TextField
        label="Contraseña actual"
        value={currentPassword}
        onChangeText={(text) => {
          setCurrentPassword(text);
          if (currentError) setCurrentError(null);
        }}
        secureTextEntry
        error={currentError}
      />

      <TextField
        label="Nueva contraseña"
        value={newPassword}
        onChangeText={(text) => {
          setNewPassword(text);
          if (newError) setNewError(null);
        }}
        placeholder="Mín. 8 caracteres (letras y números)"
        secureTextEntry
        maxLength={128}
        error={newError}
      />

      <TextField
        label="Confirmar nueva contraseña"
        value={confirmPassword}
        onChangeText={(text) => {
          setConfirmPassword(text);
          if (confirmError) setConfirmError(null);
        }}
        secureTextEntry
        maxLength={128}
        error={confirmError}
      />

      <View style={[styles.actions, { marginTop: spacing.sm, gap: spacing.sm }]}>
        <Button
          title="Actualizar contraseña"
          onPress={() => void handleSubmit()}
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
