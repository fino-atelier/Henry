import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert, AppState, Platform } from 'react-native';

import { sendJson } from '../api';
import { getDeviceSettings, wantsNotifications } from './device';
import { describeOpened } from './opened';

// unavailable: Android는 아직 알림을 준비하지 않았다.
export type Permission = 'unavailable' | 'undecided' | 'denied' | 'allowed';

type Push = { permission?: Permission; failed: boolean; ask: () => Promise<void> };

const PushContext = createContext<Push>({ failed: false, ask: async () => {} });

export const usePush = () => use(PushContext);

// 스위치를 잇달아 눌러도 마지막 상태만 보낸다.
const WAIT_MS = 500;

// 앱을 보고 있을 때 온 알림도 보여준다.
if (Platform.OS === 'ios') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function readPermission(): Promise<Permission> {
  if (Platform.OS !== 'ios') return 'unavailable';
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (granted) return 'allowed';
  // iOS는 한 번만 물어볼 수 있다. 거절했으면 휴대폰의 설정에서만 바꿀 수 있다.
  return canAskAgain ? 'undecided' : 'denied';
}

async function register(db: SQLiteDatabase) {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  // 주소를 받는 동안 설정이 바뀌었을 수 있어 보내기 직전에 읽는다.
  const settings = await getDeviceSettings(db);
  if (wantsNotifications(settings)) await sendJson('PUT', '/v1/device', { token, ...settings });
  else await sendJson('DELETE', '/v1/device', { token });
}

// 알림용 주소와 알림 설정을 서버에 맞춰 둔다. 앱을 열 때와 설정이 바뀔 때마다 보낸다.
export function PushProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const [permission, setPermission] = useState<Permission>();
  const [failed, setFailed] = useState(false);
  // 먼저 보낸 요청이 늦게 도착해 새 설정을 덮지 않도록 하나씩 차례로 보낸다.
  const queue = useRef(Promise.resolve());

  const sync = useCallback(() => {
    queue.current = queue.current.then(async () => {
      try {
        const current = await readPermission();
        setPermission(current);
        if (current === 'allowed') await register(db);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });
    return queue.current;
  }, [db]);

  const ask = useCallback(async () => {
    try {
      await Notifications.requestPermissionsAsync();
    } finally {
      await sync();
    }
  }, [sync]);

  useEffect(() => {
    let timer = setTimeout(sync, 0);
    const changes = addDatabaseChangeListener(({ tableName }) => {
      if (tableName !== 'settings') return;
      clearTimeout(timer);
      timer = setTimeout(sync, WAIT_MS);
    });
    // 휴대폰의 설정에서 알림을 켜거나 끄고 돌아왔을 때, 그리고 지난번에 실패했을 때를 위해서다.
    const states = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      clearTimeout(timer);
      changes.remove();
      states.remove();
    };
  }, [sync]);

  // 알림을 누르면 특보와 지진이 있는 오늘 화면을 열고, 그 알림의 내용을 팝업으로 보여준다.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let shown = '';
    function show({ date, request }: Notifications.Notification) {
      // 지우지 않으면 앱을 다시 열 때 같은 알림이 또 나온다.
      Notifications.clearLastNotificationResponse();
      // 앱이 켜지는 동안에는 같은 알림이 아래의 두 길로 모두 올 수 있다.
      if (request.identifier === shown) return;
      shown = request.identifier;
      const { title, message } = describeOpened(request.content, date, new Date());
      Alert.alert(title, message, [{ text: '확인' }]);
    }
    // 꺼져 있던 앱이 알림으로 켜졌을 때. 처음 화면이 오늘이라 옮길 필요가 없다.
    const launched = Notifications.getLastNotificationResponse();
    if (launched) show(launched.notification);
    const taps = Notifications.addNotificationResponseReceivedListener(({ notification }) => {
      router.dismissTo('/');
      show(notification);
    });
    return () => taps.remove();
  }, [router]);

  const push = useMemo(() => ({ permission, failed, ask }), [permission, failed, ask]);
  return <PushContext value={push}>{children}</PushContext>;
}
