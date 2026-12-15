import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { Button, TextField } from '@/core/components';
import type { AuthStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

import { AuthLayout } from '../components/AuthLayout';

type LoginNavProp = NativeStackNavigationProp<AuthStackParamList, 'Login'>;

export function LoginScreen(): React.JSX.Element {
  const navigation = useNavigation<LoginNavProp>();
  const { login } = useAuth();
  const { colors } = useTheme();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmedIdentifier = identifier.trim();
    const idErr = trimmedIdentifier ? null : 'Introduce tu email o nombre de usuario.';
    const pwErr = password ? null : 'Introduce tu contraseña.';
    setIdentifierError(idErr);
    setPasswordError(pwErr);
    setFormError(null);
    if (idErr || pwErr) return;

    setSubmitting(true);
    try {
      await login({ identifier: trimmedIdentifier, password });
    } catch (err) {
      if (isApiError(err) && (err.status === 401 || err.code === 'INVALID_CREDENTIALS')) {
        setFormError('Email o contraseña incorrectos. Revísalos e inténtalo de nuevo.');
      } else if (isApiError(err)) {
        setFormError(err.message);
      } else {
        setFormError('No se pudo iniciar sesión. Inténtalo de nuevo.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const invalid = formError !== null;

  return (
    <AuthLayout
      title="Hola de nuevo"
      onBack={() => navigation.goBack()}
      switchPrompt="¿No tienes cuenta?"
      switchAction="Crea una"
      onSwitch={() => navigation.replace('Register')}
      footer={
        <Button
          title="Iniciar sesión"
          loadingTitle="Iniciando sesión…"
          onPress={handleSubmit}
          loading={submitting}
          testID="login-submit"
        />
      }
    >
      {formError ? (
        <View
          style={[styles.alert, { backgroundColor: colors.dangerSoft }]}
          accessibilityRole="alert"
        >
          <Ionicons name="alert-circle" size={22} color={colors.danger} />
          <Text style={[styles.alertText, { color: colors.danger }]}>{formError}</Text>
        </View>
      ) : null}

      <View style={styles.form}>
        <TextField
          label="Email o usuario"
          value={identifier}
          onChangeText={(text) => {
            setIdentifier(text);
            setIdentifierError(null);
            setFormError(null);
          }}
          placeholder="tu@email.com"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          returnKeyType="next"
          error={identifierError ?? (invalid ? '' : null)}
          testID="login-identifier"
        />
        <TextField
          label="Contraseña"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            setPasswordError(null);
            setFormError(null);
          }}
          placeholder="Tu contraseña"
          secureTextEntry
          autoComplete="password"
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
          error={passwordError ?? (invalid ? '' : null)}
          testID="login-password"
        />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  alert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 14,
    padding: 16,
    marginTop: -8,
    marginBottom: 24,
  },
  alertText: {
    ...font('500'),
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
  },
  form: {
    gap: 20,
  },
});
