import { migrate } from './database';
import { openTestDatabase } from './testing/openTestDatabase';
import { listTodos } from './todos/todos';

test('마감일이 없던 첫 구조의 데이터를 잃지 않고 업데이트한다', async () => {
  const db = openTestDatabase();
  await db.execAsync(`
    CREATE TABLE todos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      done INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO todos (title, done) VALUES ('기존 할 일', 1);
    PRAGMA user_version = 1;
  `);

  await migrate(db);

  expect(await listTodos(db)).toEqual([{ id: 1, title: '기존 할 일', done: true, due: null }]);
});

test('앱을 열 때마다 실행해도 문제가 없다', async () => {
  const db = openTestDatabase();
  await migrate(db);
  await expect(migrate(db)).resolves.toBeUndefined();
});
