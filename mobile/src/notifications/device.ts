import type { SQLiteDatabase } from 'expo-sqlite';

import { getMinMagnitude } from '../earthquakes/earthquakes';
import { getRegion } from '../weather/region';
import { getPreferences, type Preferences } from './preferences';

// 알림을 보낼 때 서버가 알아야 하는 것. 할 일, 일정, 일기는 넣지 않는다.
export type DeviceSettings = Preferences & { region: string; minMagnitude: number };

export async function getDeviceSettings(db: SQLiteDatabase): Promise<DeviceSettings> {
  const [region, minMagnitude, { warnings, earthquakes, tsunamis }] = await Promise.all([
    getRegion(db),
    getMinMagnitude(db),
    getPreferences(db),
  ]);
  return { region: region?.id ?? '', minMagnitude, warnings, earthquakes, tsunamis };
}

// 모두 껐으면 서버에 알림용 주소를 남겨 두지 않는다.
export function wantsNotifications({ warnings, earthquakes, tsunamis }: DeviceSettings) {
  return warnings || earthquakes || tsunamis;
}
