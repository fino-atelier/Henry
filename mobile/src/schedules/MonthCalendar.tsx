import { Picker } from '@react-native-picker/picker';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ACCENT } from '../colors';
import { formatDate } from '../dates';
import { formatMonth, goToMonth, monthWeeks, moveMonth, yearsAround } from './calendar';

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

type Props = {
  selected: string;
  today: string;
  now: Date;
  hasSchedule: (date: string) => boolean;
  onSelect: (date: string) => void;
};

export function MonthCalendar({ selected, today, now, hasSchedule, onSelect }: Props) {
  // 달력 → 월 → 연도 순서로 넓혀 고른다. null이면 달력이고, year는 보고 있는 연도다.
  const [picker, setPicker] = useState<{ view: 'months' | 'years'; year: number } | null>(null);
  const [year, month] = selected.split('-').map(Number);
  const [thisYear, thisMonth] = today.split('-').map(Number);

  const choosingYear = picker?.view === 'years';
  const title = picker ? `${picker.year}년` : formatMonth(selected);

  function pressTitle() {
    if (picker === null) setPicker({ view: 'months', year });
    else if (picker.view === 'months') setPicker({ ...picker, view: 'years' });
    else setPicker(null);
  }

  // 화살표는 달력에서는 달을, 월을 고를 때는 연도를 넘긴다.
  function move(step: number) {
    if (picker === null) onSelect(moveMonth(selected, step, today));
    else setPicker({ ...picker, year: picker.year + step });
  }

  function select(date: string) {
    setPicker(null);
    onSelect(date);
  }

  return (
    <View>
      <View style={styles.header}>
        <Pressable
          style={styles.title}
          onPress={pressTitle}
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={
            picker === null
              ? '다른 월을 고릅니다'
              : picker.view === 'months'
                ? '다른 연도를 고릅니다'
                : '달력으로 돌아갑니다'
          }
        >
          <Text style={styles.month}>{title}</Text>
          <Text style={styles.chevron}>{choosingYear ? '▴' : '▾'}</Text>
        </Pressable>
        {(selected !== today || picker) && (
          <Pressable
            style={styles.button}
            onPress={() => select(today)}
            accessibilityRole="button"
            accessibilityLabel="오늘로 이동"
          >
            <Text style={styles.today}>오늘</Text>
          </Pressable>
        )}
        {choosingYear ? (
          <Pressable
            style={styles.button}
            onPress={() => setPicker({ ...picker, view: 'months' })}
            accessibilityRole="button"
          >
            <Text style={styles.today}>완료</Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              style={styles.button}
              onPress={() => move(-1)}
              accessibilityRole="button"
              accessibilityLabel={picker ? '이전 해' : '이전 달'}
            >
              <Text style={styles.arrow}>‹</Text>
            </Pressable>
            <Pressable
              style={styles.button}
              onPress={() => move(1)}
              accessibilityRole="button"
              accessibilityLabel={picker ? '다음 해' : '다음 달'}
            >
              <Text style={styles.arrow}>›</Text>
            </Pressable>
          </>
        )}
      </View>

      {picker?.view === 'months' && (
        <View style={styles.choices}>
          {MONTHS.map((value) => {
            const isSelected = picker.year === year && value === month;
            const isThisMonth = picker.year === thisYear && value === thisMonth;
            return (
              <Pressable
                key={value}
                style={styles.choice}
                onPress={() => select(goToMonth(selected, picker.year, value, today))}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                <View style={[styles.pill, isSelected && styles.circleSelected]}>
                  <Text
                    style={[
                      styles.number,
                      isThisMonth && styles.numberToday,
                      isSelected && styles.numberSelected,
                    ]}
                  >
                    {value}월
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      {/* iPhone에서는 돌리는 바퀴로, Android에서는 누르면 열리는 목록으로 나온다. */}
      {choosingYear && (
        <Picker
          selectedValue={picker.year}
          onValueChange={(value) => setPicker({ view: 'years', year: value })}
          itemStyle={styles.wheelItem}
          accessibilityLabel="연도"
        >
          {yearsAround(thisYear).map((value) => (
            <Picker.Item key={value} label={`${value}년`} value={value} />
          ))}
        </Picker>
      )}
      {picker === null && (
        <>
          <View style={styles.week}>
            {[...'일월화수목금토'].map((name, day) => (
              <Text key={name} style={[styles.weekday, dayColor(day)]}>
                {name}
              </Text>
            ))}
          </View>
          {monthWeeks(selected).map((week) => (
            <View key={week[0]} style={styles.week}>
              {week.map((date, day) => {
                const isSelected = date === selected;
                const marked = hasSchedule(date);
                return (
                  <Pressable
                    key={date}
                    style={styles.day}
                    onPress={() => onSelect(date)}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatDate(date, now)}${marked ? ', 일정 있음' : ''}`}
                    accessibilityState={{ selected: isSelected }}
                  >
                    <View style={[styles.circle, isSelected && styles.circleSelected]}>
                      <Text
                        style={[
                          styles.number,
                          dayColor(day),
                          date.slice(0, 7) !== selected.slice(0, 7) && styles.otherMonth,
                          date === today && styles.numberToday,
                          isSelected && styles.numberSelected,
                        ]}
                      >
                        {Number(date.slice(8))}
                      </Text>
                    </View>
                    <View style={[styles.dot, marked && styles.dotMarked]} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function dayColor(day: number) {
  if (day === 0) return styles.sunday;
  if (day === 6) return styles.saturday;
  return undefined;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  month: { fontSize: 20, fontWeight: '600', color: '#101828' },
  chevron: { fontSize: 16, color: ACCENT },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  today: { fontSize: 16, fontWeight: '600', color: ACCENT },
  arrow: { fontSize: 30, lineHeight: 34, color: ACCENT },
  choices: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 8 },
  choice: { width: '25%', alignItems: 'center', paddingVertical: 10 },
  pill: {
    minWidth: 64,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  wheelItem: { fontSize: 22, color: '#101828' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, paddingVertical: 6, textAlign: 'center', fontSize: 13, color: '#475467' },
  day: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  circle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  circleSelected: { backgroundColor: ACCENT },
  number: { fontSize: 17, color: '#101828' },
  sunday: { color: '#b42318' },
  saturday: { color: '#175cd3' },
  otherMonth: { opacity: 0.4 },
  numberToday: { fontWeight: '700', color: ACCENT },
  numberSelected: { fontWeight: '700', color: '#fff' },
  dot: { width: 5, height: 5, marginTop: 2, borderRadius: 3 },
  dotMarked: { backgroundColor: ACCENT },
});
