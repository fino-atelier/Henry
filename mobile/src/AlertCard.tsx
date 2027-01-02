import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';

import { Button } from './Button';
import { type Colors } from './colors';
import { Text } from './Text';
import { themedStyles, useColors } from './theme';
import { type } from './typography';

type Props = {
  tone: keyof Colors['alert'];
  title: string;
  detail: string;
  onPress?: () => void;
  hint?: string;
};

export function AlertCard({ tone, title, detail, onPress, hint }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { color, backgroundColor } = colors.alert[tone];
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

const useStyles = themedStyles((colors) => ({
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
  detail: { ...type.subheadline, lineHeight: 22, color: colors.textSecondary },
}));
