import {
  StyleSheet,
  useColorScheme,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { dark, light, type Colors } from './colors';

export const useIsDark = () => useColorScheme() === 'dark';

// 휴대폰의 밝은 모드와 다크 모드에 맞는 색. 설정을 바꾸면 화면도 바로 바뀐다.
export const useColors = () => (useIsDark() ? dark : light);

// 색을 쓰는 스타일을 두 벌 만들어 두고, 지금 모드에 맞는 것을 돌려주는 훅을 만든다.
export function themedStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(
  create: (colors: Colors) => T
) {
  const styles = {
    light: StyleSheet.create(create(light)),
    dark: StyleSheet.create(create(dark)),
  };
  return () => (useIsDark() ? styles.dark : styles.light);
}
