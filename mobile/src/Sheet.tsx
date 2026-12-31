import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Button } from './Button';
import { ACCENT } from './colors';
import { PrivacyCover } from './PrivacyCover';

type Props = {
  title: string;
  canFinish: boolean;
  onCancel: () => void;
  onDone: () => void;
  children: ReactNode;
};

// 화면 아래에서 올라오는 입력 창. 취소와 완료 버튼이 위에 있다.
export function Sheet({ title, canFinish, onCancel, onDone, children }: Props) {
  return (
    <Modal transparent animationType="slide" onRequestClose={onCancel}>
      <SafeAreaProvider>
        <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
          <Pressable
            style={styles.outside}
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="닫기"
          />
          <SafeAreaView edges={['bottom']} style={styles.sheet}>
            <View style={styles.header}>
              <Button style={styles.action} onPress={onCancel} accessibilityRole="button">
                <Text style={styles.cancel}>취소</Text>
              </Button>
              <Text style={styles.heading} accessibilityRole="header">
                {title}
              </Text>
              <Button
                style={[styles.action, !canFinish && styles.disabled]}
                onPress={onDone}
                disabled={!canFinish}
                accessibilityRole="button"
              >
                <Text style={styles.done}>완료</Text>
              </Button>
            </View>
            <ScrollView alwaysBounceVertical={false} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaProvider>
      {/* Modal은 앱 화면 위에 따로 뜨므로 이 안에서도 가려야 한다. */}
      <PrivacyCover />
    </Modal>
  );
}

export function SheetInput(props: TextInputProps) {
  return (
    <TextInput
      style={styles.input}
      returnKeyType="done"
      placeholderTextColor="#667085"
      {...props}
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
});
