import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from '@/core/theme';

export type BarDatum = {
  key: string;
  value: number;
};

export function BarChart({
  data,
  height = 140,
  axisLabels,
}: {
  data: BarDatum[];
  height?: number;
  axisLabels?: string[];
}): React.JSX.Element {
  const { colors } = useTheme();
  const values = data.map((d) => d.value);
  const max = Math.max(...values, 0);
  const min = Math.min(...values, max);
  const floor = max > 0 ? Math.max(0, min - (max - min) * 0.6 - max * 0.05) : 0;
  const range = Math.max(max - floor, 1);

  return (
    <View>
      <View style={[styles.bars, { height }]}>
        {data.map((d, i) => {
          const last = i === data.length - 1;
          const ratio = max > 0 ? (d.value - floor) / range : 0;
          return (
            <View
              key={d.key}
              style={[
                styles.bar,
                {
                  height: Math.max(6, ratio * height),
                  backgroundColor: last ? colors.primary : colors.surfaceStrong,
                },
              ]}
            />
          );
        })}
      </View>
      {axisLabels && axisLabels.length > 0 ? (
        <View style={styles.axis}>
          {axisLabels.map((label, i) => (
            <Text key={`${label}-${i}`} style={[styles.axisLabel, { color: colors.textMuted }]}>
              {label}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  bar: {
    flex: 1,
    maxWidth: 28,
    borderRadius: 4,
  },
  axis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  axisLabel: {
    ...font('500'),
    fontSize: 12,
  },
});
