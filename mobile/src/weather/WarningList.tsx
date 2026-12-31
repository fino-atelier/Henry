import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  describeWarning,
  formatMoment,
  warningNote,
  type Warning,
  type Warnings,
} from './warnings';

type Props = {
  data: Warnings | undefined;
  failed: boolean;
  now: Date;
  // 특보가 없을 때도 없다고 알려준다.
  showNone?: boolean;
  onPress?: () => void;
};

export function WarningList({ data, failed, now, showNone, onPress }: Props) {
  const warnings = data?.warnings ?? [];
  const note = warningNote(data, failed, now);

  return (
    <View style={styles.list}>
      {warnings.map((warning) => {
        const look = lookOf(warning);
        return (
          <Pressable
            key={`${warning.kind} ${warning.level} ${warning.startsAt} ${warning.endsAt}`}
            style={[styles.card, { backgroundColor: look.background, borderColor: look.color }]}
            disabled={!onPress}
            onPress={onPress}
            accessible
            accessibilityRole={onPress ? 'button' : undefined}
            accessibilityHint={onPress ? '자세한 날씨를 엽니다' : undefined}
          >
            <SymbolView
              name={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }}
              size={26}
              tintColor={look.color}
            />
            <View style={styles.content}>
              <Text style={[styles.label, { color: look.color }]}>{warning.label}</Text>
              <Text style={styles.detail}>{describeWarning(warning, now)}</Text>
            </View>
          </Pressable>
        );
      })}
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

// 관리자 지도와 같은 뜻의 색이다. 경보는 빨강, 주의보는 테라코타, 아직 발효 전이면 노랑.
function lookOf({ level, startsAt }: Warning) {
  if (startsAt) return { color: '#7a5d00', background: '#fdf6d8' };
  if (level >= 2) return { color: '#9b0821', background: '#fdecee' };
  return { color: '#a8431f', background: '#fdf0ea' };
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderRadius: 16,
  },
  content: { flex: 1, gap: 2 },
  label: { fontSize: 17, fontWeight: '700' },
  detail: { fontSize: 14, lineHeight: 20, color: '#475467' },
  note: { marginBottom: 12, fontSize: 13, lineHeight: 18, color: '#667085' },
});
