import { Text as NativeText, StyleSheet, type TextProps } from 'react-native';

import { type } from './typography';

const RAMPS: Record<number, TextProps['dynamicTypeRamp']> = {
  [type.display.fontSize]: 'largeTitle',
  [type.largeTitle.fontSize]: 'largeTitle',
  [type.title2.fontSize]: 'title2',
  [type.title3.fontSize]: 'title3',
  [type.body.fontSize]: 'body',
  [type.callout.fontSize]: 'callout',
  [type.subheadline.fontSize]: 'subheadline',
  [type.footnote.fontSize]: 'footnote',
};

// iPhone의 글자 크기 설정을 키우면 작은 글자는 많이, 이미 큰 제목은 조금만 커지게 한다.
export function Text(props: TextProps) {
  const size = StyleSheet.flatten(props.style)?.fontSize;
  return <NativeText dynamicTypeRamp={size ? RAMPS[size] : undefined} {...props} />;
}
