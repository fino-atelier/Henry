import { type PressableProps } from 'react-native';
import { KeyboardToolbar } from 'react-native-keyboard-controller';

import { Button } from './Button';
import { Text } from './Text';
import { themedStyles } from './theme';
import { type } from './typography';

// 키보드 바로 위에 붙는 막대. '완료'를 누르면 키보드만 닫고, 입력하던 글은 그대로 둔다.
export function KeyboardDoneBar({ enabled }: { enabled: boolean }) {
  return (
    <KeyboardToolbar enabled={enabled}>
      <KeyboardToolbar.Done button={DoneButton} />
    </KeyboardToolbar>
  );
}

// 라이브러리의 버튼은 화면 읽기 기능이 영어로 읽어서 직접 만든다.
function DoneButton({ onPress }: { onPress: PressableProps['onPress'] }) {
  const styles = useStyles();
  return (
    <Button
      style={styles.button}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint="키보드를 닫습니다"
    >
      <Text style={styles.text} maxFontSizeMultiplier={1.3}>
        완료
      </Text>
    </Button>
  );
}

const useStyles = themedStyles((colors) => ({
  button: { height: '100%', justifyContent: 'center', paddingHorizontal: 20 },
  text: { ...type.headline, color: colors.accent },
}));
