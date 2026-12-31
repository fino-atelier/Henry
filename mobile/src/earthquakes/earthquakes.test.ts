import { migrate } from '../database';
import { openTestDatabase } from '../testing/openTestDatabase';
import {
  describeEarthquake,
  earthquakeNote,
  formatMagnitude,
  getMinMagnitude,
  pickEarthquakes,
  saveMinMagnitude,
  type Earthquake,
} from './earthquakes';

const now = new Date(2026, 11, 31, 15, 0);
const quake: Earthquake = {
  occurredAt: '2026-12-31T14:03:20+09:00',
  place: '경북 경주시 남남서쪽 8km 지역',
  magnitude: 3,
  intensity: '최대진도Ⅲ',
  preliminary: false,
  remarks: '',
};

test('고르지 않았으면 규모 3.0부터 보여주고, 바꾸면 기억한다', async () => {
  const db = openTestDatabase();
  await migrate(db);
  expect(await getMinMagnitude(db)).toBe(3);
  await saveMinMagnitude(db, 4);
  await saveMinMagnitude(db, 2);
  expect(await getMinMagnitude(db)).toBe(2);
});

test('고른 규모 이상만 남기고, 규모를 모르는 지진은 늘 보여준다', () => {
  const unknown = { ...quake, magnitude: null };
  const small = { ...quake, magnitude: 2.9 };
  expect(pickEarthquakes([unknown, quake, small], 3)).toEqual([unknown, quake]);
});

test('지진의 규모, 시각, 위치를 알려준다', () => {
  expect(formatMagnitude(3)).toBe('규모 3.0 지진');
  expect(formatMagnitude(null)).toBe('지진 발생');
  expect(describeEarthquake(quake, now)).toBe(
    '오늘 오후 2:03 · 경북 경주시 남남서쪽 8km 지역 · 최대진도Ⅲ'
  );
  expect(describeEarthquake({ ...quake, preliminary: true }, now)).toContain('바뀔 수 있어요');
});

test('확인하지 못했으면 알려준다', () => {
  const data = {
    source: '기상청',
    checkedAt: '2026-12-31T14:59:10+09:00',
    late: false,
    tsunamis: [],
    earthquakes: [],
  };
  expect(earthquakeNote(data, false, now)).toBeNull();
  expect(earthquakeNote(data, true, now)).toContain('오늘 오후 2:59 기준');
  expect(earthquakeNote({ ...data, late: true, checkedAt: null }, false, now)).toBe(
    '지진 정보를 확인하지 못했어요.'
  );
  expect(earthquakeNote(undefined, true, now)).toBe('지진 정보를 확인하지 못했어요.');
});
