import type { SQLiteDatabase } from 'expo-sqlite';

export type Memo = {
  id: number;
  body: string;
  updatedAt: Date;
};

type MemoRow = { id: number; body: string; updated_at: number };

const toMemo = (row: MemoRow): Memo => ({
  id: row.id,
  body: row.body,
  updatedAt: new Date(row.updated_at),
});

// 검색어를 빈칸으로 나누고, 모든 단어가 들어 있는 메모만 최근에 고친 순서로 돌려준다.
export async function listMemos(db: SQLiteDatabase, search = ''): Promise<Memo[]> {
  const words = search.split(/\s+/).filter(Boolean);
  const where = words.map(() => "body LIKE ? ESCAPE '\\'").join(' AND ') || '1';
  // LIKE에서 %와 _는 '아무 글자'라는 뜻이라, 글자 그대로 찾도록 앞에 \를 붙인다.
  const patterns = words.map((word) => `%${word.replace(/[\\%_]/g, '\\$&')}%`);
  const rows = await db.getAllAsync<MemoRow>(
    `SELECT id, body, updated_at FROM memos WHERE ${where} ORDER BY updated_at DESC, id DESC`,
    ...patterns
  );
  return rows.map(toMemo);
}

export async function getMemo(db: SQLiteDatabase, id: number): Promise<Memo | null> {
  const row = await db.getFirstAsync<MemoRow>(
    'SELECT id, body, updated_at FROM memos WHERE id = ?',
    id
  );
  return row && toMemo(row);
}

export async function addMemo(db: SQLiteDatabase, body: string, now: Date) {
  const result = await db.runAsync(
    'INSERT INTO memos (body, updated_at) VALUES (?, ?)',
    body,
    now.getTime()
  );
  return result.lastInsertRowId;
}

export async function updateMemo(db: SQLiteDatabase, id: number, body: string, now: Date) {
  await db.runAsync(
    'UPDATE memos SET body = ?, updated_at = ? WHERE id = ?',
    body,
    now.getTime(),
    id
  );
}

export async function removeMemo(db: SQLiteDatabase, id: number) {
  await db.runAsync('DELETE FROM memos WHERE id = ?', id);
}

// 편집 화면은 제목과 내용을 따로 입력받지만, 저장할 때는 첫 줄이 제목인 글 하나로 합친다.
export function splitBody(body: string) {
  const end = body.indexOf('\n');
  if (end === -1) return { title: body, content: '' };
  return { title: body.slice(0, end), content: body.slice(end + 1) };
}

export function joinBody(title: string, content: string) {
  return content === '' ? title : `${title}\n${content}`;
}

// 비어 있지 않은 첫 줄이 제목, 그다음 줄이 미리보기다.
export function summarize(body: string) {
  const [title = '', preview = ''] = body
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return { title, preview };
}
