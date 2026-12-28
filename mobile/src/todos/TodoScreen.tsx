import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TodoItem } from './TodoItem';
import { addTodo, listTodos, removeTodo, setTodoDone, type Todo } from './todos';

export function TodoScreen() {
  const db = useSQLiteContext();
  // undefined는 아직 불러오는 중이라는 뜻이다. 빈 목록([])과 구분한다.
  const [todos, setTodos] = useState<Todo[]>();
  const [draft, setDraft] = useState('');

  const canAdd = draft.trim() !== '';
  const remaining = todos?.filter((todo) => !todo.done).length ?? 0;

  useEffect(() => {
    listTodos(db)
      .then(setTodos)
      .catch(() => Alert.alert('할 일을 불러오지 못했습니다', '앱을 다시 열어 주세요.'));
  }, [db]);

  // 데이터베이스를 먼저 바꾸고, 바뀐 목록을 다시 읽어 화면에 반영한다.
  async function save(change: () => Promise<void>) {
    try {
      await change();
      setTodos(await listTodos(db));
      return true;
    } catch {
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.');
      return false;
    }
  }

  async function handleAdd() {
    if (!canAdd) return;
    const title = draft;
    setDraft('');
    const saved = await save(() => addTodo(db, title));
    // 실패하면 입력한 내용을 돌려준다. 그 사이 새로 쓴 글이 있으면 그대로 둔다.
    if (!saved) setDraft((current) => current || title);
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
        keyExtractor={(todo) => String(todo.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <TodoItem
            todo={item}
            onToggle={() => save(() => setTodoDone(db, item.id, !item.done))}
            onRemove={() => save(() => removeTodo(db, item.id))}
          />
        )}
        ListEmptyComponent={
          todos ? <Text style={styles.empty}>아직 할 일이 없습니다.</Text> : undefined
        }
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
