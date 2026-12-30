import type { SQLiteDatabase } from 'expo-sqlite';

export type Region = { id: string; province: string; name: string };

// 고른 지역은 기기에만 저장한다. 아직 고르지 않았으면 null이다.
export async function getRegion(db: SQLiteDatabase): Promise<Region | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'region'"
  );
  return row ? (JSON.parse(row.value) as Region) : null;
}

export async function saveRegion(db: SQLiteDatabase, { id, province, name }: Region) {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES ('region', ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    JSON.stringify({ id, province, name })
  );
}

// '세종특별자치시'처럼 시군구가 없는 곳은 같은 이름을 두 번 쓰지 않는다.
export function fullName({ province, name }: Region) {
  return province === name ? name : `${province} ${name}`;
}

// 띄어쓰기와 관계없이 찾는다. '서울 종로'처럼 여러 단어를 쓰면 모두 들어 있는 곳만 남긴다.
export function searchRegions(regions: Region[], search: string) {
  const words = search.trim().split(/\s+/);
  return regions.filter((region) => {
    const name = fullName(region).replace(/\s/g, '');
    return words.every((word) => name.includes(word));
  });
}
