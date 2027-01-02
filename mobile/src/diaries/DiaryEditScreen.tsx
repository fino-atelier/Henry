import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  TextInput,
  type TextInputInstance,
} from 'react-native';

import { Button } from '../Button';
import { formatDate, toDate, toDateString } from '../dates';
import { Text } from '../Text';
import { themedStyles, useColors } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { getDiary, type Diary } from './diaries';
import { createDiaryDraft } from './diaryDraft';
import { MoodPicker } from './MoodPicker';
import { formatMoods, MAX_MOODS, type MoodId } from './moods';

// 달력에 있는 날짜이고 오늘까지인지 확인한다. 주소는 앱 밖에서도 열 수 있기 때문이다.
function canWrite(date: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    toDateString(toDate(date, null)) === date &&
    date <= toDateString(new Date())
  );
}

// 주소가 /diary/2026-12-30이면 그날의 일기를 연다. 아직 없으면 빈 일기로 시작한다.
export function DiaryEditScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const [diary, setDiary] = useState<Diary | null>();

  useEffect(() => {
    async function load() {
      if (!canWrite(date)) throw new Error('쓸 수 없는 날짜');
      setDiary(await getDiary(db, date));
    }
    load().catch(() => {
      Alert.alert('일기를 열지 못했습니다', '달력에서 다시 선택해 주세요.');
      router.back();
    });
  }, [db, date, router]);

  return diary === undefined ? null : <DiaryEditor date={date} diary={diary} />;
}

function DiaryEditor({ date, diary }: { date: string; diary: Diary | null }) {
  const styles = useStyles();
  const colors = useColors();
  const db = useSQLiteContext();
  const router = useRouter();
  const large = useLargeText();
  const headerHeight = useHeaderHeight();
  const contentInput = useRef<TextInputInstance>(null);
  const [now] = useState(() => new Date());
  const [moods, setMoods] = useState<MoodId[]>(diary?.moods ?? []);
  const [written, setWritten] = useState(diary !== null);
  const [focused, setFocused] = useState<'title' | 'content' | null>(null);
  const typing = focused !== null;
  const [draft] = useState(() =>
    createDiaryDraft(db, diary ?? { date, title: '', content: '', moods: [] }, () =>
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.')
    )
  );
  // 지난 날짜의 일기를 쓸 때는 '오늘' 대신 '이날'이라고 묻는다.
  const day = date === toDateString(now) ? '오늘' : '이날';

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

  function change(part: Partial<Omit<Diary, 'date'>>) {
    setWritten(true);
    draft.change(part);
  }

  // 다른 칸으로 옮겨 간 경우에는 새로 선택된 칸을 지우지 않는다.
  function blur(input: 'title' | 'content') {
    setFocused((current) => (current === input ? null : current));
  }

  function confirmRemove() {
    Alert.alert('이 일기를 삭제할까요?', '삭제한 일기는 되돌릴 수 없습니다.', [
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
          title: formatDate(date, now),
          // 입력 중에는 키보드를 닫는 완료 버튼을, 읽는 중에는 삭제 버튼을 보여 준다.
          headerRight:
            typing || written
              ? () => (
                  <Button
                    style={styles.action}
                    onPress={typing ? Keyboard.dismiss : confirmRemove}
                    accessibilityRole="button"
                  >
                    <Text style={styles.actionText} maxFontSizeMultiplier={1.3}>
                      {typing ? '완료' : '삭제'}
                    </Text>
                  </Button>
                )
              : undefined,
        }}
      />
      {/* 글을 쓰는 동안에는 자리를 넓히려고 고른 감정만 한 줄로 보여 준다. */}
      {typing ? (
        moods.length > 0 && <Text style={styles.moodSummary}>{formatMoods(moods)}</Text>
      ) : (
        // 아주 큰 글씨에서는 감정을 반만 보여 주고 스크롤하게 해서 일기를 쓸 자리를 남긴다.
        <ScrollView
          style={[styles.moods, large && styles.moodsLarge]}
          contentContainerStyle={styles.moodsContent}
          alwaysBounceVertical={false}
        >
          <Text style={styles.question} maxFontSizeMultiplier={1.8}>
            {day} 기분은 어떠셨나요?
            <Text style={styles.hint} maxFontSizeMultiplier={1.8}>
              {' '}
              {MAX_MOODS}개까지 골라 보세요.
            </Text>
          </Text>
          <MoodPicker
            moods={moods}
            onChange={(next) => {
              setMoods(next);
              change({ moods: next });
            }}
          />
        </ScrollView>
      )}
      <TextInput
        style={styles.title}
        maxFontSizeMultiplier={2.5}
        defaultValue={diary?.title}
        onChangeText={(title) => change({ title })}
        onFocus={() => setFocused('title')}
        onBlur={() => blur('title')}
        // 긴 제목은 줄을 바꿔 보여 주고, 줄바꿈 키를 누르면 내용으로 넘어간다.
        multiline
        submitBehavior="submit"
        onSubmitEditing={() => contentInput.current?.focus()}
        returnKeyType="next"
        placeholder={`${day}을 한 줄로 남긴다면?`}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel="일기 제목"
      />
      <TextInput
        ref={contentInput}
        style={styles.content}
        defaultValue={diary?.content}
        onChangeText={(content) => change({ content })}
        onFocus={() => setFocused('content')}
        onBlur={() => blur('content')}
        multiline
        textAlignVertical="top"
        placeholder={`${day} 하루는 어떠셨나요?\n기억하고 싶은 순간을 편하게 적어 보세요.`}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel="일기 내용"
      />
    </KeyboardAvoidingView>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  moods: { flexGrow: 0, flexShrink: 0 },
  moodsLarge: { maxHeight: '50%' },
  moodsContent: { paddingHorizontal: 16, paddingBottom: 4 },
  question: { paddingHorizontal: 4, paddingBottom: 8, ...type.headline, color: colors.text },
  hint: { ...type.subheadline, fontWeight: '400', color: colors.textTertiary },
  moodSummary: {
    paddingHorizontal: 20,
    paddingTop: 8,
    ...type.subheadline,
    color: colors.textSecondary,
  },
  title: {
    // 제목이 아주 길어도 내용을 쓸 자리를 남긴다.
    maxHeight: 140,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    ...type.title2,
    lineHeight: 28,
    color: colors.text,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 32,
    ...type.body,
    lineHeight: 26,
    color: colors.text,
  },
  action: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  actionText: { ...type.headline, color: colors.accent },
}));
