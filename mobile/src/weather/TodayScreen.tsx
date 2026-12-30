import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ACCENT } from '../colors';
import { toDate, toDateString } from '../dates';
import { useNow } from '../useNow';
import { useStoredData } from '../useStoredData';
import { getRegion } from './region';
import { useWeather } from './useWeather';
import { WeatherView } from './WeatherView';

export function TodayScreen() {
  const router = useRouter();
  const [now, refresh] = useNow();
  const region = useStoredData('settings', getRegion, '지역을 불러오지 못했습니다');
  const { weather, failed, loading } = useWeather(region?.id, now);
  const [pulledAt, setPulledAt] = useState<Date>();

  const today = toDate(toDateString(now), null);
  const date = `${today.getMonth() + 1}월 ${today.getDate()}일 ${'일월화수목금토'[today.getDay()]}요일`;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <Text style={styles.heading} accessibilityRole="header">
        오늘
      </Text>
      <Text style={styles.date}>{date}</Text>

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          region ? (
            <RefreshControl
              tintColor={ACCENT}
              // 앱으로 돌아와 저절로 받을 때는 표시하지 않는다.
              refreshing={loading && pulledAt === now}
              onRefresh={() => setPulledAt(refresh())}
            />
          ) : undefined
        }
      >
        {region === null && (
          <>
            <Text style={styles.message}>어느 지역의 날씨를 알려드릴까요?</Text>
            <Button label="지역 선택" onPress={() => router.navigate('/region')} />
          </>
        )}
        {region && weather && (
          <WeatherView
            weather={weather}
            now={now}
            onChangeRegion={() => router.navigate('/region')}
          />
        )}
        {region && !weather && !failed && (
          <Text style={styles.message}>{region.name}의 날씨를 불러오고 있어요.</Text>
        )}
        {region && failed && (
          <>
            <Text style={styles.message}>
              {weather ? '새 날씨를 받지 못해 이전 날씨를 보여드려요.' : '날씨를 받지 못했어요.'}
            </Text>
            <Button label="다시 시도" onPress={refresh} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.button} onPress={onPress} accessibilityRole="button">
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 20 },
  heading: { marginTop: 16, fontSize: 30, fontWeight: '700', color: '#101828' },
  date: { marginTop: 4, marginBottom: 12, fontSize: 15, color: '#667085' },
  message: { marginTop: 24, textAlign: 'center', fontSize: 16, lineHeight: 24, color: '#667085' },
  button: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    marginTop: 16,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: ACCENT,
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#fff' },
});
