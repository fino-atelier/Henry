import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { ACCENT } from '../colors';
import { useNow } from '../useNow';
import { useStoredData } from '../useStoredData';
import { getRegion } from './region';
import { useWeather } from './useWeather';
import { WeatherStatus } from './WeatherStatus';
import { WeatherView } from './WeatherView';

export function WeatherScreen() {
  const router = useRouter();
  const [now, refresh] = useNow();
  const [pulledAt, setPulledAt] = useState<Date>();
  const region = useStoredData('settings', getRegion, '지역을 불러오지 못했습니다');
  const { weather, failed, loading } = useWeather(region?.id, now);

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl
          tintColor={ACCENT}
          // 앱으로 돌아와 저절로 받을 때는 표시하지 않는다.
          refreshing={loading && pulledAt === now}
          onRefresh={() => setPulledAt(refresh())}
        />
      }
    >
      {weather && (
        <WeatherView weather={weather} now={now} onChangeRegion={() => router.navigate('/region')} />
      )}
      <WeatherStatus region={region} weather={weather} failed={failed} onRetry={refresh} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 20 },
});
