import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isApiError } from '@/core/api';
import { Button, ErrorState, NavBar, TextField } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { createExercise } from '../api';
import { EQUIPMENT, equipmentLabel } from '../equipment';
import type { ExerciseSummary, MuscleGroup } from '../types';

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      style={[
        styles.group,
        { backgroundColor: selected ? colors.chipSelectedBackground : colors.chipBackground },
      ]}
    >
      <Text
        style={[styles.groupText, { color: selected ? colors.chipSelectedText : colors.chipText }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CreateExerciseForm({
  initialName,
  initialMuscleGroupId,
  muscleGroups,
  onRetryGroups,
  onCreated,
  onBack,
}: {
  initialName: string;
  initialMuscleGroupId: number | null;
  muscleGroups: MuscleGroup[];
  onRetryGroups: () => void;
  onCreated: (exercise: ExerciseSummary) => void;
  onBack: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(initialName);
  const [muscleGroupId, setMuscleGroupId] = useState(initialMuscleGroupId);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (saving) return;
    const trimmed = name.trim();
    const invalidName = trimmed.length < 2;
    setNameError(invalidName ? 'Escribe un nombre de al menos 2 letras' : null);
    setGroupError(muscleGroupId === null ? 'Elige qué músculo trabaja' : null);
    setFormError(null);
    if (invalidName || muscleGroupId === null) return;

    setSaving(true);
    try {
      onCreated(
        await createExercise({ name: trimmed, muscle_group_id: muscleGroupId, equipment }),
      );
    } catch (error) {
      const message = isApiError(error) ? error.message : 'No se pudo crear el ejercicio';
      if (isApiError(error) && error.field === 'name') setNameError(message);
      else setFormError(message);
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <NavBar onBack={onBack} title="Crear ejercicio" />
      <ScrollView
        alwaysBounceVertical={false}
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label="Nombre"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setNameError(null);
          }}
          placeholder="Ej. Remo en anilla"
          maxLength={80}
          error={nameError}
          autoFocus={initialName.length === 0}
        />
        <View>
          <Text style={[styles.label, { color: colors.textSecondary }]}>¿Qué músculo trabaja?</Text>
          {muscleGroups.length === 0 ? (
            <ErrorState
              title="Sin conexión"
              message="No se pudieron cargar los músculos."
              onRetry={onRetryGroups}
            />
          ) : (
            <View style={styles.groups}>
              {muscleGroups.map((group) => (
                <Chip
                  key={group.id}
                  label={group.name}
                  selected={group.id === muscleGroupId}
                  onPress={() => {
                    setMuscleGroupId(group.id);
                    setGroupError(null);
                  }}
                />
              ))}
            </View>
          )}
          {groupError ? (
            <Text style={[styles.error, { color: colors.danger }]}>{groupError}</Text>
          ) : null}
        </View>
        <View>
          <Text style={[styles.label, { color: colors.textSecondary }]}>¿Cómo se hace?</Text>
          <View style={styles.groups}>
            {EQUIPMENT.map((item) => (
              <Chip
                key={item}
                label={equipmentLabel(item)}
                selected={item === equipment}
                onPress={() => setEquipment(item === equipment ? null : item)}
              />
            ))}
          </View>
        </View>
        {formError ? (
          <Text style={[styles.error, { color: colors.danger }]} accessibilityRole="alert">
            {formError}
          </Text>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button title="Guardar ejercicio" onPress={() => void handleSubmit()} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 24,
  },
  label: {
    ...font('500'),
    fontSize: 14,
    marginBottom: 10,
  },
  groups: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  group: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupText: {
    ...font('600'),
    fontSize: 14,
  },
  error: {
    ...font('500'),
    fontSize: 13,
    marginTop: 8,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
