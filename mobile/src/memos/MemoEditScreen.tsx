import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
} from 'react-native';

import { ACCENT } from '../colors';
import { createMemoDraft } from './memoDraft';
import { getMemo, joinBody, splitBody, type Memo } from './memos';

// 주소가 /memo/new이면 새 메모, /memo/3이면 3번 메모를 연다.
export function MemoEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const [memo, setMemo] = useState<Memo | null | undefined>(id === 'new' ? null : undefined);

  useEffect(() => {
    if (id === 'new') return;
    getMemo(db, Number(id))
      .then((found) => {
        if (!found) throw new Error('메모 없음');
        setMemo(found);
      })
      .catch(() => {
        Alert.alert('메모를 열지 못했습니다', '목록에서 다시 선택해 주세요.');
        router.back();
      });
  }, [db, id, router]);

  return memo === undefined ? null : <MemoEditor memo={memo} />;
}

function MemoEditor({ memo }: { memo: Memo | null }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const contentInput = useRef<TextInputInstance>(null);
  const titleInput = useRef<TextInputInstance>(null);
  // 글자마다 화면을 다시 그리지 않도록 입력한 글은 state가 아닌 ref에 둔다.
  const text = useRef(splitBody(memo?.body ?? ''));
  const [initial] = useState(() => splitBody(memo?.body ?? ''));
  const [focused, setFocused] = useState<'title' | 'content' | null>(null);
  const typing = focused !== null;
  const [draft] = useState(() =>
    createMemoDraft(db, memo, () =>
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.')
    )
  );

  // 화면을 나가거나 다른 앱으로 넘어갈 때는 기다리지 않고 바로 저장한다.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') draft.flush();
    });
    return () => {
      subscription.remove();
      draft.flush();
    };
  }, [draft]);

  function change(part: Partial<typeof initial>) {
    text.current = { ...text.current, ...part };
    draft.change(joinBody(text.current.title, text.current.content));
  }

  // 다른 칸으로 옮겨 간 경우에는 새로 선택된 칸을 지우지 않는다.
  function blur(input: 'title' | 'content') {
    setFocused((current) => (current === input ? null : current));
  }

  function confirmRemove() {
    Alert.alert('이 메모를 삭제할까요?', '삭제한 메모는 되돌릴 수 없습니다.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          if (await draft.remove()) router.back();
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={styles.screen}
    >
      <Stack.Screen
        options={{
          // iOS 26의 상단 바는 기본이 투명해서 글이 그 아래로 들어가 가려진다.
          headerTransparent: false,
          headerStyle: { backgroundColor: '#fff' },
          headerShadowVisible: false,
          scrollEdgeEffects: { top: 'hidden' },
          // 입력 중에는 키보드를 닫는 완료 버튼을, 읽는 중에는 삭제 버튼을 보여 준다.
          headerRight: () => (
            <Pressable
              style={styles.action}
              onPress={typing ? Keyboard.dismiss : confirmRemove}
              accessibilityRole="button"
            >
              <Text style={styles.actionText}>{typing ? '완료' : '삭제'}</Text>
            </Pressable>
          ),
        }}
      />
      <TextInput
        ref={titleInput}
        style={styles.title}
        defaultValue={initial.title}
        onChangeText={(title) => change({ title })}
        onFocus={() => setFocused('title')}
        onBlur={() => blur('title')}
        autoFocus={memo === null}
        // 긴 제목은 줄을 바꿔 보여 주고, 줄바꿈 키를 누르면 내용으로 넘어간다.
        multiline
        submitBehavior="submit"
        onSubmitEditing={() => contentInput.current?.focus()}
        returnKeyType="next"
        placeholder="제목"
        placeholderTextColor="#667085"
        accessibilityLabel="메모 제목"
      />
      <TextInput
        ref={contentInput}
        style={styles.content}
        defaultValue={initial.content}
        onChangeText={(content) => change({ content })}
        onFocus={() => setFocused('content')}
        onBlur={() => blur('content')}
        // 내용이 비었을 때 지우기를 누르면 제목으로 돌아간다.
        onKeyPress={({ nativeEvent }) => {
          if (nativeEvent.key === 'Backspace' && text.current.content === '') {
            titleInput.current?.focus();
          }
        }}
        multiline
        textAlignVertical="top"
        placeholder="내용"
        placeholderTextColor="#667085"
        accessibilityLabel="메모 내용"
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  title: {
    // 제목이 아주 길어도 내용을 쓸 자리를 남긴다.
    maxHeight: 140,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '700',
    color: '#101828',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 32,
    fontSize: 17,
    lineHeight: 26,
    color: '#101828',
  },
  action: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 17, fontWeight: '600', color: ACCENT },
});
