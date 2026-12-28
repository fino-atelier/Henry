import type { SQLiteDatabase } from 'expo-sqlite';

import type { Due } from './due';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
  due: Due | null;
};

// SQLite에는 참/거짓 타입이 없어서 done을 0 또는 1로 저장한다.
type TodoRow = {
  id: number;
  title: string;
  done: number;
  due_date: string | null;
  due_time: string | null;
};

export async function listTodos(db: SQLiteDatabase): Promise<Todo[]> {
  const rows = await db.getAllAsync<TodoRow>(
    'SELECT id, title, done, due_date, due_time FROM todos ORDER BY id DESC'
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    done: row.done === 1,
    due: row.due_date === null ? null : { date: row.due_date, time: row.due_time },
  }));
}

// 사용자가 입력한 값은 SQL 문장에 직접 붙이지 않고 ? 자리에 넘긴다.
export async function addTodo(db: SQLiteDatabase, title: string, due: Due | null) {
  await db.runAsync(
    'INSERT INTO todos (title, due_date, due_time) VALUES (?, ?, ?)',
    title.trim(),
    due?.date ?? null,
    due?.time ?? null
  );
}

export async function updateTodo(
  db: SQLiteDatabase,
  id: number,
  title: string,
  due: Due | null
) {
  await db.runAsync(
    'UPDATE todos SET title = ?, due_date = ?, due_time = ? WHERE id = ?',
    title.trim(),
    due?.date ?? null,
    due?.time ?? null,
    id
  );
}

export async function setTodoDone(db: SQLiteDatabase, id: number, done: boolean) {
  await db.runAsync('UPDATE todos SET done = ? WHERE id = ?', done ? 1 : 0, id);
}

export async function removeTodo(db: SQLiteDatabase, id: number) {
  await db.runAsync('DELETE FROM todos WHERE id = ?', id);
}
