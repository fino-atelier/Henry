import { migrate } from '../database';
import { openTestDatabase } from '../testing/openTestDatabase';
import { fullName, getRegion, saveRegion, searchRegions } from './region';
import { describe as look, formatDegrees, localTime } from './weather';

const jongno = { id: 'KR-1111000000', province: '서울특별시', name: '종로구' };
const jangan = { id: 'KR-4111100000', province: '경기도', name: '수원시 장안구' };
const sejong = { id: 'KR-3600000000', province: '세종특별자치시', name: '세종특별자치시' };

test('고른 지역을 저장하고, 다시 고르면 바꾼다', async () => {
  const db = openTestDatabase();
  await migrate(db);
  expect(await getRegion(db)).toBeNull();
  await saveRegion(db, jongno);
  await saveRegion(db, jangan);
  expect(await getRegion(db)).toEqual(jangan);
});

test('여러 단어와 띄어쓰기에 관계없이 지역을 찾는다', () => {
  const regions = [jongno, jangan, sejong];
  expect(searchRegions(regions, '')).toEqual(regions);
  expect(searchRegions(regions, '서울 종로')).toEqual([jongno]);
  expect(searchRegions(regions, '수원시장안구')).toEqual([jangan]);
  expect(searchRegions(regions, '부산')).toEqual([]);
});

test('시군구가 없는 지역은 이름을 한 번만 쓴다', () => {
  expect(fullName(sejong)).toBe('세종특별자치시');
  expect(fullName(jongno)).toBe('서울특별시 종로구');
});

test('비나 눈을 하늘 상태보다 먼저 보여준다', () => {
  expect(look({ sky: 'overcast', precipitation: 'snow' })?.label).toBe('눈');
  expect(look({ sky: 'cloudy', precipitation: 'none' })?.label).toBe('구름 많음');
  expect(look({ sky: null, precipitation: null })).toBeNull();
});

test('맑은 밤에는 해 대신 달을 보여준다', () => {
  const clear = { sky: 'clear', precipitation: 'none' } as const;
  expect(look(clear, 12)?.icon).toMatchObject({ ios: 'sun.max' });
  expect(look(clear, 23)?.icon).toMatchObject({ ios: 'moon.stars' });
});

test('기온을 반올림하고, 모르는 값은 -로 쓴다', () => {
  expect(formatDegrees(-0.4)).toBe('0°');
  expect(formatDegrees(-12.6)).toBe('-13°');
  expect(formatDegrees(null)).toBe('-');
});

test('시각은 휴대폰의 시간대와 관계없이 그 지역 기준이다', () => {
  expect(localTime('2026-12-30T16:00:00+09:00')).toBe('16:00');
});
