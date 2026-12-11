import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { formatNumber } from '@/core/format';
import { haptics } from '@/core/haptics';
import { font, useTheme } from '@/core/theme';

export type LinePoint = {
  key: string;
  value: number;
};

const PAD_TOP = 12;
const PAD_BOTTOM = 8;
const LABEL_WIDTH = 40;
const GRID_LINES = 3;

function niceStep(range: number, count: number): number {
  const raw = range / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function LineChart({
  data,
  height = 160,
  axisLabels,
  decimals,
  accessibilityLabel,
  onScrub,
}: {
  data: LinePoint[];
  height?: number;
  axisLabels?: string[];
  decimals: number;
  accessibilityLabel: string;
  onScrub?: (index: number | null) => void;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const accent = isDark ? colors.primary : colors.primaryStrong;
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const activeRef = useRef<number | null>(null);

  const plotWidth = Math.max(0, width - LABEL_WIDTH);
  const plotHeight = height - PAD_TOP - PAD_BOTTOM;

  const scale = useMemo(() => {
    const values = data.map((d) => d.value);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const spread = rawMax - rawMin || Math.max(rawMax * 0.1, 1);
    const step = niceStep(spread * 1.2, GRID_LINES - 1);
    const min = Math.max(0, Math.floor((rawMin - spread * 0.1) / step) * step);
    const max = Math.max(min + step * (GRID_LINES - 1), Math.ceil((rawMax + spread * 0.1) / step) * step);
    const ticks = Array.from({ length: GRID_LINES }, (_, i) => min + ((max - min) * i) / (GRID_LINES - 1));
    return { min, max, ticks };
  }, [data]);

  const xFor = (i: number) =>
    data.length === 1 ? plotWidth / 2 : 6 + (i * (plotWidth - 12)) / (data.length - 1);
  const yFor = (v: number) =>
    PAD_TOP + plotHeight - ((v - scale.min) / (scale.max - scale.min || 1)) * plotHeight;

  const points = data.map((d, i) => ({ x: xFor(i), y: yFor(d.value) }));
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const baseline = PAD_TOP + plotHeight;
  const area =
    points.length > 1
      ? `${line} L${points[points.length - 1].x.toFixed(1)},${baseline} L${points[0].x.toFixed(1)},${baseline} Z`
      : '';

  const responder = useMemo(() => {
    const indexAt = (x: number) => {
      if (data.length <= 1) return 0;
      const ratio = (x - 6) / Math.max(1, plotWidth - 12);
      return Math.min(data.length - 1, Math.max(0, Math.round(ratio * (data.length - 1))));
    };
    const update = (index: number | null) => {
      if (activeRef.current === index) return;
      activeRef.current = index;
      if (index !== null) haptics.selection();
      setActive(index);
      onScrub?.(index);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => update(indexAt(event.nativeEvent.locationX)),
      onPanResponderMove: (event) => update(indexAt(event.nativeEvent.locationX)),
      onPanResponderRelease: () => update(null),
      onPanResponderTerminate: () => update(null),
    });
  }, [plotWidth, data.length, onScrub]);

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const last = points[points.length - 1];
  const focus = active !== null ? points[active] : null;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <View style={{ height }} onLayout={onLayout}>
        {width > 0 ? (
          <>
            <Svg width={width} height={height}>
              <Defs>
                <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={accent} stopOpacity={0.22} />
                  <Stop offset="1" stopColor={accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {scale.ticks.map((tick) => (
                <Line
                  key={tick}
                  x1={0}
                  x2={plotWidth}
                  y1={yFor(tick)}
                  y2={yFor(tick)}
                  stroke={colors.border}
                  strokeWidth={StyleSheet.hairlineWidth}
                />
              ))}
              {area ? <Path d={area} fill="url(#area)" /> : null}
              {points.length > 1 ? (
                <Path
                  d={line}
                  stroke={accent}
                  strokeWidth={2}
                  fill="none"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}
              {focus ? (
                <Line
                  x1={focus.x}
                  x2={focus.x}
                  y1={PAD_TOP}
                  y2={baseline}
                  stroke={colors.textMuted}
                  strokeWidth={1}
                />
              ) : null}
              {(focus ?? last) ? (
                <Circle
                  cx={(focus ?? last).x}
                  cy={(focus ?? last).y}
                  r={5}
                  fill={accent}
                  stroke={colors.surface}
                  strokeWidth={2}
                />
              ) : null}
            </Svg>
            {scale.ticks.map((tick) => (
              <Text
                key={tick}
                style={[
                  styles.tick,
                  { color: colors.textMuted, top: yFor(tick) - 8, width: LABEL_WIDTH - 6 },
                ]}
                numberOfLines={1}
              >
                {formatNumber(tick, decimals)}
              </Text>
            ))}
            <View style={[StyleSheet.absoluteFill, { right: LABEL_WIDTH }]} {...responder.panHandlers} />
          </>
        ) : null}
      </View>
      {axisLabels && axisLabels.length > 0 ? (
        <View style={[styles.axis, { marginRight: LABEL_WIDTH }]}>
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
  tick: {
    ...font('500'),
    position: 'absolute',
    right: 0,
    fontSize: 11,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  axis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  axisLabel: {
    ...font('500'),
    fontSize: 12,
  },
});
