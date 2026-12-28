import { useEffect, useState } from 'react';
import { AppState, Image, Keyboard, StyleSheet, View } from 'react-native';

// 앱을 전환하는 동안 할 일이나 메모가 미리보기에 보이지 않도록 화면을 덮는다.
// iPhone은 전환을 시작하는 순간 'inactive'가 된다.
export function PrivacyCover() {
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
  return (
    <View
      style={[styles.cover, { opacity: covered ? 1 : 0 }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={require('../assets/splash-icon.png')} style={styles.image} fadeDuration={0} />
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff7ec',
  },
  image: { width: 190, height: 190 },
});
