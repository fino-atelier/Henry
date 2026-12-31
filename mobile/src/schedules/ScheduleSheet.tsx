import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '../Button';
import { ACCENT } from '../colors';
import { formatDate, formatTime, toDate } from '../dates';
import { Picker, ToggleRow } from '../DateTimeFields';
import { Sheet, SheetInput } from '../Sheet';
import { isValid, moveEnd, moveStart, setAllDay, type Period } from './period';

type Props = {
  // 새 일정이면 undefined다.
  initialTitle?: string;
  initialPeriod: Period;
  onCancel: () => void;
  onDone: (title: string, period: Period) => void;
};

export function ScheduleSheet({ initialTitle, initialPeriod, onCancel, onDone }: Props) {
  const [title, setTitle] = useState(initialTitle ?? '');
  const [period, setPeriod] = useState(initialPeriod);
  const [open, setOpen] = useState<string | null>(null);
  const valid = isValid(period);

  return (
    <Sheet
      title={initialTitle === undefined ? '새 일정' : '일정 수정'}
      canFinish={title.trim() !== '' && valid}
      onCancel={onCancel}
      onDone={() => onDone(title, period)}
    >
      <SheetInput
        value={title}
        onChangeText={setTitle}
        autoFocus={initialTitle === undefined}
        placeholder="일정을 입력하세요"
        accessibilityLabel="일정 제목"
      />
      <ToggleRow
        label="하루 종일"
        on={period.startTime === null}
        onToggle={(on) => {
          Keyboard.dismiss();
          setOpen(null);
          setPeriod(setAllDay(period, on, new Date()));
        }}
      />
      <DateTimeRow
        label="시작"
        date={period.startDate}
        time={period.startTime}
        open={open}
        onOpen={setOpen}
        onPick={(picked) => setPeriod(moveStart(period, picked))}
      />
      <DateTimeRow
        label="종료"
        date={period.endDate}
        time={period.endTime}
        open={open}
        onOpen={setOpen}
        onPick={(picked) => setPeriod(moveEnd(period, picked))}
      />
      {!valid && (
        <Text style={styles.error} accessibilityRole="alert">
          종료가 시작보다 빠릅니다.
        </Text>
      )}
    </Sheet>
  );
}

type RowProps = {
  label: string;
  date: string;
  time: string | null;
  // 펼쳐진 선택기의 이름. 한 번에 하나만 펼친다.
  open: string | null;
  onOpen: (name: string | null) => void;
  onPick: (picked: Date) => void;
};

function DateTimeRow({ label, date, time, open, onOpen, onPick }: RowProps) {
  const value = toDate(date, time);
  const fields = [
    { mode: 'date' as const, text: formatDate(date, new Date()) },
    ...(time === null ? [] : [{ mode: 'time' as const, text: formatTime(time) }]),
  ];
  const opened = fields.find(({ mode }) => open === label + mode);

  function press(mode: 'date' | 'time') {
    Keyboard.dismiss();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ mode, value, onValueChange: (_, picked) => onPick(picked) });
    } else {
      onOpen(open === label + mode ? null : label + mode);
    }
  }

  return (
    <>
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        {fields.map(({ mode, text }) => (
          <Button
            key={mode}
            style={styles.field}
            onPress={() => press(mode)}
            accessibilityRole="button"
            accessibilityLabel={`${label} ${mode === 'date' ? '날짜' : '시간'} ${text}`}
            accessibilityState={{ expanded: opened?.mode === mode }}
          >
            <Text style={[styles.fieldText, opened?.mode === mode && styles.fieldOpen]}>{text}</Text>
          </Button>
        ))}
      </View>
      {opened && <Picker key={opened.mode} mode={opened.mode} value={value} onPick={onPick} />}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#d0d5dd',
  },
  label: { flex: 1, fontSize: 17, color: '#101828' },
  field: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f2f4f7',
  },
  fieldText: { fontSize: 16, color: '#101828' },
  fieldOpen: { fontWeight: '600', color: ACCENT },
  error: { paddingBottom: 12, textAlign: 'right', fontSize: 15, color: '#b42318' },
});
