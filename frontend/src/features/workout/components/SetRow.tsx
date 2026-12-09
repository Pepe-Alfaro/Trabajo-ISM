import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';

import type { SetEntry } from '../types';
import { formatWeight } from '../utils';
import { NumberInput } from './NumberInput';

export type SetRowProps = {
  set: SetEntry;
  previous?: { setNumber: number; weightKg: number; reps: number };
  onUpdate: (patch: { weightKg?: number | null; reps?: number | null }) => void;
  onToggleComplete: () => boolean;
};

export function SetRow({
  set,
  previous,
  onUpdate,
  onToggleComplete,
}: SetRowProps): React.JSX.Element {
  const { colors, spacing, borderRadius } = useTheme();
  const [weightInvalid, setWeightInvalid] = useState(false);
  const [repsInvalid, setRepsInvalid] = useState(false);

  useEffect(() => {
    if (set.completed) {
      setWeightInvalid(false);
      setRepsInvalid(false);
    }
  }, [set.completed]);

  const handleWeightChange = (weightKg: number | null) => {
    if (weightInvalid && weightKg !== null && weightKg >= 0) {
      setWeightInvalid(false);
    }
    onUpdate({ weightKg });
  };

  const handleRepsChange = (reps: number | null) => {
    if (repsInvalid && reps !== null && reps > 0) {
      setRepsInvalid(false);
    }
    onUpdate({ reps });
  };

  const handleToggle = () => {
    const ok = onToggleComplete();
    if (!ok) {
      setWeightInvalid(set.weightKg === null || set.weightKg < 0);
      setRepsInvalid(set.reps === null || set.reps <= 0);
    } else {
      setWeightInvalid(false);
      setRepsInvalid(false);
    }
  };

  const previousLabel = previous
    ? `${formatWeight(previous.weightKg)} × ${previous.reps}`
    : '—';

  const rowBackground = set.completed ? `${colors.success}20` : colors.card;

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: rowBackground,
          borderRadius: borderRadius.sm,
          paddingHorizontal: spacing.xs,
          paddingVertical: spacing.xs,
        },
      ]}
    >
      <View style={styles.setCol}>
        <Text
          style={[
            styles.setNumber,
            { color: set.completed ? colors.success : colors.textSecondary },
          ]}
        >
          {set.setNumber}
        </Text>
      </View>

      <View style={styles.prevCol}>
        <Text style={[styles.prevText, { color: colors.textMuted }]} numberOfLines={1}>
          {previousLabel}
        </Text>
      </View>

      <View style={styles.inputCol}>
        <NumberInput
          value={set.weightKg}
          step={2.5}
          min={0}
          allowDecimal
          placeholder="kg"
          invalid={weightInvalid}
          accessibilityLabel={`Peso serie ${set.setNumber}`}
          onChange={handleWeightChange}
        />
      </View>

      <View style={styles.inputCol}>
        <NumberInput
          value={set.reps}
          step={1}
          min={1}
          allowDecimal={false}
          placeholder="reps"
          invalid={repsInvalid}
          accessibilityLabel={`Repeticiones serie ${set.setNumber}`}
          onChange={handleRepsChange}
        />
      </View>

      <View style={styles.checkCol}>
        <Pressable
          onPress={handleToggle}
          hitSlop={6}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: set.completed }}
          accessibilityLabel={`Completar serie ${set.setNumber}`}
          style={({ pressed }) => [
            styles.checkButton,
            {
              backgroundColor: set.completed ? colors.success : colors.surfaceVariant,
              borderColor: set.completed ? colors.success : colors.border,
              borderRadius: borderRadius.sm,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Ionicons
            name="checkmark"
            size={18}
            color={set.completed ? colors.primaryText : colors.textMuted}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  setCol: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setNumber: {
    fontSize: 13,
    fontWeight: '700',
  },
  prevCol: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prevText: {
    fontSize: 12,
    fontWeight: '500',
  },
  inputCol: {
    flex: 1,
  },
  checkCol: {
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkButton: {
    width: 34,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
