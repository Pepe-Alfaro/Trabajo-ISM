import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { StyleSheet, Text, View, ScrollView } from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { Button, ConfirmDialog, NavBar, Screen, TextField, useToast } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { deleteAccount } from '../api';

export function DeleteAccountScreen(): React.JSX.Element {
  const navigation = useNavigation();
  const { clearSession } = useAuth();
  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();

  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleOpenConfirm = () => {
    if (!password) {
      setPasswordError('Introduce tu contraseña para confirmar.');
      return;
    }
    setPasswordError(null);
    setConfirmVisible(true);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteAccount({ password });
      setConfirmVisible(false);
      await clearSession();
    } catch (err) {
      setConfirmVisible(false);
      if (isApiError(err)) {
        if (err.status === 403 || err.code === 'WRONG_PASSWORD') {
          setPasswordError('Contraseña incorrecta');
        } else {
          showToast({ message: err.message, type: 'error' });
        }
      } else {
        showToast({
          message: 'No se pudo eliminar la cuenta. Inténtalo de nuevo.',
          type: 'error',
        });
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen>
      <NavBar onBack={() => navigation.goBack()} title="Eliminar cuenta" />
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={[styles.container, { padding: spacing.md, gap: spacing.lg }]}
        keyboardShouldPersistTaps="handled"
      >
      <View
        style={[
          styles.warningBox,
          {
            backgroundColor: colors.danger + '15',
            borderColor: colors.danger,
            borderRadius: borderRadius.md,
            padding: spacing.md,
          },
        ]}
      >
        <View style={styles.warningHeader}>
          <Ionicons name="warning-outline" size={22} color={colors.danger} />
          <Text style={[styles.warningTitle, { color: colors.danger }]}>
            Acción irreversible
          </Text>
        </View>
        <Text style={[styles.warningBody, { color: colors.text, marginTop: spacing.xs }]}>
          Al eliminar tu cuenta se borrarán de forma permanente tu perfil, rutinas, entrenamientos, historial y solicitudes pendientes. Esta acción no se puede deshacer.
        </Text>
      </View>

      <TextField
        label="Confirma tu contraseña"
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          if (passwordError) setPasswordError(null);
        }}
        placeholder="Tu contraseña actual"
        secureTextEntry
        error={passwordError}
      />

      <View style={{ gap: spacing.sm }}>
        <Button
          title="Eliminar cuenta"
          variant="danger"
          onPress={handleOpenConfirm}
          loading={deleting}
        />
        <Button
          title="Cancelar"
          variant="secondary"
          onPress={() => navigation.goBack()}
          disabled={deleting}
        />
      </View>

      <ConfirmDialog
        visible={confirmVisible}
        title="¿Eliminar cuenta definitivamente?"
        message="Todos tus datos personales, rutinas e historial se eliminarán para siempre."
        confirmText="Sí, eliminar"
        cancelText="Volver"
        variant="danger"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmVisible(false)}
      />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
  },
  warningBox: {
    borderWidth: 1,
  },
  warningHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  warningTitle: {
    fontSize: 16,
    ...font('700'),
  },
  warningBody: {
    fontSize: 14,
    lineHeight: 20,
  },
});
