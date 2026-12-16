import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber } from '@/core/format';
import { useDragToDismiss } from '@/core/hooks';
import { font, useTheme } from '@/core/theme';

export type KeypadField = 'weight' | 'reps';

type KeyProps = {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  variant?: 'digit' | 'tool' | 'primary';
  flex?: number;
  accessibilityLabel?: string;
};

function Key({ label, icon, onPress, variant = 'digit', flex = 1, accessibilityLabel }: KeyProps): React.JSX.Element {
  const { colors } = useTheme();
  const background =
    variant === 'primary' ? colors.primary : variant === 'tool' ? colors.surfaceStrong : colors.surfaceVariant;
  const color = variant === 'primary' ? colors.primaryText : colors.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.key,
        { flex, backgroundColor: background, transform: [{ scale: pressed ? 0.96 : 1 }] },
      ]}
    >
      {label ? (
        <Text
          style={[
            variant === 'digit' ? styles.digit : styles.toolLabel,
            { color },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      ) : null}
      {icon ? (
        <Ionicons
          name={icon}
          size={variant === 'primary' ? 18 : 24}
          color={color}
          style={label ? styles.trailingIcon : null}
        />
      ) : null}
    </Pressable>
  );
}

export function Keypad({
  field,
  setLabel,
  previousLabel,
  platesLabel,
  step,
  onDigit,
  onComma,
  onBackspace,
  onStep,
  onNext,
  onClose,
}: {
  field: KeypadField;
  setLabel: string;
  previousLabel: string | null;
  platesLabel?: string | null;
  step: number;
  onDigit: (digit: string) => void;
  onComma: () => void;
  onBackspace: () => void;
  onStep: (delta: number) => void;
  onNext: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { offset, panHandlers, onLayout } = useDragToDismiss({ onDismiss: onClose });
  const isWeight = field === 'weight';
  const stepLabel = formatNumber(step, 2);

  return (
    <Animated.View
      onLayout={onLayout}
      style={[
        styles.sheet,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 12) + 12,
          transform: [{ translateY: offset }],
        },
      ]}
    >
      <View {...panHandlers}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Cerrar teclado"
          hitSlop={12}
          style={styles.handleHit}
        >
          <View style={[styles.handle, { backgroundColor: colors.surfaceStrong }]} />
        </Pressable>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>
            {isWeight ? 'Peso (kg)' : 'Repeticiones'} · {setLabel}
          </Text>
          {previousLabel ? (
            <Text style={[styles.previous, { color: colors.textMuted }]}>Anterior {previousLabel}</Text>
          ) : null}
        </View>
        {isWeight && platesLabel ? (
          <Text
            style={[styles.plates, { color: colors.textSecondary }]}
            numberOfLines={1}
            accessibilityLiveRegion="polite"
          >
            {platesLabel}
          </Text>
        ) : null}
      </View>
      <View style={styles.grid}>
        <View style={styles.row}>
          <Key label="1" onPress={() => onDigit('1')} />
          <Key label="2" onPress={() => onDigit('2')} />
          <Key label="3" onPress={() => onDigit('3')} />
          <Key
            label={isWeight ? `−${stepLabel}` : '−1'}
            variant="tool"
            onPress={() => onStep(-step)}
            accessibilityLabel={isWeight ? `Restar ${stepLabel} kilos` : 'Restar una repetición'}
          />
        </View>
        <View style={styles.row}>
          <Key label="4" onPress={() => onDigit('4')} />
          <Key label="5" onPress={() => onDigit('5')} />
          <Key label="6" onPress={() => onDigit('6')} />
          <Key
            label={isWeight ? `+${stepLabel}` : '+1'}
            variant="tool"
            onPress={() => onStep(step)}
            accessibilityLabel={isWeight ? `Sumar ${stepLabel} kilos` : 'Sumar una repetición'}
          />
        </View>
        <View style={styles.row}>
          <Key label="7" onPress={() => onDigit('7')} />
          <Key label="8" onPress={() => onDigit('8')} />
          <Key label="9" onPress={() => onDigit('9')} />
          <Key icon="backspace-outline" variant="tool" onPress={onBackspace} accessibilityLabel="Borrar" />
        </View>
        <View style={styles.row}>
          {isWeight ? (
            <Key label="," onPress={onComma} accessibilityLabel="Coma decimal" />
          ) : (
            <View style={styles.spacer} />
          )}
          <Key label="0" onPress={() => onDigit('0')} />
          <Key
            label={isWeight ? 'Siguiente: reps' : 'Completar serie'}
            icon={isWeight ? 'arrow-forward' : 'checkmark'}
            variant="primary"
            flex={2.1}
            onPress={onNext}
          />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  handleHit: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 24,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 6,
    paddingTop: 2,
    paddingBottom: 12,
  },
  title: {
    ...font('600'),
    fontSize: 15,
  },
  previous: {
    ...font('500'),
    fontSize: 14,
  },
  plates: {
    ...font('500'),
    fontSize: 13,
    paddingHorizontal: 6,
    marginTop: -6,
    paddingBottom: 12,
    fontVariant: ['tabular-nums'],
  },
  grid: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  key: {
    height: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  spacer: {
    flex: 1,
  },
  digit: {
    ...font('500'),
    fontSize: 24,
  },
  toolLabel: {
    ...font('600'),
    fontSize: 17,
  },
  trailingIcon: {
    marginLeft: 8,
  },
});
