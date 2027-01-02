import { View } from 'react-native';

import { AlertCard } from '../AlertCard';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import { describeWarning, formatMoment, warningNote, type Warnings } from './warnings';

type Props = {
  data: Warnings | undefined;
  failed: boolean;
  now: Date;
  // 특보가 없을 때도 없다고 알려준다.
  showNone?: boolean;
  onPress?: () => void;
};

export function WarningList({ data, failed, now, showNone, onPress }: Props) {
  const styles = useStyles();
  const warnings = data?.warnings ?? [];
  const note = warningNote(data, failed, now);

  return (
    <View style={styles.list}>
      {warnings.map((warning) => (
        <AlertCard
          key={`${warning.kind} ${warning.level} ${warning.startsAt} ${warning.endsAt}`}
          tone={warning.startsAt ? 'upcoming' : warning.level >= 2 ? 'warning' : 'advisory'}
          title={warning.label}
          detail={describeWarning(warning, now)}
          onPress={onPress}
          hint={onPress && '자세한 날씨를 엽니다'}
        />
      ))}
      {note ? (
        <Text style={styles.note}>{note}</Text>
      ) : (
        data?.checkedAt &&
        (warnings.length > 0 || showNone) && (
          <Text style={styles.note}>
            {warnings.length === 0 && '지금은 기상특보가 없어요. '}
            {data.source} · {formatMoment(data.checkedAt, now)} 확인
          </Text>
        )
      )}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  list: { gap: 8 },
  note: { marginBottom: 12, ...type.footnote, lineHeight: 18, color: colors.textTertiary },
}));
