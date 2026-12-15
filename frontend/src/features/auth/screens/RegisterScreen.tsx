import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { Button, TextField } from '@/core/components';
import type { AuthStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

import { AuthLayout } from '../components/AuthLayout';
import { validateEmail, validatePassword, validateUsername } from '../validation';

type RegisterNavProp = NativeStackNavigationProp<AuthStackParamList, 'Register'>;

export function RegisterScreen(): React.JSX.Element {
  const navigation = useNavigation<RegisterNavProp>();
  const { register } = useAuth();
  const { colors, isDark } = useTheme();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);

  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const uErr = validateUsername(username);
    const eErr = validateEmail(email);
    const pErr = validatePassword(password);
    const cErr = confirmPassword !== password ? 'Las contraseñas no coinciden' : null;
    const prErr = acceptPrivacy ? null : 'Acepta la política de privacidad para continuar';

    setUsernameError(uErr);
    setEmailError(eErr);
    setPasswordError(pErr);
    setConfirmError(cErr);
    setPrivacyError(prErr);
    setFormError(null);
    if (uErr || eErr || pErr || cErr || prErr) return;

    setSubmitting(true);
    try {
      await register({
        username: username.trim(),
        email: email.trim(),
        password,
        accept_privacy: true,
      });
    } catch (err) {
      if (isApiError(err)) {
        if (err.code === 'USERNAME_TAKEN' || err.field === 'username') {
          setUsernameError(err.message);
        } else if (err.code === 'EMAIL_TAKEN' || err.field === 'email') {
          setEmailError(err.message);
        } else if (err.field === 'password') {
          setPasswordError(err.message);
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('No se pudo completar el registro. Inténtalo de nuevo.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Crea tu cuenta"
      onBack={() => navigation.goBack()}
      switchPrompt="¿Ya tienes cuenta?"
      switchAction="Inicia sesión"
      onSwitch={() => navigation.replace('Login')}
      footer={
        <Button
          title="Crear cuenta"
          loadingTitle="Creando cuenta…"
          onPress={handleSubmit}
          loading={submitting}
          testID="register-submit"
        />
      }
    >
      <View style={styles.form}>
        <TextField
          label="Nombre de usuario"
          value={username}
          onChangeText={(text) => {
            setUsername(text);
            setUsernameError(null);
          }}
          placeholder="alvaro"
          autoCapitalize="none"
          autoComplete="username"
          maxLength={30}
          error={usernameError}
          testID="register-username"
        />
        <TextField
          label="Email"
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            setEmailError(null);
          }}
          placeholder="tu@email.com"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          maxLength={255}
          error={emailError}
          testID="register-email"
        />
        <TextField
          label="Contraseña"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            setPasswordError(null);
          }}
          placeholder="Crea una contraseña"
          secureTextEntry
          autoComplete="new-password"
          maxLength={128}
          error={passwordError}
          hint="Mínimo 8 caracteres, con letras y números"
          testID="register-password"
        />
        <TextField
          label="Confirmar contraseña"
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(text);
            setConfirmError(null);
          }}
          placeholder="Repite la contraseña"
          secureTextEntry
          autoComplete="new-password"
          maxLength={128}
          error={confirmError}
          testID="register-confirm-password"
        />

        <View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acceptPrivacy }}
            onPress={() => {
              setAcceptPrivacy((prev) => !prev);
              setPrivacyError(null);
            }}
            style={styles.privacyRow}
            testID="register-privacy-checkbox"
          >
            <View
              style={[
                styles.checkbox,
                {
                  backgroundColor: acceptPrivacy ? colors.primary : 'transparent',
                  borderColor: privacyError
                    ? colors.danger
                    : acceptPrivacy
                      ? colors.primary
                      : colors.surfaceStrong,
                },
              ]}
            >
              {acceptPrivacy ? (
                <Ionicons name="checkmark" size={16} color={colors.primaryText} />
              ) : null}
            </View>
            <Text style={[styles.privacyText, { color: colors.textSecondary }]}>
              Acepto la{' '}
              <Text
                style={[styles.privacyLink, { color: isDark ? colors.primary : colors.primaryStrong }]}
                onPress={() => setPrivacyModalVisible(true)}
                accessibilityRole="link"
              >
                política de privacidad
              </Text>
            </Text>
          </Pressable>
          {privacyError ? (
            <Text style={[styles.helper, { color: colors.danger }]}>{privacyError}</Text>
          ) : null}
        </View>

        {formError ? (
          <Text style={[styles.helper, { color: colors.danger }]} accessibilityRole="alert">
            {formError}
          </Text>
        ) : null}
      </View>

      <Modal
        visible={privacyModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPrivacyModalVisible(false)}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setPrivacyModalVisible(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.sheet, { backgroundColor: colors.surface }]}
          >
            <View style={[styles.handle, { backgroundColor: colors.surfaceStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.text }]}>Política de privacidad</Text>
            <ScrollView
              alwaysBounceVertical={false}
              style={styles.sheetBody}
            >
              <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
                GymTracker almacena únicamente los datos necesarios para tu cuenta, rutinas e
                historial de entrenamientos.
              </Text>
              <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
                Si activas la visibilidad social durante un entrenamiento, tu ubicación solo se usa
                para calcular la distancia aproximada respecto a otros usuarios cercanos mientras
                estás visible. Al desactivarla o cerrar sesión, se elimina del servidor y nunca se
                comparte tu posición exacta.
              </Text>
              <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
                Puedes modificar tus datos o eliminar tu cuenta de forma permanente desde Perfil en
                cualquier momento.
              </Text>
            </ScrollView>
            <Button title="Entendido" onPress={() => setPrivacyModalVisible(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: 20,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyText: {
    ...font('400'),
    flex: 1,
    fontSize: 15,
  },
  privacyLink: {
    ...font('600'),
  },
  helper: {
    ...font('500'),
    fontSize: 13,
    marginTop: 8,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 34,
    maxHeight: '80%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 18,
  },
  sheetTitle: {
    ...font('700'),
    fontSize: 24,
    letterSpacing: -0.3,
  },
  sheetBody: {
    marginVertical: 16,
  },
  paragraph: {
    ...font('400'),
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
  },
});
