import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { Button } from '../Button';
import { hapticSuccess } from '../haptics';
import { Text } from '../Text';
import { themedStyles, useColors } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { formatDue, isOverdue } from './due';
import type { Todo } from './todos';

type Props = {
  todo: Todo;
  now: Date;
  onToggle: () => void;
  // 오늘 화면처럼 완료만 할 수 있는 곳에서는 넘기지 않는다.
  onEdit?: () => void;
  onRemove?: () => void;
};

export function TodoItem({ todo, now, onToggle, onEdit, onRemove }: Props) {
  const styles = useStyles();
  const large = useLargeText();
  const colors = useColors();
  const overdue = todo.due !== null && !todo.done && isOverdue(todo.due, now);
  const dueText = todo.due && `${formatDue(todo.due, now)}${overdue ? ' · 지남' : ''}`;

  return (
    <Animated.View
      style={[styles.row, large && styles.rowLarge]}
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(150)}
    >
      <Button
        style={[styles.main, large && styles.mainLarge]}
        onPress={() => {
          // 끝낸 것을 되돌릴 때는 진동하지 않는다.
          if (!todo.done) hapticSuccess();
          onToggle();
        }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: todo.done }}
        accessibilityLabel={dueText ? `${todo.title}, 마감일 ${dueText}` : todo.title}
      >
        <View style={[styles.box, todo.done && styles.boxDone]}>
          {todo.done && (
            <Animated.View entering={ZoomIn.duration(150)}>
              <SymbolView
                name={{ ios: 'checkmark', android: 'check' }}
                size={14}
                weight="bold"
                tintColor={colors.onAccent}
              />
            </Animated.View>
          )}
        </View>
        <View style={styles.content}>
          <Text style={[styles.title, todo.done && styles.titleDone]}>{todo.title}</Text>
          {dueText && <Text style={[styles.due, overdue && styles.overdue]}>{dueText}</Text>}
        </View>
      </Button>
      {(onEdit || onRemove) && (
        <View style={styles.actions}>
          {onEdit && (
            <Button
              style={styles.action}
              onPress={onEdit}
              accessibilityRole="button"
              accessibilityLabel={`${todo.title} 수정`}
            >
              <Text style={styles.edit}>수정</Text>
            </Button>
          )}
          {onRemove && (
            <Button
              style={styles.action}
              onPress={onRemove}
              accessibilityRole="button"
              accessibilityLabel={`${todo.title} 삭제`}
            >
              <Text style={styles.remove}>삭제</Text>
            </Button>
          )}
        </View>
      )}
    </Animated.View>
  );
}

const useStyles = themedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  rowLarge: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  mainLarge: { flex: 0 },
  box: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: colors.textTertiary,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxDone: { backgroundColor: colors.accentFill, borderColor: colors.accentFill },
  content: { flex: 1, gap: 4 },
  title: { ...type.body, color: colors.text },
  titleDone: { color: colors.textTertiary, textDecorationLine: 'line-through' },
  due: { ...type.subheadline, color: colors.textTertiary },
  overdue: { fontWeight: '600', color: colors.danger },
  // 수정하려다 삭제를 누르지 않게 버튼 사이를 띄운다.
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  action: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  edit: { ...type.subheadline, color: colors.textSecondary },
  remove: { ...type.subheadline, fontWeight: '600', color: colors.accent },
}));
