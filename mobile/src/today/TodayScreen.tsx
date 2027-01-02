import { useRouter } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../Button';
import { toDate, toDateString } from '../dates';
import { getDiary, headline } from '../diaries/diaries';
import { formatMoods } from '../diaries/moods';
import { EarthquakeList } from '../earthquakes/EarthquakeList';
import { EARTHQUAKES_PATH, getMinMagnitude, useEarthquakes } from '../earthquakes/earthquakes';
import { formatPeriod, includesDate } from '../schedules/period';
import { listSchedules } from '../schedules/schedules';
import { Text } from '../Text';
import { themedStyles, useColors } from '../theme';
import { TodoItem } from '../todos/TodoItem';
import { listTodos, pickToday, setTodoDone, type Todo } from '../todos/todos';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { useNow } from '../useNow';
import { useStoredData } from '../useStoredData';
import { getRegion } from '../weather/region';
import { useWarnings, useWeather } from '../weather/useRegionData';
import { WarningList } from '../weather/WarningList';
import { WeatherCard } from '../weather/WeatherCard';
import { WeatherStatus } from '../weather/WeatherStatus';

export function TodayScreen() {
  const styles = useStyles();
  const large = useLargeText();
  const colors = useColors();
  const router = useRouter();
  const db = useSQLiteContext();
  const [now, refresh] = useNow();
  const [pulledAt, setPulledAt] = useState<Date>();
  const today = toDateString(now);

  const region = useStoredData('settings', getRegion, '지역을 불러오지 못했습니다');
  const { data: weather, failed, loading } = useWeather(region?.id, now);
  const warnings = useWarnings(region?.id, now);
  const { loading: earthquakesLoading, ...earthquakes } = useEarthquakes(EARTHQUAKES_PATH, now);
  const minMagnitude = useStoredData('settings', getMinMagnitude, '설정을 불러오지 못했습니다');

  const readSchedules = useCallback(
    (db: SQLiteDatabase) => listSchedules(db, today, today),
    [today]
  );
  const readDiary = useCallback((db: SQLiteDatabase) => getDiary(db, today), [today]);
  const schedules = useStoredData('schedules', readSchedules, '일정을 불러오지 못했습니다')?.filter(
    ({ period }) => includesDate(period, today)
  );
  const allTodos = useStoredData('todos', listTodos, '할 일을 불러오지 못했습니다');
  const todos = allTodos && pickToday(allTodos, today);
  const diary = useStoredData('diaries', readDiary, '일기를 불러오지 못했습니다');

  const day = toDate(today, null);
  const date = `${day.getMonth() + 1}월 ${day.getDate()}일 ${'일월화수목금토'[day.getDay()]}요일`;

  async function toggle({ id, done }: Todo) {
    try {
      await setTodoDone(db, id, !done);
    } catch {
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.');
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.heading} accessibilityRole="header">
          오늘
        </Text>
        <Button
          style={styles.settings}
          onPress={() => router.navigate('/settings')}
          accessibilityRole="button"
          accessibilityLabel="설정"
        >
          <SymbolView
            name={{ ios: 'gearshape', android: 'settings' }}
            size={26}
            tintColor={colors.textSecondary}
          />
        </Button>
      </View>
      <Text style={styles.date}>{date}</Text>

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            tintColor={colors.accent}
            // 앱으로 돌아와 저절로 받을 때는 표시하지 않는다.
            refreshing={(loading || earthquakesLoading) && pulledAt === now}
            onRefresh={() => setPulledAt(refresh())}
          />
        }
      >
        {minMagnitude !== undefined && (
          <EarthquakeList {...earthquakes} now={now} minMagnitude={minMagnitude} />
        )}
        {region && (
          <WarningList {...warnings} now={now} onPress={() => router.navigate('/weather')} />
        )}
        {weather && <WeatherCard weather={weather} onPress={() => router.navigate('/weather')} />}
        <WeatherStatus region={region} weather={weather} failed={failed} onRetry={refresh} />

        {/* 날씨와 달리 기기에 저장된 내용이라 인터넷이 끊겨도 보인다. */}
        <Section title="할 일" onPress={() => router.navigate('/todos')}>
          {todos?.shown.map((todo) => (
            <TodoItem key={todo.id} todo={todo} now={now} onToggle={() => toggle(todo)} />
          ))}
          {todos?.shown.length === 0 && (
            <Text style={styles.empty}>오늘까지 해야 할 일이 없어요.</Text>
          )}
          {todos !== undefined && todos.others > 0 && (
            <Text style={styles.others}>그 밖에 남은 할 일 {todos.others}개</Text>
          )}
        </Section>

        <Section title="일정" onPress={() => router.navigate('/schedules')}>
          {schedules?.map(({ id, title, period }) => (
            <View key={id} style={styles.row} accessible>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.detail}>{formatPeriod(period, now)}</Text>
            </View>
          ))}
          {schedules?.length === 0 && <Text style={styles.empty}>오늘은 일정이 없어요.</Text>}
        </Section>

        <Section title="일기" onPress={() => router.navigate('/diaries')}>
          {diary !== undefined && (
            <Button
              style={styles.row}
              onPress={() => router.navigate(`/diary/${today}`)}
              accessibilityRole="button"
            >
              {diary ? (
                <>
                  {headline(diary) !== '' && (
                    <Text style={styles.title} numberOfLines={large ? 3 : 1}>
                      {headline(diary)}
                    </Text>
                  )}
                  {diary.moods.length > 0 && (
                    <Text style={styles.detail}>{formatMoods(diary.moods)}</Text>
                  )}
                </>
              ) : (
                <Text style={styles.write}>오늘 하루를 기록해 보세요!</Text>
              )}
            </Button>
          )}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

type SectionProps = { title: string; onPress: () => void; children: ReactNode };

function Section({ title, onPress, children }: SectionProps) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      {/* 줄 전체를 누를 수 있지만, VoiceOver는 제목과 버튼을 따로 읽는다. */}
      <Button style={styles.sectionHeader} onPress={onPress} accessible={false}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
        <Button
          style={styles.more}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${title} 모두 보기`}
        >
          <Text style={styles.moreText} maxFontSizeMultiplier={2}>
            모두 보기
          </Text>
        </Button>
      </Button>
      {children}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  // 누르는 곳은 넓게 두고, 톱니바퀴는 오른쪽 끝에 맞춘다.
  settings: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  heading: { ...type.largeTitle, color: colors.text },
  date: { marginTop: 4, marginBottom: 12, ...type.subheadline, color: colors.textTertiary },
  scroll: { paddingBottom: 24 },
  section: { marginTop: 24 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  sectionTitle: { ...type.title3, color: colors.text },
  more: { minHeight: 44, justifyContent: 'center' },
  moreText: { ...type.subheadline, color: colors.accent },
  row: {
    gap: 4,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  title: { ...type.body, color: colors.text },
  detail: { ...type.subheadline, color: colors.textTertiary },
  write: { ...type.body, color: colors.accent },
  empty: { paddingVertical: 10, ...type.callout, color: colors.textTertiary },
  others: { marginTop: 10, ...type.subheadline, color: colors.textTertiary },
}));
