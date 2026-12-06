import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '@/core/theme';

export type NumberInputProps = {
  value: number | null;
  step: number;
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  onChange: (value: number | null) => void;
};

function roundToTwoDecimals(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatInputValue(value: number | null): string {
  if (value === null) return '';
  return String(value);
}

function parseNumericText(raw: string, allowDecimal: boolean): number | null {
  const normalized = raw.replace(',', '.').trim();
  if (normalized === '' || normalized === '.') return null;
  const parsed = allowDecimal ? Number.parseFloat(normalized) : Number.parseInt(normalized, 10);
  if (!Number.isFinite(parsed)) return null;
  return allowDecimal ? roundToTwoDecimals(parsed) : Math.trunc(parsed);
}

function sanitizeText(raw: string, allowDecimal: boolean): string {
  if (!allowDecimal) {
    return raw.replace(/[^0-9]/g, '');
  }
  const cleaned = raw.replace(/[^0-9.,]/g, '');
  let hasSeparator = false;
  let result = '';
  for (const ch of cleaned) {
    if (ch === '.' || ch === ',') {
      if (!hasSeparator) {
        hasSeparator = true;
        result += ch;
      }
    } else {
      result += ch;
    }
  }
  return result;
}

export function NumberInput({
  value,
  step,
  min = 0,
  max,
  allowDecimal = !Number.isInteger(step),
  placeholder = '0',
  invalid = false,
  disabled = false,
  accessibilityLabel,
  onChange,
}: NumberInputProps): React.JSX.Element {
  const { colors, borderRadius } = useTheme();
  const [text, setText] = useState<string>(() => formatInputValue(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatInputValue(value));
    }
  }, [value, focused]);

  const clampValue = (num: number): number => {
    let clamped = Math.max(min, num);
    if (max !== undefined) {
      clamped = Math.min(max, clamped);
    }
    return allowDecimal ? roundToTwoDecimals(clamped) : Math.trunc(clamped);
  };

  const handleChangeText = (raw: string) => {
    const sanitized = sanitizeText(raw, allowDecimal);
    setText(sanitized);

    if (sanitized === '') {
      onChange(null);
      return;
    }

    const parsed = parseNumericText(sanitized, allowDecimal);
    if (parsed !== null) {
      onChange(clampValue(parsed));
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (text.trim() === '') {
      onChange(null);
      setText('');
      return;
    }
    const parsed = parseNumericText(text, allowDecimal);
    if (parsed === null) {
      onChange(null);
      setText('');
      return;
    }
    const clamped = clampValue(parsed);
    onChange(clamped);
    setText(formatInputValue(clamped));
  };

  const handleStep = (direction: -1 | 1) => {
    if (disabled) return;
    const base = value ?? min;
    const next = clampValue(base + direction * step);
    onChange(next);
    setText(formatInputValue(next));
  };

  const canDecrement = !disabled && (value === null ? false : value > min);
  const canIncrement = !disabled && (max === undefined || (value ?? min) < max);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surfaceVariant,
          borderRadius: borderRadius.sm,
          borderColor: invalid ? colors.danger : focused ? colors.primary : colors.border,
          borderWidth: invalid ? 1.5 : 1,
          opacity: disabled ? 0.6 : 1,
        },
      ]}
    >
      <Pressable
        onPress={() => handleStep(-1)}
        disabled={!canDecrement}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ? `Disminuir ${accessibilityLabel}` : 'Disminuir valor'
        }
        style={({ pressed }) => [
          styles.stepButton,
          { opacity: !canDecrement ? 0.35 : pressed ? 0.6 : 1 },
        ]}
      >
        <Ionicons name="remove" size={14} color={colors.textSecondary} />
      </Pressable>

      <TextInput
        value={text}
        onChangeText={handleChangeText}
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
        keyboardType={allowDecimal ? 'decimal-pad' : 'number-pad'}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        editable={!disabled}
        selectTextOnFocus
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.input,
          {
            color: invalid ? colors.danger : colors.text,
          },
        ]}
      />

      <Pressable
        onPress={() => handleStep(1)}
        disabled={!canIncrement}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ? `Aumentar ${accessibilityLabel}` : 'Aumentar valor'
        }
        style={({ pressed }) => [
          styles.stepButton,
          { opacity: !canIncrement ? 0.35 : pressed ? 0.6 : 1 },
        ]}
      >
        <Ionicons name="add" size={14} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    overflow: 'hidden',
  },
  stepButton: {
    width: 24,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minWidth: 32,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 0,
    paddingHorizontal: 2,
  },
});
