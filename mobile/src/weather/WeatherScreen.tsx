import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';

import { themedStyles, useColors } from '../theme';
import { useNow } from '../useNow';
import { useStoredData } from '../useStoredData';
import { getRegion } from './region';
import { useWarnings, useWeather } from './useRegionData';
import { WarningList } from './WarningList';
import { WeatherStatus } from './WeatherStatus';
import { WeatherView } from './WeatherView';

export function WeatherScreen() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const [now, refresh] = useNow();
  const [pulledAt, setPulledAt] = useState<Date>();
  const region = useStoredData('settings', getRegion, '지역을 불러오지 못했습니다');
  const { data: weather, failed, loading } = useWeather(region?.id, now);
  const warnings = useWarnings(region?.id, now);

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl
          tintColor={colors.accent}
          // 앱으로 돌아와 저절로 받을 때는 표시하지 않는다.
          refreshing={loading && pulledAt === now}
          onRefresh={() => setPulledAt(refresh())}
        />
      }
    >
      {region && <WarningList {...warnings} now={now} showNone />}
      {weather && (
        <WeatherView weather={weather} now={now} onChangeRegion={() => router.navigate('/region')} />
      )}
      <WeatherStatus region={region} weather={weather} failed={failed} onRetry={refresh} />
    </ScrollView>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20 },
}));
