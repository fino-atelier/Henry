import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// 진동은 화면 반응을 거들 뿐이라, 지원하지 않는 기기에서 실패해도 그냥 넘어간다.
const ignore = () => {};

// 할 일을 끝냈을 때처럼 무언가를 해냈다는 느낌
export function hapticSuccess() {
  const played =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
      : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  played.catch(ignore);
}

// 여러 개 중에서 하나를 고를 때의 가벼운 느낌
export function hapticSelection() {
  const played =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick)
      : Haptics.selectionAsync();
  played.catch(ignore);
}
