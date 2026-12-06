import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Screen } from '@/core/components';
import type { AuthStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

type WelcomeNavProp = NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;

export function WelcomeScreen(): React.JSX.Element {
  const navigation = useNavigation<WelcomeNavProp>();
  const { colors, spacing, borderRadius } = useTheme();

  return (
    <Screen scroll contentContainerStyle={[styles.container, { padding: spacing.lg }]}>
      <View style={styles.hero}>
        <View
          style={[
            styles.logoBox,
            {
              backgroundColor: colors.primary + '18',
              borderRadius: borderRadius.lg,
            },
          ]}
        >
          <Ionicons name="barbell-outline" size={48} color={colors.primary} />
        </View>

        <Text style={[styles.title, { color: colors.text, marginTop: spacing.lg }]}>
          GymTracker
        </Text>
        <Text
          style={[
            styles.subtitle,
            { color: colors.textSecondary, marginTop: spacing.sm },
          ]}
        >
          Crea tus rutinas, registra tus series y entrena conectado con gente en tu mismo gimnasio.
        </Text>
      </View>

      <View style={[styles.actions, { gap: spacing.sm }]}>
        <Button
          title="Iniciar sesión"
          onPress={() => navigation.navigate('Login')}
          testID="welcome-login-button"
        />
        <Button
          title="Registrarse"
          variant="secondary"
          onPress={() => navigation.navigate('Register')}
          testID="welcome-register-button"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
  },
  logoBox: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  actions: {
    width: '100%',
    paddingBottom: 16,
  },
});
