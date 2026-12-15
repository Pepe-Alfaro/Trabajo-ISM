import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Overline } from '@/core/components';
import type { AuthStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

type WelcomeNavProp = NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;

const SLIDES = [
  {
    title: 'Registra cada serie en dos toques',
    body: 'Peso y repeticiones con un teclado pensado para usar entre series, con una mano.',
  },
  {
    title: 'Supera lo que hiciste la última vez',
    body: 'Cada serie muestra tu marca anterior para que sepas exactamente qué levantar.',
  },
  {
    title: 'Mira cómo progresas',
    body: 'Récords personales, 1RM estimado y volumen de cada ejercicio, semana a semana.',
  },
];

const BARS = [0.42, 0.5, 0.46, 0.58, 0.62, 0.58, 0.7, 0.74, 0.78, 0.86, 0.82, 1];

function Wordmark(): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.wordmark} accessibilityLabel="lift">
      <Text style={[styles.wordmarkText, { color: colors.text }]}>lift</Text>
      <View style={[styles.wordmarkDot, { backgroundColor: colors.primary }]} />
    </View>
  );
}

function SetsIllustration(): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.illCard, { backgroundColor: colors.surface }]}>
      <Text style={[styles.illTitle, { color: colors.text }]}>Press banca</Text>
      <View style={[styles.illRow, { backgroundColor: colors.primarySoft }]}>
        <Text style={[styles.illIndex, { color: colors.primary }]}>1</Text>
        <Text style={[styles.illPrev, { color: colors.textMuted }]}>80 × 8</Text>
        <Text style={[styles.illValue, { color: colors.text }]}>82,5</Text>
        <Text style={[styles.illValue, { color: colors.text }]}>8</Text>
        <View style={[styles.illCheck, { backgroundColor: colors.primary }]}>
          <Ionicons name="checkmark" size={20} color={colors.primaryText} />
        </View>
      </View>
      <View style={styles.illRow}>
        <Text style={[styles.illIndex, { color: colors.textMuted }]}>2</Text>
        <Text style={[styles.illPrev, { color: colors.textMuted }]}>80 × 8</Text>
        <View style={[styles.illField, { borderColor: colors.primary, backgroundColor: colors.surfaceVariant }]}>
          <Text style={[styles.illValue, { color: colors.text }]}>82,5</Text>
        </View>
        <View style={[styles.illField, { backgroundColor: colors.surfaceVariant }]}>
          <Text style={[styles.illValue, { color: colors.textFaint }]}>8</Text>
        </View>
        <View style={[styles.illCheck, { borderWidth: 2, borderColor: colors.border }]} />
      </View>
    </View>
  );
}

function CompareIllustration(): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.compare}>
      <Overline>La última vez</Overline>
      <Text style={[styles.compareValue, { color: colors.textMuted }]}>80 × 8</Text>
      <View style={[styles.compareLine, { backgroundColor: colors.border }]} />
      <Overline color={colors.primary}>Hoy</Overline>
      <Text style={[styles.compareValue, { color: colors.text }]}>82,5 × 8</Text>
    </View>
  );
}

function ChartIllustration(): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.chartIll}>
      <View style={styles.chartHeader}>
        <Overline>1RM estimado</Overline>
        <Text style={[styles.chartDelta, { color: colors.primary }]}>+14 kg</Text>
      </View>
      <View style={styles.chartBars}>
        {BARS.map((h, i) => (
          <View
            key={i}
            style={[
              styles.chartBar,
              {
                height: 140 * h,
                backgroundColor: i === BARS.length - 1 ? colors.primary : colors.surfaceStrong,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const ILLUSTRATIONS = [SetsIllustration, CompareIllustration, ChartIllustration];

export function WelcomeScreen(): React.JSX.Element {
  const navigation = useNavigation<WelcomeNavProp>();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [pagerHeight, setPagerHeight] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(next);
  };

  const goTo = (target: number) => {
    scrollRef.current?.scrollTo({ x: target * width, animated: true });
    setIndex(target);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        {index === 0 ? (
          <Wordmark />
        ) : (
          <View />
        )}
        {index < SLIDES.length - 1 ? (
          <Pressable
            onPress={() => goTo(SLIDES.length - 1)}
            hitSlop={10}
            accessibilityRole="button"
            style={index === 0 ? styles.hidden : null}
            disabled={index === 0}
          >
            <Text style={[styles.skip, { color: colors.textSecondary }]}>Saltar</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={styles.pager}
        onLayout={(e) => setPagerHeight(e.nativeEvent.layout.height)}
      >
        {SLIDES.map((slide, i) => {
          const Illustration = ILLUSTRATIONS[i];
          return (
            <View key={slide.title} style={[styles.slide, { width, height: pagerHeight || undefined }]}>
              <View style={styles.illustration}>
                <Illustration />
              </View>
              <Text style={[styles.title, { color: colors.text }]}>{slide.title}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{slide.body}</Text>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.dots} accessibilityLabel={`Paso ${index + 1} de ${SLIDES.length}`}>
        {SLIDES.map((slide, i) => (
          <View
            key={slide.title}
            style={[
              styles.dot,
              i === index
                ? { width: 24, backgroundColor: colors.primary }
                : { backgroundColor: colors.surfaceStrong },
            ]}
          />
        ))}
      </View>

      <View style={styles.actions}>
        <Button title="Crear cuenta" onPress={() => navigation.navigate('Register')} />
        <Button
          title="Iniciar sesión"
          variant="secondary"
          onPress={() => navigation.navigate('Login')}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  topBar: {
    height: 60,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hidden: {
    opacity: 0,
  },
  skip: {
    ...font('500'),
    fontSize: 16,
  },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
  },
  wordmarkText: {
    ...font('800'),
    fontSize: 26,
    letterSpacing: -1,
  },
  wordmarkDot: {
    width: 8,
    height: 8,
    borderRadius: 2.5,
    marginBottom: 7,
  },
  pager: {
    flex: 1,
  },
  slide: {
    paddingHorizontal: 24,
    justifyContent: 'flex-end',
    paddingBottom: 12,
  },
  illustration: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    ...font('700'),
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.6,
  },
  body: {
    ...font('400'),
    fontSize: 16,
    lineHeight: 24,
    marginTop: 12,
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  actions: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 12,
  },
  illCard: {
    borderRadius: 20,
    padding: 16,
    paddingTop: 20,
    gap: 10,
  },
  illTitle: {
    ...font('600'),
    fontSize: 17,
    marginLeft: 8,
    marginBottom: 2,
  },
  illRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderRadius: 12,
    paddingHorizontal: 8,
    gap: 8,
  },
  illIndex: {
    ...font('600'),
    fontSize: 14,
    width: 24,
    textAlign: 'center',
  },
  illPrev: {
    ...font('500'),
    fontSize: 14,
    flex: 1,
  },
  illValue: {
    ...font('600'),
    fontSize: 18,
    minWidth: 48,
    textAlign: 'center',
  },
  illField: {
    height: 44,
    minWidth: 64,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  illCheck: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compare: {
    gap: 6,
  },
  compareValue: {
    ...font('700'),
    fontSize: 52,
    letterSpacing: -1.5,
    marginBottom: 12,
  },
  compareLine: {
    width: 2,
    height: 44,
    marginBottom: 16,
    marginLeft: 6,
  },
  chartIll: {
    gap: 24,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chartDelta: {
    ...font('600'),
    fontSize: 15,
  },
  chartBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    height: 140,
  },
  chartBar: {
    flex: 1,
    borderRadius: 4,
  },
});
