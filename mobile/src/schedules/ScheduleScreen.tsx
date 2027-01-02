import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../Button';
import { visibleRange } from '../calendar/calendar';
import { MonthCalendar } from '../calendar/MonthCalendar';
import { formatDate, toDateString } from '../dates';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { useNow } from '../useNow';
import { useStoredData } from '../useStoredData';
import { formatPeriod, includesDate, newPeriod, type Period } from './period';
import {
  addSchedule,
  listSchedules,
  removeSchedule,
  updateSchedule,
  type Schedule,
} from './schedules';
import { ScheduleSheet } from './ScheduleSheet';

export function ScheduleScreen() {
  const styles = useStyles();
  const large = useLargeText();
  const db = useSQLiteContext();
  const [now] = useNow();
  const today = toDateString(now);
  const [selected, setSelected] = useState(today);
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null);

  const saving = useRef(false);

  // 옆으로 넘길 때 바로 보이도록 앞뒤 달의 일정까지 한 번에 읽는다.
  const { from, to } = visibleRange(selected);
  const read = useCallback((db: SQLiteDatabase) => listSchedules(db, from, to), [from, to]);
  const schedules = useStoredData('schedules', read, '일정을 불러오지 못했습니다');

  const on = (date: string) => schedules?.filter(({ period }) => includesDate(period, date)) ?? [];

  async function save(change: () => Promise<void>) {
    try {
      await change();
      return true;
    } catch {
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.');
      return false;
    }
  }

  async function handleDone(title: string, period: Period) {
    // 완료를 빠르게 두 번 눌러도 한 번만 저장한다.
    if (editing === null || saving.current) return;
    saving.current = true;
    const saved = await save(() =>
      editing === 'new'
        ? addSchedule(db, title, period)
        : updateSchedule(db, editing.id, title, period)
    );
    saving.current = false;
    // 저장하지 못하면 입력한 내용을 잃지 않도록 창을 닫지 않는다.
    if (!saved) return;
    setEditing(null);
    // 다른 날로 저장했으면 그날로 옮겨 결과를 보여 준다.
    if (!includesDate(period, selected)) setSelected(period.startDate);
  }

  function confirmRemove({ id, title }: Schedule) {
    Alert.alert('이 일정을 삭제할까요?', title, [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: () => save(() => removeSchedule(db, id)) },
    ]);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.heading} accessibilityRole="header">
          일정
        </Text>
        <Button style={styles.add} onPress={() => setEditing('new')} accessibilityRole="button">
          <Text style={styles.addText} maxFontSizeMultiplier={2}>
            새 일정
          </Text>
        </Button>
      </View>

      <FlatList
        data={on(selected)}
        keyExtractor={(schedule) => String(schedule.id)}
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          <>
            <MonthCalendar
              shown={selected}
              selected={selected}
              today={today}
              now={now}
              mark="dot"
              markLabel="일정 있음"
              isMarked={(date) => on(date).length > 0}
              onMove={setSelected}
              onSelect={setSelected}
            />
            <Text style={styles.selected} accessibilityRole="header">
              {formatDate(selected, now)}
            </Text>
          </>
        }
        renderItem={({ item }) => (
          <View style={[styles.row, large && styles.rowLarge]}>
            <View style={[styles.content, large && styles.contentLarge]}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.period}>{formatPeriod(item.period, now)}</Text>
            </View>
            <View style={styles.actions}>
              <Button
                style={styles.action}
                onPress={() => setEditing(item)}
                accessibilityRole="button"
                accessibilityLabel={`${item.title} 수정`}
              >
                <Text style={styles.edit}>수정</Text>
              </Button>
              <Button
                style={styles.action}
                onPress={() => confirmRemove(item)}
                accessibilityRole="button"
                accessibilityLabel={`${item.title} 삭제`}
              >
                <Text style={styles.remove}>삭제</Text>
              </Button>
            </View>
          </View>
        )}
        ListEmptyComponent={
          schedules ? <Text style={styles.empty}>일정이 없습니다.</Text> : undefined
        }
      />

      {editing && (
        <ScheduleSheet
          initialTitle={editing === 'new' ? undefined : editing.title}
          initialPeriod={editing === 'new' ? newPeriod(selected, new Date()) : editing.period}
          onCancel={() => setEditing(null)}
          onDone={handleDone}
        />
      )}
    </SafeAreaView>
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
  selected: { marginTop: 16, marginBottom: 4, ...type.headline, color: colors.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  rowLarge: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  content: { flex: 1, gap: 4, paddingVertical: 14 },
  contentLarge: { flex: 0 },
  title: { ...type.body, color: colors.text },
  period: { ...type.subheadline, color: colors.textTertiary },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  action: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  edit: { ...type.subheadline, color: colors.textSecondary },
  remove: { ...type.subheadline, fontWeight: '600', color: colors.accent },
  empty: { marginTop: 24, textAlign: 'center', ...type.callout, color: colors.textTertiary },
}));
