import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TodoItem } from './TodoItem';
import { addTodo, removeTodo, toggleTodo, type Todo } from './todos';

export function TodoScreen() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [draft, setDraft] = useState('');
  const nextId = useRef(1);

  const canAdd = draft.trim() !== '';
  const remaining = todos.filter((todo) => !todo.done).length;

  function handleAdd() {
    if (!canAdd) return;
    const id = String(nextId.current++);
    setTodos((current) => addTodo(current, id, draft));
    setDraft('');
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.heading} accessibilityRole="header">
        할 일
      </Text>
      <Text style={styles.summary}>{remaining}개 남음</Text>

      <View style={styles.form}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={handleAdd}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder="할 일을 입력하세요"
          placeholderTextColor="#667085"
          accessibilityLabel="새 할 일"
        />
        <Pressable
          style={[styles.add, !canAdd && styles.addDisabled]}
          onPress={handleAdd}
          disabled={!canAdd}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>추가</Text>
        </Pressable>
      </View>

      <FlatList
        data={todos}
        keyExtractor={(todo) => todo.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <TodoItem
            todo={item}
            onToggle={() => setTodos((current) => toggleTodo(current, item.id))}
            onRemove={() => setTodos((current) => removeTodo(current, item.id))}
          />
        )}
        ListEmptyComponent={<Text style={styles.empty}>아직 할 일이 없습니다.</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 20 },
  heading: { marginTop: 16, fontSize: 30, fontWeight: '700', color: '#101828' },
  summary: { marginTop: 4, fontSize: 15, color: '#667085' },
  form: { flexDirection: 'row', gap: 8, marginVertical: 20 },
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#98a2b3',
    borderRadius: 10,
    fontSize: 17,
    color: '#101828',
  },
  add: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: '#1d5fd1',
  },
  addDisabled: { opacity: 0.4 },
  addText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  empty: { marginTop: 32, textAlign: 'center', fontSize: 16, color: '#667085' },
});
