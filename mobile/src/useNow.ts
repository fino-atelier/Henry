import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

// 자정이 지난 뒤 앱으로 돌아와도 '오늘'이 맞도록 현재 시각을 새로 읽는다.
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  const refresh = useCallback(() => {
    const next = new Date();
    setNow(next);
    return next;
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  return [now, refresh] as const;
}
