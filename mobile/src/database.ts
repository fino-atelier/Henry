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
  // 메모를 마지막으로 고친 날짜의 일기로 옮긴다. 같은 날 메모가 여러 개면 빈 줄을 두고 이어 붙인다.
  // 첫 줄은 제목, 나머지는 내용이 된다.
  `CREATE TABLE diaries (
    date TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    moods TEXT NOT NULL
  );
  INSERT INTO diaries (date, title, content, moods)
    SELECT
      date,
      CASE instr(body, char(10)) WHEN 0 THEN body ELSE substr(body, 1, instr(body, char(10)) - 1) END,
      CASE instr(body, char(10)) WHEN 0 THEN '' ELSE substr(body, instr(body, char(10)) + 1) END,
      ''
    FROM (
      SELECT date, group_concat(body, char(10) || char(10)) AS body
      FROM (
        SELECT date(updated_at / 1000, 'unixepoch', 'localtime') AS date, body
        FROM memos ORDER BY updated_at, id
      )
      GROUP BY date
    );
  DROP TABLE memos;`,
  `CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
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

// 사용자가 저장한 내용을 모두 지운다. 나중에 표를 추가해도 빠뜨리지 않도록 표의 이름을 직접 찾는다.
export async function removeAllData(db: SQLiteDatabase) {
  const tables = await db.getAllAsync<{ name: string }>(
    // android_metadata는 Android가 만들어 쓰는 표다.
    `SELECT name FROM sqlite_master
     WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'android_metadata'`
  );
  await db.withTransactionAsync(async () => {
    for (const { name } of tables) {
      // WHERE 없이 지우면 SQLite가 변경 알림을 보내지 않아, 다른 화면에 지운 내용이 남는다.
      await db.execAsync(`DELETE FROM "${name}" WHERE true`);
    }
  });
}
