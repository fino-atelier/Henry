import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from '../database';
import { openTestDatabase } from '../testing/openTestDatabase';
import { addTodo, listTodos, pickToday, removeTodo, setTodoDone, updateTodo } from './todos';

let db: SQLiteDatabase;

beforeEach(async () => {
  db = openTestDatabase();
  await migrate(db);
});

const titles = async () => (await listTodos(db)).map((todo) => todo.title);

test('추가할 때 앞뒤 빈칸을 없앤다', async () => {
  await addTodo(db, '  우유 사기 ', null);
  expect(await listTodos(db)).toEqual([{ id: 1, title: '우유 사기', done: false, due: null }]);
});

test('SQL처럼 생긴 제목도 글자 그대로 저장한다', async () => {
  const title = "'); DROP TABLE todos;--";
  await addTodo(db, title, null);
  expect(await titles()).toEqual([title]);
});

test('제목과 마감일을 고치고, 다른 할 일은 그대로 둔다', async () => {
  await addTodo(db, '고칠 일', { date: '2026-12-29', time: '09:00' });
  await addTodo(db, '그대로', null);
  await updateTodo(db, 1, '고친 일', { date: '2026-12-31', time: null });
  expect(await listTodos(db)).toEqual([
    { id: 1, title: '고친 일', done: false, due: { date: '2026-12-31', time: null } },
    { id: 2, title: '그대로', done: false, due: null },
  ]);
});

test('고른 할 일만 삭제한다', async () => {
  await addTodo(db, '지울 일', null);
  await addTodo(db, '남길 일', null);
  await removeTodo(db, 1);
  expect(await titles()).toEqual(['남길 일']);
});

test('마감일이 가까운 순서로, 완료한 일은 맨 아래로 정렬한다', async () => {
  await addTodo(db, '없음 1', null);
  await addTodo(db, '모레', { date: '2026-12-31', time: null });
  await addTodo(db, '오늘', { date: '2026-12-29', time: null });
  await addTodo(db, '오늘 15시', { date: '2026-12-29', time: '15:00' });
  await addTodo(db, '오늘 9시', { date: '2026-12-29', time: '09:00' });
  await addTodo(db, '없음 2', null);
  await addTodo(db, '완료', { date: '2026-12-28', time: null });
  await setTodoDone(db, 7, true);
  expect(await titles()).toEqual(['오늘 9시', '오늘 15시', '오늘', '모레', '없음 2', '없음 1', '완료']);
});

test('오늘 화면에는 오늘까지인 일과 지난 일만 나온다', async () => {
  const today = '2026-12-30';
  await addTodo(db, '지난 일', { date: '2026-12-29', time: null });
  await addTodo(db, '지났지만 한 일', { date: '2026-12-29', time: null });
  await addTodo(db, '오늘 할 일', { date: today, time: null });
  await addTodo(db, '오늘 한 일', { date: today, time: '09:00' });
  await addTodo(db, '내일 할 일', { date: '2026-12-31', time: null });
  await addTodo(db, '마감일 없는 일', null);
  await addTodo(db, '마감일 없이 한 일', null);
  for (const id of [2, 4, 7]) await setTodoDone(db, id, true);

  const { shown, others } = pickToday(await listTodos(db), today);
  expect(shown.map((todo) => todo.title)).toEqual(['지난 일', '오늘 할 일', '오늘 한 일']);
  expect(others).toBe(2);
});
