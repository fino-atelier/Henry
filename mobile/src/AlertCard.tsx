import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Button } from './Button';
import { Text } from './Text';
import { type } from './typography';

// 관리자 지도와 같은 뜻의 색이다. 경보는 빨강, 주의보는 테라코타, 아직 발효 전이면 노랑.
const TONES = {
  warning: { color: '#9b0821', backgroundColor: '#fdecee' },
  advisory: { color: '#a8431f', backgroundColor: '#fdf0ea' },
  upcoming: { color: '#7a5d00', backgroundColor: '#fdf6d8' },
};

type Props = {
  tone: keyof typeof TONES;
  title: string;
  detail: string;
  onPress?: () => void;
  hint?: string;
};

export function AlertCard({ tone, title, detail, onPress, hint }: Props) {
  const { color, backgroundColor } = TONES[tone];
  return (
    <Button
      style={[styles.card, { backgroundColor, borderColor: color }]}
      disabled={!onPress}
      onPress={onPress}
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={hint}
    >
      <SymbolView
        name={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }}
        size={26}
        tintColor={color}
      />
      <View style={styles.content}>
        <Text style={[styles.title, { color }]}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
    </Button>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderRadius: 16,
  },
  content: { flex: 1, gap: 2 },
  title: type.headline,
  detail: { ...type.subheadline, lineHeight: 22, color: '#475467' },
});
