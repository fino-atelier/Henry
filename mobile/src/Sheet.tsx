import type { ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Button } from './Button';
import { PrivacyCover } from './PrivacyCover';
import { Text } from './Text';
import { themedStyles, useColors } from './theme';
import { type } from './typography';

type Props = {
  title: string;
  canFinish: boolean;
  // 연 뒤로 내용을 바꿨는지. 바꿨으면 닫기 전에 확인한다.
  changed: boolean;
  onCancel: () => void;
  onDone: () => void;
  children: ReactNode;
};

// 화면 아래에서 올라오는 입력 창. 취소를 누르거나, iPhone에서는 쓸어내려 닫는다.
export function Sheet({ title, canFinish, changed, onCancel, onDone, children }: Props) {
  const styles = useStyles();
  function close() {
    if (!changed) {
      onCancel();
      return;
    }
    Alert.alert('바꾼 내용을 버릴까요?', '아직 저장하지 않았습니다.', [
      { text: '계속 쓰기', style: 'cancel' },
      { text: '버리기', style: 'destructive', onPress: onCancel },
    ]);
  }

  return (
    <Modal
      animationType="slide"
      presentationStyle="pageSheet"
      // false여도 쓸어내리면 창은 제자리로 돌아오고 onRequestClose가 불린다.
      allowSwipeDismissal={!changed}
      onRequestClose={close}
    >
      {/* iPhone은 창 뒤가 검게 바뀌어 위쪽 시계가 밝아야 보인다. */}
      {Platform.OS === 'ios' && <StatusBar style="light" />}
      <SafeAreaProvider>
        <SafeAreaView style={styles.sheet}>
          <View style={styles.header}>
            <Button style={styles.action} onPress={close} accessibilityRole="button">
              <Text style={styles.cancel} maxFontSizeMultiplier={1.5}>
                취소
              </Text>
            </Button>
            <Text style={styles.heading} maxFontSizeMultiplier={1.5} accessibilityRole="header">
              {title}
            </Text>
            <Button
              style={[styles.action, styles.right, !canFinish && styles.disabled]}
              onPress={onDone}
              disabled={!canFinish}
              accessibilityRole="button"
            >
              <Text style={styles.done} maxFontSizeMultiplier={1.5}>
                완료
              </Text>
            </Button>
          </View>
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.content}
            alwaysBounceVertical={false}
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
      {/* Modal은 앱 화면 위에 따로 뜨므로 이 안에서도 가려야 한다. */}
      <PrivacyCover overSheet />
    </Modal>
  );
}

export function SheetInput(props: TextInputProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <TextInput
      style={styles.input}
      returnKeyType="done"
      placeholderTextColor={colors.textTertiary}
      {...props}
    />
  );
}

const useStyles = themedStyles((colors) => ({
  sheet: { flex: 1, backgroundColor: colors.sheet },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 20,
  },
  body: { flex: 1 },
  content: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 20 },
  heading: { ...type.headline, color: colors.text },
  action: { minWidth: 44, minHeight: 52, justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  cancel: { ...type.body, color: colors.textSecondary },
  done: { ...type.headline, color: colors.accent },
  disabled: { opacity: 0.4 },
  input: {
    minHeight: 48,
    marginBottom: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    ...type.body,
    color: colors.text,
  },
}));
