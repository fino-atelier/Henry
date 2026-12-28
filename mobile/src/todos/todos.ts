import type { SQLiteDatabase } from 'expo-sqlite';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

// SQLite에는 참/거짓 타입이 없어서 done을 0 또는 1로 저장한다.
type TodoRow = { id: number; title: string; done: number };

export async function listTodos(db: SQLiteDatabase): Promise<Todo[]> {
  const rows = await db.getAllAsync<TodoRow>('SELECT id, title, done FROM todos ORDER BY id DESC');
  return rows.map((row) => ({ ...row, done: row.done === 1 }));
}

// 사용자가 입력한 값은 SQL 문장에 직접 붙이지 않고 ? 자리에 넘긴다.
export async function addTodo(db: SQLiteDatabase, title: string) {
  await db.runAsync('INSERT INTO todos (title) VALUES (?)', title.trim());
}

export async function setTodoDone(db: SQLiteDatabase, id: number, done: boolean) {
  await db.runAsync('UPDATE todos SET done = ? WHERE id = ?', done ? 1 : 0, id);
}

export async function removeTodo(db: SQLiteDatabase, id: number) {
  await db.runAsync('DELETE FROM todos WHERE id = ?', id);
}
