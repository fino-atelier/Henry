import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { ACCENT } from '../colors';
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
  const overdue = todo.due !== null && !todo.done && isOverdue(todo.due, now);
  const dueText = todo.due && `${formatDue(todo.due, now)}${overdue ? ' · 지남' : ''}`;

  return (
    <Animated.View
      style={styles.row}
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(150)}
    >
      <Pressable
        style={styles.main}
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: todo.done }}
        accessibilityLabel={dueText ? `${todo.title}, 마감일 ${dueText}` : todo.title}
      >
        <View style={[styles.box, todo.done && styles.boxDone]}>
          {todo.done && (
            <Animated.Text entering={ZoomIn.duration(150)} style={styles.check}>
              ✓
            </Animated.Text>
          )}
        </View>
        <View style={styles.content}>
          <Text style={[styles.title, todo.done && styles.titleDone]}>{todo.title}</Text>
          {dueText && <Text style={[styles.due, overdue && styles.overdue]}>{dueText}</Text>}
        </View>
      </Pressable>
      {onEdit && (
        <Pressable
          style={styles.action}
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel={`${todo.title} 수정`}
        >
          <Text style={styles.edit}>수정</Text>
        </Pressable>
      )}
      {onRemove && (
        <Pressable
          style={styles.action}
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`${todo.title} 삭제`}
        >
          <Text style={styles.remove}>삭제</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    // 수정하려다 삭제를 누르지 않게 버튼 사이를 띄운다.
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#d0d5dd',
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  box: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: '#667085',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxDone: { backgroundColor: ACCENT, borderColor: ACCENT },
  check: { color: '#fff', fontSize: 14, fontWeight: '700' },
  content: { flex: 1, gap: 4 },
  title: { fontSize: 17, color: '#101828' },
  titleDone: { color: '#667085', textDecorationLine: 'line-through' },
  due: { fontSize: 14, color: '#667085' },
  overdue: { fontWeight: '600', color: '#b42318' },
  action: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  edit: { fontSize: 15, color: '#475467' },
  remove: { fontSize: 15, fontWeight: '600', color: ACCENT },
});
