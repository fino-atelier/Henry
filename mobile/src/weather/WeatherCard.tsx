import { View } from 'react-native';

import { Button } from '../Button';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { fullName } from './region';
import { describe, formatDegrees, localHour, type Weather } from './weather';
import { WeatherIcon } from './WeatherIcon';

// 오늘 화면에 보여주는 짧은 날씨. 누르면 자세한 날씨가 열린다.
export function WeatherCard({ weather, onPress }: { weather: Weather; onPress: () => void }) {
  const styles = useStyles();
  const large = useLargeText();
  const { current, days, region, source } = weather;
  const hour = localHour(current.observedAt);
  const today = days[0];

  return (
    <Button
      style={[styles.card, large && styles.cardLarge]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint="시간별, 날짜별 날씨를 엽니다"
    >
      <WeatherIcon condition={current} hour={hour} size={44} />
      <Text style={styles.temperature}>{formatDegrees(current.temperature)}</Text>
      <View style={[styles.content, large && styles.contentLarge]}>
        <Text style={styles.label}>{describe(current, hour)?.label}</Text>
        {today && (
          <Text style={styles.detail}>
            최저 {formatDegrees(today.low)} · 최고 {formatDegrees(today.high)}
          </Text>
        )}
        <Text style={styles.detail}>
          {fullName(region)} · {source}
        </Text>
      </View>
    </Button>
  );
}

const useStyles = themedStyles((colors) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.card,
  },
  cardLarge: { flexWrap: 'wrap' },
  temperature: { ...type.largeTitle, fontWeight: '400', color: colors.text },
  content: { flex: 1, gap: 2 },
  contentLarge: { flex: 0, width: '100%' },
  label: { ...type.headline, color: colors.text },
  detail: { ...type.subheadline, color: colors.textSecondary },
}));
