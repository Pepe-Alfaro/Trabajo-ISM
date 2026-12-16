import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { API_BASE_URL } from '@/core/api';
import { font, useTheme } from '@/core/theme';

const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, '');

export function resolveAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.startsWith('/') ? `${API_ORIGIN}${url}` : url;
}

export type UserAvatarProps = {
  name: string;
  url?: string | null;
  size?: number;
  tone?: 'primary' | 'neutral';
  style?: StyleProp<ViewStyle>;
};

export function UserAvatar({
  name,
  url,
  size = 44,
  tone = 'neutral',
  style,
}: UserAvatarProps): React.JSX.Element {
  const { colors } = useTheme();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const source = resolveAvatarUrl(url);
  const showImage = source !== null && failedUrl !== source;
  const background = tone === 'primary' ? colors.primary : colors.surfaceStrong;
  const textColor = tone === 'primary' ? colors.primaryText : colors.text;
  const initial = Array.from(name.replace(/^@/, '').trim())[0]?.toUpperCase() ?? '?';

  return (
    <View
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: background },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri: source }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          onError={() => setFailedUrl(source)}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={[styles.initial, { color: textColor, fontSize: Math.round(size * 0.4) }]}>
          {initial}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initial: {
    ...font('700'),
  },
});
