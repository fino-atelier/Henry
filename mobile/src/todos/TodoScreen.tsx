import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Keyboard, TextInput, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../Button';
import { KeyboardDoneBar } from '../KeyboardDoneBar';
import { Text } from '../Text';
import { themedStyles, useColors } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { useNow } from '../useNow';
import { useStoredData } from '../useStoredData';
import type { Due } from './due';
import { DueChips } from './DueChips';
import { TodoItem } from './TodoItem';
import { TodoSheet } from './TodoSheet';
import { addTodo, listTodos, removeTodo, setTodoDone, updateTodo, type Todo } from './todos';

export function TodoScreen() {
  const styles = useStyles();
  const large = useLargeText();
  const colors = useColors();
  const db = useSQLiteContext();
  // undefined는 아직 불러오는 중이라는 뜻이다. 빈 목록([])과 구분한다.
  const todos = useStoredData('todos', listTodos, '할 일을 불러오지 못했습니다');
  const [draft, setDraft] = useState('');
  const [draftDue, setDraftDue] = useState<Due | null>(null);
  // 창에서 고치는 대상. 'new'는 새로 입력 중인 할 일의 마감일이다.
  const [editing, setEditing] = useState<Todo | 'new' | null>(null);
  const [now, refreshNow] = useNow();

  const canAdd = draft.trim() !== '';
  const remaining = todos?.filter((todo) => !todo.done).length ?? 0;

  // 데이터베이스가 바뀌면 useStoredData가 목록을 다시 읽어 화면에 반영한다.
  async function save(change: () => Promise<void>) {
    try {
      await change();
      refreshNow();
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

  function confirmRemove({ id, title }: Todo) {
    Alert.alert('이 할 일을 삭제할까요?', title, [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: () => save(() => removeTodo(db, id)) },
    ]);
  }

  const form = (
    <>
      <Text style={styles.heading} accessibilityRole="header">
        할 일
      </Text>
      <Text style={styles.summary}>{remaining}개 남음</Text>

      <View style={[styles.form, large && styles.formLarge]}>
        <TextInput
          style={[styles.input, large && styles.inputLarge]}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={handleAdd}
          // 여러 개를 이어서 추가하도록 키보드를 닫지 않는다. 키보드 위의 '완료'로 닫는다.
          submitBehavior="submit"
          returnKeyType="done"
          placeholder="할 일을 입력하세요"
          placeholderTextColor={colors.textTertiary}
          accessibilityLabel="새 할 일"
        />
        <Button
          style={[styles.add, !canAdd && styles.addDisabled]}
          onPress={handleAdd}
          disabled={!canAdd}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>추가</Text>
        </Button>
      </View>

      <DueChips
        due={draftDue}
        now={now}
        onChange={setDraftDue}
        onOpenSheet={() => openSheet('new')}
      />
    </>
  );

  return (
    <>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        {!large && form}
        <Animated.FlatList
          // 순서가 바뀌면 항목이 새 자리로 미끄러지듯 움직인다.
          itemLayoutAnimation={LinearTransition.springify()}
          data={todos}
          // 아주 큰 글씨에서는 입력 칸이 화면을 거의 다 차지해서 목록과 함께 스크롤한다.
          ListHeaderComponent={large ? form : undefined}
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
              onRemove={() => confirmRemove(item)}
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
      {/* 수정 창에는 '완료' 버튼이 따로 있다. */}
      <KeyboardDoneBar enabled={editing === null} />
    </>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20 },
  heading: { marginTop: 16, ...type.largeTitle, color: colors.text },
  summary: { marginTop: 4, ...type.subheadline, color: colors.textTertiary },
  form: { flexDirection: 'row', gap: 8, marginTop: 20 },
  formLarge: { flexDirection: 'column' },
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    ...type.body,
    color: colors.text,
  },
  inputLarge: { flex: 0 },
  add: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.accentFill,
  },
  addDisabled: { opacity: 0.4 },
  addText: { ...type.callout, fontWeight: '600', color: colors.onAccent },
  empty: { marginTop: 32, textAlign: 'center', ...type.callout, color: colors.textTertiary },
}));
