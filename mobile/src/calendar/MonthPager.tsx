import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { weekCount } from './calendar';

type Props = {
  // 넘겨 볼 수 있는 모든 달의 1일. 화면 근처의 달만 실제로 그린다.
  months: string[];
  // 보여 줄 달이 months의 몇 번째인지
  position: number;
  width: number;
  rowHeight: number;
  renderMonth: (month: string) => ReactNode;
  // 손가락으로 몇 달을 넘겼는지. 뒤로 넘기면 음수다.
  onSwipe: (step: number) => void;
  // 손가락으로 넘기는 동안 화면을 절반 넘게 차지한 달이 바뀔 때마다 그 위치를 알린다.
  onPass: (position: number) => void;
};

// 손가락을 따라 옆으로 넘어가는 달력. 넘기는 동안 높이도 다음 달의 주 수에 맞춰 바뀐다.
export function MonthPager({
  months,
  position,
  width,
  rowHeight,
  renderMonth,
  onSwipe,
  onPass,
}: Props) {
  const list = useRef<FlatList<string>>(null);
  // 목록이 멈춰 있거나 향하고 있는 달
  const target = useRef(position);
  const dragged = useRef(false);
  const reducedMotion = useReducedMotion();
  const page = useSharedValue(position);
  const heights = useMemo(
    () => months.map((month) => weekCount(month) * rowHeight),
    [months, rowHeight]
  );

  // 화살표나 '오늘'처럼 손가락이 아닌 방법으로 달이 바뀌면 목록을 그 달로 옮긴다.
  useEffect(() => {
    if (target.current === position) return;
    const animated = Math.abs(position - target.current) === 1 && !reducedMotion;
    target.current = position;
    dragged.current = false;
    list.current?.scrollToIndex({ index: position, animated });
  }, [position, reducedMotion]);

  // 화살표로 옮길 때는 달 이름이 이미 바뀌어 있으므로 알리지 않는다.
  function pass(next: number) {
    if (dragged.current) onPass(next);
  }

  const handleScroll = useAnimatedScrollHandler((event) => {
    const before = Math.round(page.get());
    const offset = event.contentOffset.x / width;
    page.set(offset);
    // 양 끝에서 더 당기면 범위를 벗어날 수 있다.
    const next = Math.min(Math.max(Math.round(offset), 0), heights.length - 1);
    if (next !== before) scheduleOnRN(pass, next);
  });

  const heightStyle = useAnimatedStyle(() => {
    const last = heights.length - 1;
    const now = Math.min(Math.max(page.get(), 0), last);
    const before = Math.floor(now);
    const after = Math.min(before + 1, last);
    return { height: interpolate(now - before, [0, 1], [heights[before], heights[after]]) };
  });

  // 화살표로 옮긴 움직임이 끝난 것은 무시하고, 손가락으로 넘긴 것만 알린다.
  function settle({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const offset = nativeEvent.contentOffset.x / width;
    const next = Math.round(offset);
    if (!dragged.current || Math.abs(offset - next) > 0.01) return;
    target.current = next;
    if (next !== position) onSwipe(next - position);
  }

  return (
    <Animated.View style={[styles.window, heightStyle]}>
      <Animated.FlatList
        ref={list}
        style={{ height: rowHeight * 6 }}
        data={months}
        keyExtractor={(month) => month}
        renderItem={({ item, index }) => (
          // 옆에 숨어 있는 달은 화면 읽기 기능이 읽지 않게 한다.
          <View
            style={{ width }}
            accessibilityElementsHidden={index !== position}
            importantForAccessibility={index === position ? 'auto' : 'no-hide-descendants'}
          >
            {renderMonth(item)}
          </View>
        )}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollsToTop={false}
        keyboardShouldPersistTaps="handled"
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        initialScrollIndex={position}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        onScroll={handleScroll}
        onScrollBeginDrag={() => {
          dragged.current = true;
        }}
        onScrollEndDrag={settle}
        onMomentumScrollEnd={(event) => {
          settle(event);
          dragged.current = false;
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  window: { overflow: 'hidden' },
});
