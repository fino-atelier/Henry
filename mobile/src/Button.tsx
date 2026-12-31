import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

type Props = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };

// 누르는 동안 흐려져서 눌렸다는 것을 바로 알려 주는 버튼.
export function Button({ style, ...props }: Props) {
  return <Pressable {...props} style={({ pressed }) => [style, pressed && { opacity: 0.5 }]} />;
}
