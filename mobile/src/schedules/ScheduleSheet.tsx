import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';

import { Button } from '../Button';
import { formatDate, formatTime, toDate } from '../dates';
import { Picker, ToggleRow } from '../DateTimeFields';
import { Sheet, SheetInput } from '../Sheet';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { isValid, moveEnd, moveStart, setAllDay, type Period } from './period';

type Props = {
  // 새 일정이면 undefined다.
  initialTitle?: string;
  initialPeriod: Period;
  onCancel: () => void;
  onDone: (title: string, period: Period) => void;
};

export function ScheduleSheet({ initialTitle, initialPeriod, onCancel, onDone }: Props) {
  const styles = useStyles();
  const [start] = useState({ title: initialTitle ?? '', period: initialPeriod });
  const [title, setTitle] = useState(start.title);
  const [period, setPeriod] = useState(start.period);
  const [open, setOpen] = useState<string | null>(null);
  const valid = isValid(period);
  const changed =
    title !== start.title ||
    period.startDate !== start.period.startDate ||
    period.startTime !== start.period.startTime ||
    period.endDate !== start.period.endDate ||
    period.endTime !== start.period.endTime;

  return (
    <Sheet
      title={initialTitle === undefined ? '새 일정' : '일정 수정'}
      canFinish={title.trim() !== '' && valid}
      changed={changed}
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
  const styles = useStyles();
  const large = useLargeText();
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
      <View style={[styles.row, large && styles.rowLarge]}>
        <Text style={[styles.label, large && styles.labelLarge]}>{label}</Text>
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

const useStyles = themedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  rowLarge: { flexWrap: 'wrap', paddingVertical: 8 },
  label: { flex: 1, ...type.body, color: colors.text },
  labelLarge: { flex: 0, width: '100%' },
  field: {
    minHeight: 44,
    maxWidth: '100%',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.field,
  },
  fieldText: { ...type.callout, color: colors.text },
  fieldOpen: { fontWeight: '600', color: colors.accent },
  error: { paddingBottom: 12, textAlign: 'right', ...type.subheadline, color: colors.danger },
}));
