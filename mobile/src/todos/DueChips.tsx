import { View } from 'react-native';

import { Button } from '../Button';
import { dayFrom } from '../dates';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import { formatDue, type Due } from './due';

type Props = {
  due: Due | null;
  now: Date;
  onChange: (due: Due | null) => void;
  onOpenSheet: () => void;
};

export function DueChips({ due, now, onChange, onOpenSheet }: Props) {
  const styles = useStyles();
  const quick = [
    { label: '오늘', date: dayFrom(now, 0) },
    { label: '내일', date: dayFrom(now, 1) },
  ];
  const isQuick = due !== null && due.time === null && quick.some(({ date }) => date === due.date);
  const custom = due && !isQuick ? due : null;

  return (
    <View style={styles.chips}>
      {quick.map(({ label, date }) => {
        const selected = isQuick && due.date === date;
        return (
          <Chip
            key={label}
            label={label}
            selected={selected}
            // 고른 것을 한 번 더 누르면 마감일이 없어진다.
            onPress={() => onChange(selected ? null : { date, time: null })}
          />
        );
      })}
      <Chip
        label={custom ? formatDue(custom, now) : '기타'}
        selected={custom !== null}
        onPress={onOpenSheet}
      />
    </View>
  );
}

function Chip(props: { label: string; selected: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Button
      style={[styles.chip, props.selected && styles.chipSelected]}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`마감일 ${props.label}`}
      accessibilityState={{ selected: props.selected }}
    >
      <Text style={[styles.text, props.selected && styles.textSelected]}>{props.label}</Text>
    </Button>
  );
}

const useStyles = themedStyles((colors) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 16 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
  },
  chipSelected: { backgroundColor: colors.accentFill, borderColor: colors.accentFill },
  text: { ...type.subheadline, color: colors.chipText },
  textSelected: { fontWeight: '600', color: colors.onAccent },
}));
