import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '../Button';
import { formatDate, formatTime } from '../dates';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { fullName } from './region';
import { describe, formatDegrees, localHour, localTime, type Weather } from './weather';
import { WeatherIcon } from './WeatherIcon';

type Props = { weather: Weather; now: Date; onChangeRegion: () => void };

export function WeatherView({ weather, now, onChangeRegion }: Props) {
  const styles = useStyles();
  const large = useLargeText();
  const { current, hours, days, region, source } = weather;
  const hour = localHour(current.observedAt);
  const today = days[0];
  const details = [
    current.humidity !== null && `습도 ${Math.round(current.humidity)}%`,
    current.windSpeed !== null && `바람 ${current.windSpeed}m/s`,
    current.rainfall !== null && current.rainfall > 0 && `1시간 강수량 ${current.rainfall}mm`,
  ].filter(Boolean);

  return (
    <>
      <Button
        style={[styles.region, large && styles.wrap]}
        onPress={onChangeRegion}
        accessibilityRole="button"
        accessibilityHint="다른 지역을 고릅니다"
      >
        <Text style={styles.regionName}>{fullName(region)}</Text>
        <Text style={styles.change}>변경</Text>
      </Button>

      <View style={styles.now}>
        <WeatherIcon condition={current} hour={hour} size={64} />
        <View>
          <Text style={styles.temperature}>{formatDegrees(current.temperature)}</Text>
          <Text style={styles.label}>{describe(current, hour)?.label}</Text>
        </View>
      </View>
      {today && (
        <Text style={styles.detail}>
          최저 {formatDegrees(today.low)} · 최고 {formatDegrees(today.high)}
        </Text>
      )}
      <Text style={styles.detail}>{details.join(' · ')}</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.hours}>
        {hours.map((item) => (
          <View key={item.time} style={styles.hour} accessible>
            <Text style={styles.small}>{formatHour(localHour(item.time))}</Text>
            <WeatherIcon condition={item} hour={localHour(item.time)} size={26} />
            <Text style={styles.value}>{formatDegrees(item.temperature)}</Text>
            <Text style={styles.small}>{formatChance(item.precipitationChance)}</Text>
          </View>
        ))}
      </ScrollView>

      {days.map((day) => (
        <View key={day.date} style={[styles.day, large && styles.wrap]} accessible>
          <Text style={[styles.dayName, large && styles.dayNameLarge]}>
            {formatDate(day.date, now)}
          </Text>
          <Text style={styles.small}>{formatChance(day.precipitationChance)}</Text>
          <WeatherIcon condition={day} size={24} />
          <Text style={styles.range}>
            {formatDegrees(day.low)} / {formatDegrees(day.high)}
          </Text>
        </View>
      ))}

      <Text style={styles.source}>
        자료: {source} · {formatTime(localTime(current.observedAt))} 관측
      </Text>
    </>
  );
}

const formatHour = (hour: number) => `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}시`;
const formatChance = (chance: number | null) => (chance === null ? '' : `강수 ${chance}%`);

const useStyles = themedStyles((colors) => ({
  region: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 },
  wrap: { flexWrap: 'wrap', paddingVertical: 8 },
  regionName: { flexShrink: 1, ...type.headline, color: colors.text },
  change: { ...type.subheadline, color: colors.accent },
  now: { flexDirection: 'row', alignItems: 'center', gap: 20, marginVertical: 12 },
  temperature: { ...type.display, color: colors.text },
  label: { ...type.body, color: colors.text },
  detail: { marginTop: 4, ...type.subheadline, color: colors.textSecondary },
  hours: { marginTop: 20, marginBottom: 8 },
  hour: { alignItems: 'center', gap: 8, marginRight: 20 },
  value: { ...type.callout, fontWeight: '600', color: colors.text },
  small: { ...type.footnote, color: colors.textTertiary },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  dayName: { flex: 1, ...type.callout, color: colors.text },
  dayNameLarge: { flex: 0, width: '100%' },
  range: { minWidth: 84, textAlign: 'right', ...type.callout, color: colors.text },
  source: { marginTop: 12, marginBottom: 24, ...type.footnote, color: colors.textTertiary },
}));
