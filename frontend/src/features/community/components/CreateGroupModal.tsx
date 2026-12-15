import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import { Button, SegmentedControl, TextField, useToast } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { createGroup } from '../groupsApi';
import type { GroupDetail } from '../types';
import { Sheet } from './SocialPopups';

type VisibilityOption = 'public' | 'private';

export function CreateGroupSheet({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: (group: GroupDetail) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<VisibilityOption>('public');
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) {
      setName('');
      setDescription('');
      setVisibility('public');
      setNameError(null);
      setSubmitting(false);
    }
  }, [visible]);

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setNameError('El nombre debe tener al menos 2 caracteres');
      return;
    }
    setNameError(null);
    setSubmitting(true);
    try {
      const created = await createGroup({
        name: trimmed,
        description: description.trim() || null,
        is_public: visibility === 'public',
      });
      showToast({ message: `Grupo "${created.name}" creado`, type: 'success' });
      onCreated(created);
    } catch (err) {
      const message = isApiError(err) ? err.message : 'No se pudo crear el grupo';
      showToast({ message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={[styles.title, { color: colors.text }]}>Nuevo grupo</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Entrena con tu gente, comparte tus entrenos terminados y compite en el ranking semanal.
      </Text>

      <TextField
        label="Nombre"
        value={name}
        onChangeText={(value) => {
          setName(value);
          if (nameError) setNameError(null);
        }}
        placeholder="Ej. Fuerza Córdoba"
        maxLength={60}
        error={nameError}
        style={styles.field}
      />

      <TextField
        label="Descripción (opcional)"
        value={description}
        onChangeText={setDescription}
        placeholder="De qué va el grupo o cuándo entrenáis"
        maxLength={300}
        multiline
        style={styles.field}
      />

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Visibilidad</Text>
        <SegmentedControl
          value={visibility}
          onChange={setVisibility}
          options={[
            { value: 'public', label: 'Público' },
            { value: 'private', label: 'Privado' },
          ]}
        />
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          {visibility === 'public'
            ? 'Cualquiera puede encontrarlo en Explorar o unirse con el código.'
            : 'Solo se puede entrar mediante el código de invitación del grupo.'}
        </Text>
      </View>

      <Button
        title="Crear grupo"
        onPress={() => void handleSubmit()}
        loading={submitting}
        loadingTitle="Creando..."
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...font('700'),
    fontSize: 22,
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  subtitle: {
    ...font('400'),
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  field: {
    marginBottom: 14,
  },
  label: {
    ...font('500'),
    fontSize: 13,
    marginBottom: 8,
    marginLeft: 4,
  },
  hint: {
    ...font('400'),
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
    marginLeft: 4,
  },
});
