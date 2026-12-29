import type { SQLiteDatabase } from 'expo-sqlite';

import { MOODS, type MoodId } from './moods';

export type Diary = {
  date: string; // 하루에 하나라서 날짜로 구분한다.
  title: string;
  content: string;
  moods: MoodId[];
};

type DiaryRow = { date: string; title: string; content: string; moods: string };

const COLUMNS = 'date, title, content, moods';

const toDiary = (row: DiaryRow): Diary => ({
  ...row,
  // 'happy,tired'처럼 저장된 글자를 목록으로 바꾼다.
  moods: row.moods
    .split(',')
    .filter((id): id is MoodId => MOODS.some((mood) => mood.id === id)),
});

export async function listDiaries(db: SQLiteDatabase, from: string, to: string) {
  const rows = await db.getAllAsync<DiaryRow>(
    `SELECT ${COLUMNS} FROM diaries WHERE date BETWEEN ? AND ? ORDER BY date DESC`,
    from,
    to
  );
  return rows.map(toDiary);
}

// 검색어를 빈칸으로 나누고, 제목이나 내용에 모든 단어가 들어 있는 일기만 최근 순서로 돌려준다.
export async function searchDiaries(db: SQLiteDatabase, search: string) {
  const words = search.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const where = words.map(() => "title || char(10) || content LIKE ? ESCAPE '\\'").join(' AND ');
  // LIKE에서 %와 _는 '아무 글자'라는 뜻이라, 글자 그대로 찾도록 앞에 \를 붙인다.
  const patterns = words.map((word) => `%${word.replace(/[\\%_]/g, '\\$&')}%`);
  const rows = await db.getAllAsync<DiaryRow>(
    `SELECT ${COLUMNS} FROM diaries WHERE ${where} ORDER BY date DESC`,
    ...patterns
  );
  return rows.map(toDiary);
}

export async function getDiary(db: SQLiteDatabase, date: string): Promise<Diary | null> {
  const row = await db.getFirstAsync<DiaryRow>(
    `SELECT ${COLUMNS} FROM diaries WHERE date = ?`,
    date
  );
  return row && toDiary(row);
}

// 그날의 일기가 없으면 만들고, 있으면 고친다.
export async function saveDiary(db: SQLiteDatabase, diary: Diary) {
  await db.runAsync(
    `INSERT INTO diaries (date, title, content, moods) VALUES (?, ?, ?, ?)
     ON CONFLICT (date) DO UPDATE
     SET title = excluded.title, content = excluded.content, moods = excluded.moods`,
    diary.date,
    diary.title,
    diary.content,
    diary.moods.join(',')
  );
}

export async function removeDiary(db: SQLiteDatabase, date: string) {
  await db.runAsync('DELETE FROM diaries WHERE date = ?', date);
}

export function isEmpty({ title, content, moods }: Diary) {
  return title.trim() === '' && content.trim() === '' && moods.length === 0;
}

// 목록에 보여 줄 한 줄. 제목이 없으면 내용의 첫 줄을 쓴다.
export function headline({ title, content }: Diary) {
  const lines = [title, ...content.split('\n')].map((line) => line.trim());
  return lines.find(Boolean) ?? '';
}
