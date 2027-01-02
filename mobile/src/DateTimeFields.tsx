import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, StyleSheet, Switch, View } from 'react-native';

import { Button } from './Button';
import { Text } from './Text';
import { themedStyles, useColors, useIsDark } from './theme';
import { type } from './typography';
import { useLargeText } from './useLargeText';

type ToggleRowProps = {
  label: string;
  value?: string | null;
  on: boolean;
  onToggle: (on: boolean) => void;
};

export function ToggleRow({ label, value, on, onToggle }: ToggleRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const large = useLargeText();
  return (
    <View style={styles.row}>
      <View style={[styles.texts, large && styles.textsLarge]}>
        <Text style={styles.label}>{label}</Text>
        {value && <Text style={[styles.value, large && styles.valueLarge]}>{value}</Text>}
      </View>
      <Switch
        style={styles.switch}
        value={on}
        onValueChange={onToggle}
        trackColor={{ true: colors.accentFill }}
        accessibilityLabel={label}
      />
    </View>
  );
}

type PickerProps = { mode: 'date' | 'time'; value: Date; onPick: (picked: Date) => void };

export function Picker({ mode, value, onPick }: PickerProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useIsDark();
  // Android의 선택기는 화면에 끼워 넣을 수 없고 대화상자로만 열린다.
  if (Platform.OS === 'android') {
    return (
      <Button
        style={styles.change}
        onPress={() =>
          DateTimePickerAndroid.open({ mode, value, onValueChange: (_, picked) => onPick(picked) })
        }
        accessibilityRole="button"
      >
        <Text style={styles.changeText}>{mode === 'date' ? '날짜 바꾸기' : '시간 바꾸기'}</Text>
      </Button>
    );
  }
  return (
    <DateTimePicker
      mode={mode}
      display={mode === 'date' ? 'inline' : 'spinner'}
      value={value}
      onValueChange={(_, picked) => onPick(picked)}
      locale="ko-KR"
      themeVariant={isDark ? 'dark' : 'light'}
      accentColor={colors.accent}
      style={styles.picker}
    />
  );
}

const useStyles = themedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  texts: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  textsLarge: { flexDirection: 'column', alignItems: 'stretch', gap: 0, paddingVertical: 8 },
  label: { ...type.body, color: colors.text },
  value: { flex: 1, textAlign: 'right', ...type.callout, color: colors.textSecondary },
  valueLarge: { flex: 0, textAlign: 'left' },
  // Switch는 기본값이 위쪽 정렬이라 글자와 가운데를 맞춰 준다.
  switch: { alignSelf: 'center' },
  change: { minHeight: 48, justifyContent: 'center' },
  changeText: { ...type.headline, color: colors.accent },
  picker: { alignSelf: 'center' },
}));
