import { useWindowDimensions } from 'react-native';

// iPhone의 '손쉬운 사용'에서 켜는 아주 큰 글씨인지. 나란히 두면 넘치는 것을 위아래로 쌓을 때 쓴다.
// 보통 설정에서 가장 큰 글씨는 1.35배이고, 아주 큰 글씨는 그보다 훨씬 크다.
export const useLargeText = () => useWindowDimensions().fontScale > 1.4;
