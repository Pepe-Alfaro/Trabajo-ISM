import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { Button, Screen, TextField } from '@/core/components';
import type { AuthStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

type LoginNavProp = NativeStackNavigationProp<AuthStackParamList, 'Login'>;

export function LoginScreen(): React.JSX.Element {
  const navigation = useNavigation<LoginNavProp>();
  const { login } = useAuth();
  const { colors, spacing } = useTheme();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmedIdentifier = identifier.trim();
    let hasError = false;

    if (!trimmedIdentifier) {
      setIdentifierError('Introduce tu correo o nombre de usuario.');
      hasError = true;
    } else {
      setIdentifierError(null);
    }

    if (!password) {
      setPasswordError('Introduce tu contraseña.');
      hasError = true;
    } else {
      setPasswordError(null);
    }

    setFormError(null);
    if (hasError) return;

    setSubmitting(true);
    try {
      await login({ identifier: trimmedIdentifier, password });
    } catch (err) {
      if (isApiError(err)) {
        if (err.status === 401 || err.code === 'INVALID_CREDENTIALS') {
          setFormError('Credenciales inválidas');
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('No se pudo iniciar sesión. Inténtalo de nuevo.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll contentContainerStyle={[styles.container, { padding: spacing.lg }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Iniciar sesión</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary, marginTop: spacing.xs }]}>
          Accede con tu correo electrónico o nombre de usuario.
        </Text>
      </View>

      <View style={[styles.form, { gap: spacing.md, marginTop: spacing.lg }]}>
        <TextField
          label="Correo o usuario"
          value={identifier}
          onChangeText={(text) => {
            setIdentifier(text);
            if (identifierError) setIdentifierError(null);
            if (formError) setFormError(null);
          }}
          placeholder="usuario@uco.es o tu_usuario"
          autoCapitalize="none"
          keyboardType="email-address"
          error={identifierError}
          returnKeyType="next"
          testID="login-identifier"
        />

        <TextField
          label="Contraseña"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            if (passwordError) setPasswordError(null);
            if (formError) setFormError(null);
          }}
          placeholder="Tu contraseña"
          secureTextEntry
          error={passwordError}
          returnKeyType="done"
          onSubmitEditing={() => void handleSubmit()}
          testID="login-password"
        />

        {formError ? (
          <Text style={[styles.formError, { color: colors.danger }]}>{formError}</Text>
        ) : null}

        <Button
          title="Entrar"
          onPress={() => void handleSubmit()}
          loading={submitting}
          style={{ marginTop: spacing.sm }}
          testID="login-submit"
        />
      </View>

      <View style={[styles.footer, { marginTop: spacing.xl }]}>
        <Text style={[styles.footerText, { color: colors.textSecondary }]}>
          ¿No tienes cuenta?{' '}
        </Text>
        <Pressable onPress={() => navigation.replace('Register')}>
          <Text style={[styles.footerLink, { color: colors.primary }]}>Regístrate</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
  },
  header: {
    marginTop: 12,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  form: {
    width: '100%',
  },
  formError: {
    fontSize: 13,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 14,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '700',
  },
});
