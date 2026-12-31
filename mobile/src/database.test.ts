import { migrate, removeAllData } from './database';
import { listDiaries, saveDiary } from './diaries/diaries';
import { addSchedule, listSchedules } from './schedules/schedules';
import { openTestDatabase } from './testing/openTestDatabase';
import { addTodo, listTodos } from './todos/todos';
import { getRegion, saveRegion } from './weather/region';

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

test('메모를 고친 날짜의 일기로 옮기고, 같은 날 메모는 순서대로 이어 붙인다', async () => {
  const db = openTestDatabase();
  await db.execAsync(`
    CREATE TABLE memos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      body TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    PRAGMA user_version = 4;
  `);
  const add = (body: string, updatedAt: Date) =>
    db.runAsync('INSERT INTO memos (body, updated_at) VALUES (?, ?)', body, updatedAt.getTime());
  await add('밤 메모', new Date(2026, 11, 29, 23, 59));
  await add('아침 메모\n우유\n달걀', new Date(2026, 11, 29, 0, 1));
  await add('한 줄 메모', new Date(2026, 11, 28, 12, 0));

  await migrate(db);

  expect(await listDiaries(db, '2026-01-01', '2026-12-31')).toEqual([
    { date: '2026-12-29', title: '아침 메모', content: '우유\n달걀\n\n밤 메모', moods: [] },
    { date: '2026-12-28', title: '한 줄 메모', content: '', moods: [] },
  ]);
});

test('앱을 열 때마다 실행해도 문제가 없다', async () => {
  const db = openTestDatabase();
  await migrate(db);
  await expect(migrate(db)).resolves.toBeUndefined();
});

test('모든 데이터를 삭제하고, 그 뒤에도 새로 저장할 수 있다', async () => {
  const db = openTestDatabase();
  await migrate(db);
  const date = '2026-12-31';
  await addTodo(db, '할 일', null);
  await addSchedule(db, '일정', { startDate: date, startTime: null, endDate: date, endTime: null });
  await saveDiary(db, { date, title: '일기', content: '', moods: ['happy'] });
  await saveRegion(db, { id: 'KR-1111000000', province: '서울특별시', name: '종로구' });

  await removeAllData(db);

  expect(await listTodos(db)).toEqual([]);
  expect(await listSchedules(db, date, date)).toEqual([]);
  expect(await listDiaries(db, date, date)).toEqual([]);
  expect(await getRegion(db)).toBeNull();

  await migrate(db);
  await addTodo(db, '새 할 일', null);
  expect(await listTodos(db)).toHaveLength(1);
});
