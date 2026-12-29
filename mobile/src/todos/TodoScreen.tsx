import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ACCENT } from '../colors';
import type { Due } from './due';
import { DueChips } from './DueChips';
import { TodoItem } from './TodoItem';
import { TodoSheet } from './TodoSheet';
import { addTodo, listTodos, removeTodo, setTodoDone, updateTodo, type Todo } from './todos';

export function TodoScreen() {
  const db = useSQLiteContext();
  // undefined는 아직 불러오는 중이라는 뜻이다. 빈 목록([])과 구분한다.
  const [todos, setTodos] = useState<Todo[]>();
  const [draft, setDraft] = useState('');
  const [draftDue, setDraftDue] = useState<Due | null>(null);
  // 창에서 고치는 대상. 'new'는 새로 입력 중인 할 일의 마감일이다.
  const [editing, setEditing] = useState<Todo | 'new' | null>(null);
  const [now, setNow] = useState(() => new Date());

  const canAdd = draft.trim() !== '';
  const remaining = todos?.filter((todo) => !todo.done).length ?? 0;

  useEffect(() => {
    listTodos(db)
      .then(setTodos)
      .catch(() => Alert.alert('할 일을 불러오지 못했습니다', '앱을 다시 열어 주세요.'));
  }, [db]);

  // 자정이 지난 뒤 앱으로 돌아오면 '오늘'과 '지남' 표시를 새로 계산한다.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => subscription.remove();
  }, []);

  // 데이터베이스를 먼저 바꾸고, 바뀐 목록을 다시 읽어 화면에 반영한다.
  async function save(change: () => Promise<void>) {
    try {
      await change();
      setTodos(await listTodos(db));
      setNow(new Date());
      return true;
    } catch {
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.');
      return false;
    }
  }

  async function handleAdd() {
    if (!canAdd) return;
    const title = draft;
    const due = draftDue;
    setDraft('');
    setDraftDue(null);
    const saved = await save(() => addTodo(db, title, due));
    // 실패하면 입력한 내용을 돌려준다. 그 사이 새로 쓴 글이 있으면 그대로 둔다.
    if (!saved) {
      setDraft((current) => current || title);
      setDraftDue((current) => current ?? due);
    }
  }

  function openSheet(target: Todo | 'new') {
    Keyboard.dismiss();
    setEditing(target);
  }

  function handleSheetDone(due: Due | null, title: string) {
    if (editing === 'new') setDraftDue(due);
    else if (editing) save(() => updateTodo(db, editing.id, title, due));
    setEditing(null);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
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

      <DueChips
        due={draftDue}
        now={now}
        onChange={setDraftDue}
        onOpenSheet={() => openSheet('new')}
      />

      <Animated.FlatList
        // 순서가 바뀌면 항목이 새 자리로 미끄러지듯 움직인다.
        itemLayoutAnimation={LinearTransition.duration(250)}
        data={todos}
        keyExtractor={(todo) => String(todo.id)}
        keyboardShouldPersistTaps="handled"
        // 마지막 항목이 아래쪽 탭에 가려지지 않게 iPhone이 여백을 넣어 준다.
        contentInsetAdjustmentBehavior="automatic"
        renderItem={({ item }) => (
          <TodoItem
            todo={item}
            now={now}
            onEdit={() => openSheet(item)}
            onToggle={() => save(() => setTodoDone(db, item.id, !item.done))}
            onRemove={() => save(() => removeTodo(db, item.id))}
          />
        )}
        ListEmptyComponent={
          todos ? <Text style={styles.empty}>아직 할 일이 없습니다.</Text> : undefined
        }
      />

      {editing && (
        <TodoSheet
          initialTitle={editing === 'new' ? undefined : editing.title}
          initialDue={editing === 'new' ? draftDue : editing.due}
          onCancel={() => setEditing(null)}
          onDone={handleSheetDone}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 20 },
  heading: { marginTop: 16, fontSize: 30, fontWeight: '700', color: '#101828' },
  summary: { marginTop: 4, fontSize: 15, color: '#667085' },
  form: { flexDirection: 'row', gap: 8, marginTop: 20 },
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
    backgroundColor: ACCENT,
  },
  addDisabled: { opacity: 0.4 },
  addText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  empty: { marginTop: 32, textAlign: 'center', fontSize: 16, color: '#667085' },
});
