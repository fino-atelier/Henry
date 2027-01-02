import { useEffect, useState } from 'react';
import { AppState, Image, Keyboard, Platform, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { themedStyles } from './theme';

// 앱을 전환하는 동안 할 일이나 일기가 미리보기에 보이지 않도록 화면을 덮는다.
// iPhone은 전환을 시작하는 순간 'inactive'가 된다.
// 입력 창 안에서는 overSheet를 켠다. 창 위쪽 틈으로 보이는 뒤 화면까지 덮는다.
export function PrivacyCover({ overSheet = false }: { overSheet?: boolean }) {
  const styles = useStyles();
  const [covered, setCovered] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const leaving = state === 'inactive' || state === 'background';
      setCovered(leaving);
      // 키보드는 앱 화면보다 위에 따로 떠서 덮이지 않으므로 직접 닫는다.
      if (leaving) Keyboard.dismiss();
    });
    return () => subscription.remove();
  }, []);

  // 전환 순간에 바로 보이도록 이미지는 미리 올려 두고 투명도만 바꾼다.
  const cover = (
    <View
      style={[styles.cover, { opacity: covered ? 1 : 0 }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={require('../assets/splash-icon.png')} style={styles.image} fadeDuration={0} />
    </View>
  );

  if (!overSheet || Platform.OS !== 'ios') return cover;
  // 덮는 층은 붙는 순간 맨 위에 놓인다. 미리 붙이면 나중에 올라온 창 밑에 깔린다.
  return covered && <FullWindowOverlay>{cover}</FullWindowOverlay>;
}

const useStyles = themedStyles((colors) => ({
  cover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cover,
  },
  image: { width: 190, height: 190 },
}));
