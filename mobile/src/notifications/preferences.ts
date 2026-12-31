import type { SQLiteDatabase } from 'expo-sqlite';

export type Preferences = { warnings: boolean; earthquakes: boolean; tsunamis: boolean };

const KEY = 'notifications';
const DEFAULTS: Preferences = { warnings: true, earthquakes: true, tsunamis: true };

export async function getPreferences(db: SQLiteDatabase): Promise<Preferences> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    KEY
  );
  // 나중에 종류가 늘면 새 종류는 기본값을 따른다.
  return { ...DEFAULTS, ...(row && (JSON.parse(row.value) as Partial<Preferences>)) };
}

// 스위치를 잇달아 눌러도 앞의 변경을 덮지 않도록 바꾼 것 하나만 저장한다.
export async function savePreference(
  db: SQLiteDatabase,
  name: keyof Preferences,
  enabled: boolean
) {
  const value = JSON.stringify({ [name]: enabled });
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = json_patch(value, excluded.value)`,
    KEY,
    value
  );
}
