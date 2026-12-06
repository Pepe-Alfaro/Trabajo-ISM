import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { Button, Screen, TextField } from '@/core/components';
import type { AuthStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

import { validateEmail, validatePassword, validateUsername } from '../validation';

type RegisterNavProp = NativeStackNavigationProp<AuthStackParamList, 'Register'>;

export function RegisterScreen(): React.JSX.Element {
  const navigation = useNavigation<RegisterNavProp>();
  const { register } = useAuth();
  const { colors, spacing, borderRadius } = useTheme();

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
    const cErr =
      confirmPassword !== password ? 'Las contraseñas no coinciden.' : null;
    const prErr = !acceptPrivacy
      ? 'Debes aceptar la política de privacidad para continuar.'
      : null;

    setUsernameError(uErr);
    setEmailError(eErr);
    setPasswordError(pErr);
    setConfirmError(cErr);
    setPrivacyError(prErr);
    setFormError(null);

    if (uErr || eErr || pErr || cErr || prErr) {
      return;
    }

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
    <Screen scroll contentContainerStyle={[styles.container, { padding: spacing.lg }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Crear cuenta</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary, marginTop: spacing.xs }]}>
          Regístrate para guardar tus rutinas y entrenamientos.
        </Text>
      </View>

      <View style={[styles.form, { gap: spacing.md, marginTop: spacing.lg }]}>
        <TextField
          label="Nombre de usuario"
          value={username}
          onChangeText={(text) => {
            setUsername(text);
            if (usernameError) setUsernameError(null);
          }}
          placeholder="ej. aitor_p"
          autoCapitalize="none"
          maxLength={30}
          error={usernameError}
          testID="register-username"
        />

        <TextField
          label="Correo electrónico"
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            if (emailError) setEmailError(null);
          }}
          placeholder="aitor@uco.es"
          autoCapitalize="none"
          keyboardType="email-address"
          maxLength={255}
          error={emailError}
          testID="register-email"
        />

        <TextField
          label="Contraseña"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            if (passwordError) setPasswordError(null);
          }}
          placeholder="Mín. 8 caracteres (letras y números)"
          secureTextEntry
          maxLength={128}
          error={passwordError}
          testID="register-password"
        />

        <TextField
          label="Confirmar contraseña"
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(text);
            if (confirmError) setConfirmError(null);
          }}
          placeholder="Repite tu contraseña"
          secureTextEntry
          maxLength={128}
          error={confirmError}
          testID="register-confirm-password"
        />

        <View>
          <View style={styles.privacyRow}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptPrivacy }}
              onPress={() => {
                setAcceptPrivacy((prev) => !prev);
                if (privacyError) setPrivacyError(null);
              }}
              style={styles.checkboxHit}
              testID="register-privacy-checkbox"
            >
              <Ionicons
                name={acceptPrivacy ? 'checkbox' : 'square-outline'}
                size={24}
                color={acceptPrivacy ? colors.primary : colors.textMuted}
              />
            </Pressable>

            <View style={styles.privacyTextWrapper}>
              <Text style={[styles.privacyText, { color: colors.textSecondary }]}>
                He leído y acepto la{' '}
                <Text
                  style={[styles.privacyLink, { color: colors.primary }]}
                  onPress={() => setPrivacyModalVisible(true)}
                >
                  política de privacidad
                </Text>
                .
              </Text>
            </View>
          </View>

          {privacyError ? (
            <Text style={[styles.errorText, { color: colors.danger, marginTop: spacing.xs }]}>
              {privacyError}
            </Text>
          ) : null}
        </View>

        {formError ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>{formError}</Text>
        ) : null}

        <Button
          title="Registrarse"
          onPress={() => void handleSubmit()}
          loading={submitting}
          style={{ marginTop: spacing.xs }}
          testID="register-submit"
        />
      </View>

      <View style={[styles.footer, { marginTop: spacing.xl, paddingBottom: spacing.md }]}>
        <Text style={[styles.footerText, { color: colors.textSecondary }]}>
          ¿Ya tienes cuenta?{' '}
        </Text>
        <Pressable onPress={() => navigation.replace('Login')}>
          <Text style={[styles.footerLink, { color: colors.primary }]}>Inicia sesión</Text>
        </Pressable>
      </View>

      <Modal
        visible={privacyModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPrivacyModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.lg,
                padding: spacing.lg,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Política de privacidad (RGPD)
            </Text>
            <ScrollView style={[styles.modalBody, { marginVertical: spacing.md }]}>
              <Text style={[styles.modalParagraph, { color: colors.textSecondary }]}>
                GymTracker almacena únicamente los datos necesarios para tu cuenta, rutinas e historial de entrenamientos.
              </Text>
              <Text style={[styles.modalParagraph, { color: colors.textSecondary, marginTop: spacing.sm }]}>
                Si activas la visibilidad social durante un entrenamiento, tu ubicación solo se utiliza para calcular la distancia aproximada respecto a otros usuarios cercanos mientras estás visible. Al desactivar la visibilidad o cerrar sesión, la ubicación se elimina del servidor y nunca se comparte tu posición exacta.
              </Text>
              <Text style={[styles.modalParagraph, { color: colors.textSecondary, marginTop: spacing.sm }]}>
                Puedes modificar tus datos o eliminar tu cuenta de forma permanente desde la sección Perfil en cualquier momento.
              </Text>
            </ScrollView>
            <Button
              title="Entendido"
              onPress={() => setPrivacyModalVisible(false)}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
  },
  header: {
    marginTop: 8,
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
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkboxHit: {
    marginRight: 10,
  },
  privacyTextWrapper: {
    flex: 1,
  },
  privacyText: {
    fontSize: 13,
    lineHeight: 19,
  },
  privacyLink: {
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  errorText: {
    fontSize: 12,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderWidth: 1,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalBody: {
    flexGrow: 0,
  },
  modalParagraph: {
    fontSize: 14,
    lineHeight: 20,
  },
});
