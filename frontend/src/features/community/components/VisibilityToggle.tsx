import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import { ConfirmDialog, useToast } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { activateVisibility, deactivateVisibility, getVisibility } from '../api';
import { useOptionalCommunity } from '../CommunityContext';
import { useVisibilityHeartbeat } from '../hooks/useVisibilityHeartbeat';
import { getCurrentLocationCoords, isLocationError, requestLocationPermission } from '../location';

export type VisibilityToggleProps = {
  workoutActive: boolean;
  muscleGroupId: number | null;
  onVisibilityChange?: (visible: boolean) => void;
  onPermissionDenied?: () => void;
};

export function VisibilityToggle({
  workoutActive,
  muscleGroupId,
  onVisibilityChange,
  onPermissionDenied,
}: VisibilityToggleProps): React.JSX.Element {
  const { colors, borderRadius, spacing } = useTheme();
  const { showToast } = useToast();
  const community = useOptionalCommunity();

  const [localVisible, setLocalVisible] = useState(false);
  const visible = community ? community.isVisible : localVisible;
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const updateVisibleState = useCallback(
    (next: boolean) => {
      setLocalVisible(next);
      community?.setVisible(next);
      onVisibilityChange?.(next);
    },
    [community, onVisibilityChange],
  );

  const updateVisibleRef = useRef(updateVisibleState);
  updateVisibleRef.current = updateVisibleState;

  useEffect(() => {
    let cancelled = false;
    getVisibility()
      .then((status) => {
        if (!cancelled) updateVisibleRef.current(status.visible);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useVisibilityHeartbeat({
    active: visible,
    muscleGroupId,
    onLostVisibility: () => {
      updateVisibleState(false);
    },
  });

  const handleDeactivate = async () => {
    setBusy(true);
    updateVisibleState(false);
    try {
      await deactivateVisibility();
      showToast({ message: 'Has dejado de ser visible', type: 'info' });
    } catch {
      // Segundo intento silencioso según CU-21
      try {
        await deactivateVisibility();
      } catch {
        // Ya quedó desactivado en UI y sin heartbeat
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePress = async () => {
    if (busy) return;

    if (visible) {
      await handleDeactivate();
      return;
    }

    if (!workoutActive) {
      showToast({
        message: 'Solo puedes ser visible mientras estás entrenando.',
        type: 'info',
      });
      return;
    }

    const granted = await requestLocationPermission();
    if (!granted) {
      onPermissionDenied?.();
      showToast({
        message: 'Activa el permiso de ubicación para poder mostrarte a gente cercana.',
        type: 'error',
      });
      return;
    }

    setConfirmOpen(true);
  };

  const handleConfirmActivate = async () => {
    setBusy(true);
    try {
      const coords = await getCurrentLocationCoords();
      await activateVisibility({
        lat: coords.lat,
        lon: coords.lon,
        muscle_group_id: muscleGroupId,
      });
      updateVisibleState(true);
      setConfirmOpen(false);
      showToast({ message: 'Ahora eres visible en tu gimnasio', type: 'success' });
    } catch (err) {
      setConfirmOpen(false);
      if (isLocationError(err) && err.code === 'permission') onPermissionDenied?.();
      showToast({
        message:
          isApiError(err) || isLocationError(err)
            ? err.message
            : 'No se pudo activar la visibilidad.',
        type: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: visible }}
        onPress={() => void handlePress()}
        disabled={busy}
        style={({ pressed }) => [
          styles.pill,
          {
            backgroundColor: visible ? colors.primarySoft : colors.surfaceVariant,
            borderColor: visible ? colors.primary : 'transparent',
            borderRadius: borderRadius.full,
            height: 36,
            paddingHorizontal: spacing.md - 4,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator
            size="small"
            color={visible ? colors.primaryStrong : colors.textSecondary}
            style={styles.icon}
          />
        ) : (
          <Ionicons
            name={visible ? 'radio-button-on' : 'people-outline'}
            size={16}
            color={visible ? colors.primaryStrong : colors.textSecondary}
            style={styles.icon}
          />
        )}
        <Text
          style={[
            styles.label,
            { color: visible ? colors.primaryStrong : colors.textSecondary },
          ]}
        >
          {visible ? 'Visible para otros' : 'Entrenar acompañado'}
        </Text>
      </Pressable>

      <ConfirmDialog
        visible={confirmOpen}
        title="Hacerte visible"
        message="Los usuarios cercanos verán tu nombre de usuario, distancia aproximada y grupo muscular. Nunca se muestra tu ubicación exacta y se desactiva automáticamente al terminar el entrenamiento."
        confirmText="Activar"
        cancelText="Cancelar"
        loading={busy}
        onConfirm={() => void handleConfirmActivate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  icon: {
    marginRight: 6,
  },
  label: {
    ...font('600'),
    fontSize: 13,
  },
});
