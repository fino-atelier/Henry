import type { SQLiteDatabase } from 'expo-sqlite';

export const DATABASE_NAME = 'henry.db';

// 표의 구조를 바꿀 때는 이미 적힌 단계를 고치지 말고 맨 뒤에 새 단계를 추가한다.
// 사용자의 기기에는 이전 구조로 저장된 데이터가 남아 있기 때문이다.
const migrations = [
  `CREATE TABLE todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
  );`,
  `ALTER TABLE todos ADD COLUMN due_date TEXT;
   ALTER TABLE todos ADD COLUMN due_time TEXT;`,
  `CREATE TABLE memos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    body TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE TABLE schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    start_date TEXT NOT NULL,
    start_time TEXT,
    end_date TEXT NOT NULL,
    end_time TEXT
  );`,
];

export async function migrate(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');

  for (let version = row?.user_version ?? 0; version < migrations.length; version++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migrations[version]);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
