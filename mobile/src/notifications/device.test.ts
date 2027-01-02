import { migrate, removeAllData } from '../database';
import { saveMinMagnitude } from '../earthquakes/earthquakes';
import { openTestDatabase } from '../testing/openTestDatabase';
import { saveRegion } from '../weather/region';
import { getDeviceSettings, wantsNotifications } from './device';
import { savePreference } from './preferences';

const DEFAULTS = {
  region: '',
  minMagnitude: 3,
  warnings: true,
  earthquakes: true,
  tsunamis: true,
};

test('지역은 id만 보내고, 데이터를 모두 지우면 처음 값으로 돌아간다', async () => {
  const db = openTestDatabase();
  await migrate(db);
  expect(await getDeviceSettings(db)).toEqual(DEFAULTS);

  await saveRegion(db, { id: 'KR-1111000000', province: '서울특별시', name: '종로구' });
  await saveMinMagnitude(db, 4);
  await savePreference(db, 'tsunamis', false);
  expect(await getDeviceSettings(db)).toEqual({
    ...DEFAULTS,
    region: 'KR-1111000000',
    minMagnitude: 4,
    tsunamis: false,
  });

  await removeAllData(db);
  expect(await getDeviceSettings(db)).toEqual(DEFAULTS);
});

test('하나라도 켜져 있으면 알림을 받는다', () => {
  const off = { ...DEFAULTS, warnings: false, earthquakes: false, tsunamis: false };
  expect(wantsNotifications(off)).toBe(false);
  expect(wantsNotifications({ ...off, tsunamis: true })).toBe(true);
});
