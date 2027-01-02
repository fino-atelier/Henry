import { useRouter } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../Button';
import { visibleRange } from '../calendar/calendar';
import { MonthCalendar } from '../calendar/MonthCalendar';
import { formatDate, toDateString } from '../dates';
import { Text } from '../Text';
import { themedStyles, useColors } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { useNow } from '../useNow';
import { useStoredData } from '../useStoredData';
import { headline, listDiaries, searchDiaries, type Diary } from './diaries';
import { formatMoods } from './moods';

export function DiaryScreen() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const [now] = useNow();
  const today = toDateString(now);
  const [shown, setShown] = useState(today);
  const [search, setSearch] = useState('');
  const searching = search.trim() !== '';

  // 옆으로 넘길 때 바로 보이도록 앞뒤 달의 일기까지 읽는다.
  const { from, to } = visibleRange(shown);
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
          <Text style={styles.addText} maxFontSizeMultiplier={2}>
            오늘 일기
          </Text>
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
        placeholderTextColor={colors.textTertiary}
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
  const styles = useStyles();
  const large = useLargeText();
  const date = formatDate(diary.date, now);
  const moods = formatMoods(diary.moods);
  const text = headline(diary);

  return (
    <Button style={styles.row} onPress={onPress} accessibilityRole="button">
      <Text style={styles.detail}>{moods ? `${date} · ${moods}` : date}</Text>
      {text !== '' && (
        <Text style={styles.title} numberOfLines={large ? 3 : 1}>
          {text}
        </Text>
      )}
    </Button>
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
  heading: { ...type.largeTitle, color: colors.text },
  add: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.accentFill,
  },
  addText: { ...type.callout, fontWeight: '600', color: colors.onAccent },
  search: {
    minHeight: 48,
    marginTop: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    ...type.body,
    color: colors.text,
  },
  calendar: { marginBottom: 8 },
  row: {
    gap: 4,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  title: { ...type.headline, color: colors.text },
  detail: { ...type.subheadline, color: colors.textTertiary },
  empty: {
    marginTop: 24,
    textAlign: 'center',
    ...type.callout,
    lineHeight: 24,
    color: colors.textTertiary,
  },
}));
