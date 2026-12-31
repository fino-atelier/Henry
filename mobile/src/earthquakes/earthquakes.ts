import type { SQLiteDatabase } from 'expo-sqlite';

import { createServerData } from '../useServerData';
import { formatMoment } from '../weather/warnings';

export type Earthquake = {
  occurredAt: string;
  place: string;
  // 지진현장경보처럼 아직 규모를 모르면 null이다.
  magnitude: number | null;
  intensity: string;
  // 자동으로 계산한 값이라 곧 바뀔 수 있다.
  preliminary: boolean;
  remarks: string;
};

export type Tsunami = {
  // 1 주의보, 2 경보
  level: number;
  label: string;
  areas: string[];
  issuedAt: string;
  remarks: string;
};

export type Earthquakes = {
  source: string;
  checkedAt: string | null;
  late: boolean;
  tsunamis: Tsunami[];
  earthquakes: Earthquake[];
};

export const useEarthquakes = createServerData<Earthquakes>();
export const EARTHQUAKES_PATH = '/v1/earthquakes';

export const MAGNITUDES = [2, 3, 4, 5];
const DEFAULT_MAGNITUDE = 3;

// 이 규모 이상의 국내 지진만 보여준다. 지진해일에는 쓰지 않는다.
export async function getMinMagnitude(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'minMagnitude'"
  );
  return row ? Number(row.value) : DEFAULT_MAGNITUDE;
}

export async function saveMinMagnitude(db: SQLiteDatabase, magnitude: number) {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES ('minMagnitude', ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    String(magnitude)
  );
}

// 규모를 아직 모르는 지진은 클 수도 있으므로 늘 보여준다.
export function pickEarthquakes(earthquakes: Earthquake[], minMagnitude: number) {
  return earthquakes.filter(({ magnitude }) => magnitude === null || magnitude >= minMagnitude);
}

export function describeEarthquake(earthquake: Earthquake, now: Date) {
  const { occurredAt, place, intensity, preliminary } = earthquake;
  return [
    formatMoment(occurredAt, now),
    place,
    intensity,
    preliminary && '자동으로 분석한 속보라 바뀔 수 있어요',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function formatMagnitude(magnitude: number | null) {
  return magnitude === null ? '지진 발생' : `규모 ${magnitude.toFixed(1)} 지진`;
}

// 지진이 없는 것과 확인하지 못한 것을 구분한다. 덧붙일 말이 없으면 null이다.
export function earthquakeNote(data: Earthquakes | undefined, failed: boolean, now: Date) {
  if (!data) return failed ? '지진 정보를 확인하지 못했어요.' : null;
  if (failed || data.late) {
    return data.checkedAt
      ? `새 지진 정보를 확인하지 못했어요. ${formatMoment(data.checkedAt, now)} 기준이에요.`
      : '지진 정보를 확인하지 못했어요.';
  }
  return null;
}
