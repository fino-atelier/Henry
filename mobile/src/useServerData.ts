import { useEffect, useState } from 'react';

import { getJson } from './api';

// loadedFor는 이 결과를 요청한 now다. 지금의 now와 다르면 새로 받는 중이다.
type State<T> = { path: string; loadedFor: Date; data?: T; failed: boolean };

// 서버에서 path의 자료를 받아 오는 훅을 만든다. path가 없으면 받지 않는다.
// now가 바뀌면(앱으로 돌아오거나 당겨서 새로 고치면) 다시 받는다.
export function createServerData<T>() {
  // 다른 화면을 열 때 기다리지 않도록 마지막으로 받은 자료를 기억한다.
  let lastState: State<T> | undefined;

  return function useServerData(path: string | undefined, now: Date) {
    const [state, setState] = useState(lastState);

    useEffect(() => {
      if (!path) return;
      let current = true;
      getJson<T>(path)
        .then((data) => {
          if (!current) return;
          lastState = { path, loadedFor: now, data, failed: false };
          setState(lastState);
        })
        .catch(() => {
          if (!current) return;
          // 새로 받지 못하면 같은 주소의 이전 자료를 그대로 둔다.
          setState((previous) => ({
            path,
            loadedFor: now,
            data: previous?.path === path ? previous.data : undefined,
            failed: true,
          }));
        });
      return () => {
        current = false;
      };
    }, [path, now]);

    // 지역을 바꾼 직후에는 이전 지역의 자료를 보여주지 않는다.
    const mine = state?.path === path ? state : undefined;
    return {
      data: mine?.data,
      failed: mine?.failed ?? false,
      loading: path !== undefined && mine?.loadedFor !== now,
    };
  };
}
