import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ACCENT } from '../colors';
import { formatDate, formatTime } from '../dates';
import { fullName } from './region';
import {
  describe,
  formatDegrees,
  localHour,
  localTime,
  type Condition,
  type Weather,
} from './weather';

type Props = { weather: Weather; now: Date; onChangeRegion: () => void };

export function WeatherView({ weather, now, onChangeRegion }: Props) {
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
      <Pressable
        style={styles.region}
        onPress={onChangeRegion}
        accessibilityRole="button"
        accessibilityHint="다른 지역을 고릅니다"
      >
        <Text style={styles.regionName}>{fullName(region)}</Text>
        <Text style={styles.change}>변경</Text>
      </Pressable>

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
        <View key={day.date} style={styles.day} accessible>
          <Text style={styles.dayName}>{formatDate(day.date, now)}</Text>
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

function WeatherIcon(props: { condition: Condition; hour?: number; size: number }) {
  const look = describe(props.condition, props.hour);
  if (!look) return null;
  return (
    <SymbolView
      name={look.icon}
      size={props.size}
      tintColor={ACCENT}
      accessibilityLabel={look.label}
    />
  );
}

const formatHour = (hour: number) => `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}시`;
const formatChance = (chance: number | null) => (chance === null ? '' : `강수 ${chance}%`);

const styles = StyleSheet.create({
  region: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 },
  regionName: { flexShrink: 1, fontSize: 17, fontWeight: '600', color: '#101828' },
  change: { fontSize: 15, color: ACCENT },
  now: { flexDirection: 'row', alignItems: 'center', gap: 20, marginVertical: 12 },
  temperature: { fontSize: 52, fontWeight: '300', color: '#101828' },
  label: { fontSize: 17, color: '#101828' },
  detail: { marginTop: 4, fontSize: 15, color: '#475467' },
  hours: { marginTop: 20, marginBottom: 8 },
  hour: { alignItems: 'center', gap: 8, marginRight: 20 },
  value: { fontSize: 16, fontWeight: '600', color: '#101828' },
  small: { fontSize: 13, color: '#667085' },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#d0d5dd',
  },
  dayName: { flex: 1, fontSize: 16, color: '#101828' },
  range: { minWidth: 84, textAlign: 'right', fontSize: 16, color: '#101828' },
  source: { marginTop: 12, marginBottom: 24, fontSize: 13, color: '#667085' },
});
