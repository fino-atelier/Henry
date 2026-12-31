import { useEffect, useState } from 'react';

import { getJson } from '../api';
import type { Weather } from './weather';

// loadedFor는 이 결과를 요청한 now다. 지금의 now와 다르면 새로 받는 중이다.
type State = { regionId: string; loadedFor: Date; weather?: Weather; failed: boolean };

// 오늘 화면에서 자세한 날씨를 열 때 기다리지 않도록 마지막으로 받은 날씨를 기억한다.
let lastState: State | undefined;

// 지역의 날씨를 받아 온다. now가 바뀌면(앱으로 돌아오거나 당겨서 새로 고치면) 다시 받는다.
export function useWeather(regionId: string | undefined, now: Date) {
  const [state, setState] = useState(lastState);

  useEffect(() => {
    if (!regionId) return;
    let current = true;
    getJson<Weather>(`/v1/weather/${encodeURIComponent(regionId)}`)
      .then((weather) => {
        if (!current) return;
        lastState = { regionId, loadedFor: now, weather, failed: false };
        setState(lastState);
      })
      .catch(() => {
        if (!current) return;
        // 새로 받지 못하면 같은 지역의 이전 날씨를 그대로 둔다.
        setState((previous) => ({
          regionId,
          loadedFor: now,
          weather: previous?.regionId === regionId ? previous.weather : undefined,
          failed: true,
        }));
      });
    return () => {
      current = false;
    };
  }, [regionId, now]);

  // 지역을 바꾼 직후에는 이전 지역의 날씨를 보여주지 않는다.
  const mine = state?.regionId === regionId ? state : undefined;
  return {
    weather: mine?.weather,
    failed: mine?.failed ?? false,
    loading: mine?.loadedFor !== now,
  };
}
