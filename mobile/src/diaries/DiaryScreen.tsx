import { useRouter } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../Button';
import { monthWeeks } from '../calendar/calendar';
import { MonthCalendar } from '../calendar/MonthCalendar';
import { ACCENT } from '../colors';
import { formatDate, toDateString } from '../dates';
import { useNow } from '../useNow';
import { useStoredData } from '../useStoredData';
import { headline, listDiaries, searchDiaries, type Diary } from './diaries';
import { formatMoods } from './moods';

export function DiaryScreen() {
  const router = useRouter();
  const [now] = useNow();
  const today = toDateString(now);
  const [shown, setShown] = useState(today);
  const [search, setSearch] = useState('');
  const searching = search.trim() !== '';

  // 달력에는 앞뒤 달의 날짜도 보이므로 그날들의 일기까지 읽는다.
  const days = monthWeeks(shown).flat();
  const from = days[0];
  const to = days[days.length - 1];
  const read = useCallback((db: SQLiteDatabase) => listDiaries(db, from, to), [from, to]);
  const find = useCallback((db: SQLiteDatabase) => searchDiaries(db, search), [search]);
  const visible = useStoredData('diaries', read, '일기를 불러오지 못했습니다');
  const found = useStoredData('diaries', find, '일기를 찾지 못했습니다');

  const month = shown.slice(0, 7);
  const diaries = searching ? found : visible?.filter(({ date }) => date.startsWith(month));

  function emptyText() {
    if (searching) return '찾는 일기가 없어요.';
    if (month === today.slice(0, 7)) {
      return '이달에는 아직 일기가 없어요.\n오늘의 이야기를 들려주세요.';
    }
    return '이달에는 일기가 없어요.';
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.heading} accessibilityRole="header">
          일기
        </Text>
        <Button
          style={styles.add}
          onPress={() => router.navigate(`/diary/${today}`)}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>오늘 일기</Text>
        </Button>
      </View>

      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        returnKeyType="search"
        clearButtonMode="while-editing"
        autoCorrect={false}
        placeholder="일기 검색"
        placeholderTextColor="#667085"
        accessibilityLabel="일기 검색"
      />

      <FlatList
        data={diaries}
        keyExtractor={(diary) => diary.date}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          searching ? undefined : (
            <View style={styles.calendar}>
              <MonthCalendar
                shown={shown}
                today={today}
                now={now}
                mark="hat"
                markLabel="일기 있음"
                isMarked={(date) => visible?.some((diary) => diary.date === date) ?? false}
                lastDate={today}
                onMove={setShown}
                onSelect={(date) => router.navigate(`/diary/${date}`)}
              />
            </View>
          )
        }
        renderItem={({ item }) => (
          <DiaryRow diary={item} now={now} onPress={() => router.navigate(`/diary/${item.date}`)} />
        )}
        ListEmptyComponent={diaries ? <Text style={styles.empty}>{emptyText()}</Text> : undefined}
      />
    </SafeAreaView>
  );
}

function DiaryRow({ diary, now, onPress }: { diary: Diary; now: Date; onPress: () => void }) {
  const date = formatDate(diary.date, now);
  const moods = formatMoods(diary.moods);
  const text = headline(diary);

  return (
    <Button style={styles.row} onPress={onPress} accessibilityRole="button">
      <Text style={styles.detail}>{moods ? `${date} · ${moods}` : date}</Text>
      {text !== '' && (
        <Text style={styles.title} numberOfLines={1}>
          {text}
        </Text>
      )}
    </Button>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  heading: { fontSize: 30, fontWeight: '700', color: '#101828' },
  add: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: ACCENT,
  },
  addText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  search: {
    minHeight: 48,
    marginTop: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#98a2b3',
    borderRadius: 10,
    fontSize: 17,
    color: '#101828',
  },
  calendar: { marginBottom: 8 },
  row: {
    gap: 4,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#d0d5dd',
  },
  title: { fontSize: 17, fontWeight: '600', color: '#101828' },
  detail: { fontSize: 14, color: '#667085' },
  empty: { marginTop: 24, textAlign: 'center', fontSize: 16, lineHeight: 24, color: '#667085' },
});
