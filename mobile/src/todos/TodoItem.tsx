import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Todo } from './todos';

type Props = {
  todo: Todo;
  onToggle: () => void;
  onRemove: () => void;
};

export function TodoItem({ todo, onToggle, onRemove }: Props) {
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.main}
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: todo.done }}
        accessibilityLabel={todo.title}
      >
        <View style={[styles.box, todo.done && styles.boxDone]}>
          {todo.done && <Text style={styles.check}>✓</Text>}
        </View>
        <Text style={[styles.title, todo.done && styles.titleDone]}>{todo.title}</Text>
      </Pressable>
      <Pressable
        style={styles.remove}
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={`${todo.title} 삭제`}
      >
        <Text style={styles.removeText}>삭제</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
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
  boxDone: { backgroundColor: '#1d5fd1', borderColor: '#1d5fd1' },
  check: { color: '#fff', fontSize: 14, fontWeight: '700' },
  title: { flex: 1, fontSize: 17, color: '#101828' },
  titleDone: { color: '#667085', textDecorationLine: 'line-through' },
  remove: { minHeight: 44, justifyContent: 'center', paddingLeft: 16 },
  removeText: { fontSize: 15, color: '#b42318' },
});
