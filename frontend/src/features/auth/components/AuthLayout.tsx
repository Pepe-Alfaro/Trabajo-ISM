import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NavBar } from '@/core/components';
import { font, useTheme } from '@/core/theme';

export function AuthLayout({
  title,
  onBack,
  children,
  footer,
  switchPrompt,
  switchAction,
  onSwitch,
}: {
  title: string;
  onBack: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  switchPrompt: string;
  switchAction: string;
  onSwitch: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <NavBar onBack={onBack} />
        <ScrollView
          alwaysBounceVertical={false}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          {children}
        </ScrollView>
        <View style={styles.footer}>
          {footer}
          <View style={styles.switchRow}>
            <Text style={[styles.switchText, { color: colors.textSecondary }]}>{switchPrompt} </Text>
            <Pressable onPress={onSwitch} hitSlop={10} accessibilityRole="link">
              <Text style={[styles.switchLink, { color: colors.text }]}>{switchAction}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  title: {
    ...font('700'),
    fontSize: 28,
    letterSpacing: -0.5,
    marginTop: 12,
    marginBottom: 28,
  },
  footer: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    paddingTop: 8,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 18,
  },
  switchText: {
    ...font('400'),
    fontSize: 15,
  },
  switchLink: {
    ...font('600'),
    fontSize: 15,
  },
});
