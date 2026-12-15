import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { font, useTheme } from '@/core/theme';

export interface TextFieldProps {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  secureTextEntry?: boolean;
  maxLength?: number;
  autoFocus?: boolean;
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  autoComplete?: TextInputProps['autoComplete'];
  editable?: boolean;
  multiline?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  hint,
  secureTextEntry = false,
  maxLength,
  autoFocus,
  returnKeyType,
  onSubmitEditing,
  keyboardType,
  autoCapitalize,
  autoCorrect = false,
  autoComplete,
  editable = true,
  multiline = false,
  style,
  testID,
}: TextFieldProps): React.JSX.Element {
  const { colors, borderRadius } = useTheme();
  const [hidden, setHidden] = useState(secureTextEntry);
  const [focused, setFocused] = useState(false);

  const hasError = error !== null && error !== undefined;
  const borderColor = hasError ? colors.danger : focused ? colors.primary : 'transparent';

  return (
    <View style={[styles.container, style]}>
      {label ? (
        <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      ) : null}

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.surface,
            borderColor,
            borderRadius: borderRadius.md,
            minHeight: multiline ? 96 : 52,
          },
        ]}
      >
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          secureTextEntry={secureTextEntry ? hidden : false}
          maxLength={maxLength}
          autoFocus={autoFocus}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize ?? (secureTextEntry ? 'none' : 'sentences')}
          autoCorrect={autoCorrect}
          autoComplete={autoComplete}
          editable={editable}
          multiline={multiline}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={colors.primary}
          cursorColor={colors.primary}
          style={[
            styles.input,
            { color: colors.text },
            multiline ? styles.multiline : null,
          ]}
        />

        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar contraseña' : 'Ocultar contraseña'}
            onPress={() => setHidden((prev) => !prev)}
            style={styles.toggle}
            hitSlop={8}
          >
            <Text style={[styles.toggleText, { color: colors.textMuted }]}>
              {hidden ? 'Mostrar' : 'Ocultar'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text style={[styles.helper, { color: colors.danger }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.helper, { color: colors.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    ...font('500'),
    fontSize: 14,
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  input: {
    ...font('400'),
    flex: 1,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  multiline: {
    textAlignVertical: 'top',
    minHeight: 96,
  },
  toggle: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  toggleText: {
    ...font('500'),
    fontSize: 14,
  },
  helper: {
    ...font('500'),
    fontSize: 13,
    marginTop: 8,
  },
});
