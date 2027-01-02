import { Picker } from '@react-native-picker/picker';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Image, View } from 'react-native';

import { Button } from '../Button';
import { formatDate } from '../dates';
import { Text } from '../Text';
import { themedStyles, useColors, useIsDark } from '../theme';
import { type } from '../typography';
import {
  formatMonth,
  goToMonth,
  monthsBetween,
  monthWeeks,
  moveMonth,
  YEARS_AROUND,
} from './calendar';
import { MonthPager } from './MonthPager';

const HAT = require('../../assets/hat.png');
const HAT_DARK = require('../../assets/hat-dark.png');
const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

type Props = {
  // 이 날짜가 들어 있는 달을 보여 준다.
  shown: string;
  // 색을 채워 표시할 날짜.
  selected?: string;
  today: string;
  now: Date;
  // 기록이 있는 날을 점으로 표시하거나, 날짜에 Henry의 모자를 씌운다.
  mark: 'dot' | 'hat';
  markLabel: string;
  isMarked: (date: string) => boolean;
  // 이날보다 뒤의 날짜는 누를 수 없고, 뒤의 달로도 넘어갈 수 없다.
  lastDate?: string;
  // 화살표나 월 고르기로 달을 옮겼을 때
  onMove: (date: string) => void;
  // 날짜를 눌렀을 때
  onSelect: (date: string) => void;
};

export function MonthCalendar({
  shown,
  selected,
  today,
  now,
  mark,
  markLabel,
  isMarked,
  lastDate,
  onMove,
  onSelect,
}: Props) {
  const styles = useStyles();
  const colors = useColors();
  // 짙은 모자는 검은 바탕에서 보이지 않아, 다크 모드에서는 크림색 모자를 쓴다.
  const hat = useIsDark() ? HAT_DARK : HAT;
  // 달력 → 월 → 연도 순서로 넓혀 고른다. null이면 달력이고, year는 보고 있는 연도다.
  const [picker, setPicker] = useState<{ view: 'months' | 'years'; year: number } | null>(null);
  const [year, shownMonth] = shown.split('-').map(Number);
  const [thisYear, thisMonth] = today.split('-').map(Number);

  const lastMonth = lastDate?.slice(0, 7);
  const firstYear = thisYear - YEARS_AROUND;
  const lastYear = lastDate ? Number(lastDate.slice(0, 4)) : thisYear + YEARS_AROUND;
  const months = useMemo(
    () => monthsBetween(firstYear, lastYear, lastDate),
    [firstYear, lastYear, lastDate]
  );
  const position = months.indexOf(`${shown.slice(0, 7)}-01`);
  // 손가락으로 넘기는 동안 절반 넘게 보이는 달. 달이 정해지면 position을 다시 따른다.
  const [passing, setPassing] = useState<number | null>(null);
  const [lastPosition, setLastPosition] = useState(position);
  if (position !== lastPosition) {
    setLastPosition(position);
    setPassing(null);
  }
  const seen = passing ?? position;
  const atStart = picker ? picker.year <= firstYear : seen <= 0;
  const atEnd = picker ? picker.year >= lastYear : seen >= months.length - 1;
  const [width, setWidth] = useState(0);

  // 점은 날짜 아래에 자리가 더 필요하다.
  const rowHeight = mark === 'dot' ? 49 : 44;

  const choosingYear = picker?.view === 'years';
  const title = picker ? `${picker.year}년` : formatMonth(months[seen] ?? shown);

  function dayColor(day: number) {
    if (day === 0) return styles.sunday;
    if (day === 6) return styles.saturday;
    return undefined;
  }

  function pressTitle() {
    setPassing(null);
    if (picker === null) setPicker({ view: 'months', year });
    else if (picker.view === 'months') setPicker({ ...picker, view: 'years' });
    else setPicker(null);
  }

  // 화살표는 달력에서는 달을, 월을 고를 때는 연도를 넘긴다.
  function move(step: number) {
    if (picker === null) swipe(seen - position + step);
    else setPicker({ ...picker, year: picker.year + step });
  }

  function swipe(step: number) {
    if (step !== 0) onMove(moveMonth(shown, step, today));
  }

  function jump(date: string) {
    setPicker(null);
    onMove(date);
  }

  function renderMonth(month: string) {
    return monthWeeks(month).map((week) => (
      <View key={week[0]} style={[styles.week, { height: rowHeight }]}>
        {week.map((date, day) => {
          const isSelected = date === selected;
          const marked = isMarked(date);
          const disabled = lastDate !== undefined && date > lastDate;
          return (
            <Button
              key={date}
              style={[styles.day, disabled && styles.disabled]}
              disabled={disabled}
              onPress={() => onSelect(date)}
              accessibilityRole="button"
              accessibilityLabel={`${formatDate(date, now)}${marked ? `, ${markLabel}` : ''}`}
              accessibilityState={{ selected: isSelected, disabled }}
            >
              <View style={[styles.circle, isSelected && styles.circleSelected]}>
                <Text
                  // 일곱 칸을 나란히 두어야 해서 칸을 넘지 않는 만큼만 키운다.
                  maxFontSizeMultiplier={1.3}
                  style={[
                    styles.number,
                    dayColor(day),
                    date.slice(0, 7) !== month.slice(0, 7) && styles.otherMonth,
                    date === today && styles.numberToday,
                    isSelected && styles.numberSelected,
                  ]}
                >
                  {Number(date.slice(8))}
                </Text>
                {mark === 'hat' && marked && <Image source={hat} style={styles.hat} />}
              </View>
              {mark === 'dot' && <View style={[styles.dot, marked && styles.dotMarked]} />}
            </Button>
          );
        })}
      </View>
    ));
  }

  return (
    <View>
      <View style={styles.header}>
        <Button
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
          <Text style={styles.month} maxFontSizeMultiplier={1.5}>
            {title}
          </Text>
          <SymbolView
            name={
              choosingYear
                ? { ios: 'chevron.up', android: 'keyboard_arrow_up' }
                : { ios: 'chevron.down', android: 'keyboard_arrow_down' }
            }
            size={14}
            weight="semibold"
            tintColor={colors.accent}
          />
        </Button>
        {(shown !== today || picker) && (
          <Button
            style={styles.button}
            onPress={() => jump(today)}
            accessibilityRole="button"
            accessibilityLabel="오늘로 이동"
          >
            <Text style={styles.today} maxFontSizeMultiplier={1.5}>
              오늘
            </Text>
          </Button>
        )}
        {choosingYear ? (
          <Button
            style={styles.button}
            onPress={() => setPicker({ ...picker, view: 'months' })}
            accessibilityRole="button"
          >
            <Text style={styles.today} maxFontSizeMultiplier={1.5}>
              완료
            </Text>
          </Button>
        ) : (
          <>
            <Button
              style={[styles.button, atStart && styles.disabled]}
              disabled={atStart}
              onPress={() => move(-1)}
              accessibilityRole="button"
              accessibilityState={{ disabled: atStart }}
              accessibilityLabel={picker ? '이전 해' : '이전 달'}
            >
              <SymbolView
                name={{ ios: 'chevron.left', android: 'chevron_left' }}
                size={20}
                weight="semibold"
                tintColor={colors.accent}
              />
            </Button>
            <Button
              style={[styles.button, atEnd && styles.disabled]}
              disabled={atEnd}
              onPress={() => move(1)}
              accessibilityRole="button"
              accessibilityState={{ disabled: atEnd }}
              accessibilityLabel={picker ? '다음 해' : '다음 달'}
            >
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right' }}
                size={20}
                weight="semibold"
                tintColor={colors.accent}
              />
            </Button>
          </>
        )}
      </View>

      {picker?.view === 'months' && (
        <View style={styles.choices}>
          {MONTHS.map((value) => {
            const isSelected = picker.year === year && value === shownMonth;
            const isThisMonth = picker.year === thisYear && value === thisMonth;
            const disabled =
              lastMonth !== undefined &&
              `${picker.year}-${String(value).padStart(2, '0')}` > lastMonth;
            return (
              <Button
                key={value}
                style={[styles.choice, disabled && styles.disabled]}
                disabled={disabled}
                onPress={() => jump(goToMonth(shown, picker.year, value, today))}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected, disabled }}
              >
                <View style={[styles.pill, isSelected && styles.circleSelected]}>
                  <Text
                    maxFontSizeMultiplier={1.5}
                    style={[
                      styles.number,
                      isThisMonth && styles.numberToday,
                      isSelected && styles.numberSelected,
                    ]}
                  >
                    {value}월
                  </Text>
                </View>
              </Button>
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
          {Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index).map(
            (value) => (
              <Picker.Item key={value} label={`${value}년`} value={value} />
            )
          )}
        </Picker>
      )}
      {picker === null && (
        <>
          <View style={styles.week}>
            {[...'일월화수목금토'].map((name, day) => (
              <Text key={name} style={[styles.weekday, dayColor(day)]} maxFontSizeMultiplier={1.5}>
                {name}
              </Text>
            ))}
          </View>
          <View
            style={{ minHeight: rowHeight * 4 }}
            onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          >
            {width > 0 && (
              <MonthPager
                key={width}
                months={months}
                position={position}
                width={width}
                rowHeight={rowHeight}
                renderMonth={renderMonth}
                onSwipe={swipe}
                onPass={setPassing}
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  month: { flexShrink: 1, ...type.title3, color: colors.text },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  today: { ...type.callout, fontWeight: '600', color: colors.accent },
  choices: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 8 },
  choice: { width: '25%', alignItems: 'center', paddingVertical: 10 },
  pill: {
    minWidth: 64,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  wheelItem: { fontSize: type.title2.fontSize, color: colors.text },
  week: { flexDirection: 'row' },
  weekday: {
    flex: 1,
    paddingVertical: 6,
    textAlign: 'center',
    ...type.footnote,
    color: colors.textSecondary,
  },
  day: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  disabled: { opacity: 0.35 },
  circle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  circleSelected: { backgroundColor: colors.accentFill },
  number: { ...type.body, color: colors.text },
  sunday: { color: colors.danger },
  saturday: { color: colors.saturday },
  otherMonth: { color: colors.textTertiary },
  numberToday: { fontWeight: '700', color: colors.accent },
  numberSelected: { fontWeight: '700', color: colors.onAccent },
  // 모자챙과 숫자 사이를 조금 띄운다.
  hat: { position: 'absolute', top: -3, width: 19, height: 11 },
  dot: { width: 5, height: 5, marginTop: 2, borderRadius: 3 },
  dotMarked: { backgroundColor: colors.accent },
}));
