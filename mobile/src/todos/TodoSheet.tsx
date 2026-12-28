import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { ACCENT } from '../colors';
import { PrivacyCover } from '../PrivacyCover';
import {
  formatDate,
  formatTime,
  toDate,
  toDateString,
  toggleDate,
  toggleTime,
  toTimeString,
  type Due,
} from './due';

type Props = {
  // 제목을 넘기면 할 일 전체를 고치고, 넘기지 않으면 마감일만 고른다.
  initialTitle?: string;
  initialDue: Due | null;
  onCancel: () => void;
  onDone: (due: Due | null, title: string) => void;
};

export function TodoSheet({ initialTitle, initialDue, onCancel, onDone }: Props) {
  const editsTitle = initialTitle !== undefined;
  const [title, setTitle] = useState(initialTitle ?? '');
  // 마감일만 고르러 들어왔을 때는 날짜를 켠 상태로 시작한다.
  const [due, setDue] = useState<Due | null>(() =>
    editsTitle ? initialDue : toggleDate(initialDue, true, new Date())
  );
  const now = new Date();
  const canFinish = !editsTitle || title.trim() !== '';

  // 키보드가 선택기를 가리지 않게 닫고 나서 바꾼다.
  function changeDue(next: Due | null) {
    Keyboard.dismiss();
    setDue(next);
  }

  return (
    <Modal transparent animationType="slide" onRequestClose={onCancel}>
      <SafeAreaProvider>
        <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
          <Pressable style={styles.outside} onPress={onCancel} accessibilityLabel="닫기" />
          <SafeAreaView edges={['bottom']} style={styles.sheet}>
            <View style={styles.header}>
              <Pressable style={styles.action} onPress={onCancel} accessibilityRole="button">
                <Text style={styles.cancel}>취소</Text>
              </Pressable>
              <Text style={styles.heading}>{editsTitle ? '할 일 수정' : '마감일'}</Text>
              <Pressable
                style={[styles.action, !canFinish && styles.disabled]}
                onPress={() => onDone(due, title)}
                disabled={!canFinish}
                accessibilityRole="button"
              >
                <Text style={styles.done}>완료</Text>
              </Pressable>
            </View>
            <ScrollView alwaysBounceVertical={false} keyboardShouldPersistTaps="handled">
              {editsTitle && (
                <TextInput
                  style={styles.input}
                  value={title}
                  onChangeText={setTitle}
                  returnKeyType="done"
                  placeholder="할 일을 입력하세요"
                  placeholderTextColor="#667085"
                  accessibilityLabel="할 일 제목"
                />
              )}
              <ToggleRow
                label="날짜"
                value={due && formatDate(due.date, now)}
                on={due !== null}
                onToggle={(on) => changeDue(toggleDate(due, on, new Date()))}
              />
              {due && (
                <Picker
                  mode="date"
                  value={toDate(due.date, due.time)}
                  onPick={(picked) => setDue({ ...due, date: toDateString(picked) })}
                />
              )}
              <ToggleRow
                label="시간"
                value={due?.time ? formatTime(due.time) : null}
                on={Boolean(due?.time)}
                onToggle={(on) => changeDue(toggleTime(due, on, new Date()))}
              />
              {due?.time && (
                <Picker
                  mode="time"
                  value={toDate(due.date, due.time)}
                  onPick={(picked) => setDue({ ...due, time: toTimeString(picked) })}
                />
              )}
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaProvider>
      {/* Modal은 앱 화면 위에 따로 뜨므로 이 안에서도 가려야 한다. */}
      <PrivacyCover />
    </Modal>
  );
}

type ToggleRowProps = {
  label: string;
  value: string | null;
  on: boolean;
  onToggle: (on: boolean) => void;
};

function ToggleRow({ label, value, on, onToggle }: ToggleRowProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
      <Switch
        style={styles.switch}
        value={on}
        onValueChange={onToggle}
        trackColor={{ true: ACCENT }}
        accessibilityLabel={label}
      />
    </View>
  );
}

type PickerProps = { mode: 'date' | 'time'; value: Date; onPick: (picked: Date) => void };

function Picker({ mode, value, onPick }: PickerProps) {
  // Android의 선택기는 화면에 끼워 넣을 수 없고 대화상자로만 열린다.
  if (Platform.OS === 'android') {
    return (
      <Pressable
        style={styles.change}
        onPress={() =>
          DateTimePickerAndroid.open({ mode, value, onValueChange: (_, picked) => onPick(picked) })
        }
        accessibilityRole="button"
      >
        <Text style={styles.done}>{mode === 'date' ? '날짜 바꾸기' : '시간 바꾸기'}</Text>
      </Pressable>
    );
  }
  return (
    <DateTimePicker
      mode={mode}
      display={mode === 'date' ? 'inline' : 'spinner'}
      value={value}
      onValueChange={(_, picked) => onPick(picked)}
      locale="ko-KR"
      themeVariant="light"
      accentColor={ACCENT}
      style={styles.picker}
    />
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16, 24, 40, 0.4)' },
  outside: { flex: 1, minHeight: 60 },
  sheet: {
    flexShrink: 1,
    paddingHorizontal: 20,
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 17, fontWeight: '600', color: '#101828' },
  action: { minWidth: 44, minHeight: 52, justifyContent: 'center' },
  cancel: { fontSize: 17, color: '#475467' },
  done: { fontSize: 17, fontWeight: '600', color: ACCENT },
  disabled: { opacity: 0.4 },
  input: {
    minHeight: 48,
    marginBottom: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#98a2b3',
    borderRadius: 10,
    fontSize: 17,
    color: '#101828',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#d0d5dd',
  },
  label: { fontSize: 17, color: '#101828' },
  value: { flex: 1, textAlign: 'right', fontSize: 16, color: '#475467' },
  // Switch는 기본값이 위쪽 정렬이라 글자와 가운데를 맞춰 준다.
  switch: { alignSelf: 'center' },
  change: { minHeight: 48, justifyContent: 'center' },
  picker: { alignSelf: 'center' },
});
