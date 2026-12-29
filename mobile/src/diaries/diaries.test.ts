import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from '../database';
import { openTestDatabase } from '../testing/openTestDatabase';
import {
  getDiary,
  headline,
  listDiaries,
  saveDiary,
  searchDiaries,
  type Diary,
} from './diaries';
import { createDiaryDraft } from './diaryDraft';
import { formatMoods, toggleMood } from './moods';

let db: SQLiteDatabase;

beforeEach(async () => {
  db = openTestDatabase();
  await migrate(db);
});

const diary = (date: string, part: Partial<Diary> = {}): Diary => ({
  date,
  title: '',
  content: '',
  moods: [],
  ...part,
});

describe('저장과 검색', () => {
  test('하루에 하나만 남고, 다시 저장하면 고쳐진다', async () => {
    await saveDiary(db, diary('2026-12-30', { title: '처음', moods: ['happy'] }));
    const changed = diary('2026-12-30', { title: '고침', content: '내용', moods: ['sad', 'tired'] });
    await saveDiary(db, changed);
    expect(await listDiaries(db, '2026-12-01', '2026-12-31')).toEqual([changed]);
  });

  test('범위 안의 일기만 최근 날짜부터 읽는다', async () => {
    for (const date of ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01']) {
      await saveDiary(db, diary(date, { title: date }));
    }
    const dates = (await listDiaries(db, '2026-12-01', '2026-12-31')).map(({ date }) => date);
    expect(dates).toEqual(['2026-12-31', '2026-12-01']);
  });

  test('제목과 내용에서 모든 단어가 있는 일기를 찾는다', async () => {
    await saveDiary(db, diary('2026-12-29', { title: '바다', content: '친구와 산책' }));
    await saveDiary(db, diary('2026-12-30', { content: '바다가 그립다' }));
    const find = async (search: string) =>
      (await searchDiaries(db, search)).map(({ date }) => date);
    expect(await find('바다')).toEqual(['2026-12-30', '2026-12-29']);
    expect(await find(' 산책  바다 ')).toEqual(['2026-12-29']);
    expect(await find('%')).toEqual([]);
    expect(await find("' OR '1'='1")).toEqual([]);
    expect(await find('  ')).toEqual([]);
  });

  test('제목이 없으면 내용의 첫 줄을 보여 준다', () => {
    expect(headline(diary('2026-12-30', { title: '제목', content: '내용' }))).toBe('제목');
    expect(headline(diary('2026-12-30', { content: '\n 첫 줄\n둘째 줄' }))).toBe('첫 줄');
    expect(headline(diary('2026-12-30', { moods: ['happy'] }))).toBe('');
  });
});

test('감정은 3개까지 고르고, 다시 누르면 빠진다', () => {
  expect(toggleMood(['happy', 'excited'], 'anxious')).toEqual(['happy', 'excited', 'anxious']);
  expect(toggleMood(['happy', 'excited', 'anxious'], 'sad')).toEqual([
    'happy',
    'excited',
    'anxious',
  ]);
  expect(toggleMood(['happy', 'excited', 'anxious'], 'excited')).toEqual(['happy', 'anxious']);
  expect(formatMoods(['excited', 'anxious'])).toBe('🥰 설레요, 😟 불안해요');
});

describe('자동 저장', () => {
  const onError = jest.fn();
  const date = '2026-12-30';
  beforeEach(() => onError.mockClear());

  test('입력이 멈추면 저장한다', async () => {
    jest.useFakeTimers();
    try {
      createDiaryDraft(db, diary(date), onError).change({ content: '잠시 멈춤' });
      await jest.advanceTimersByTimeAsync(499);
      expect(await getDiary(db, date)).toBeNull();
      await jest.advanceTimersByTimeAsync(1);
      expect(await getDiary(db, date)).toEqual(diary(date, { content: '잠시 멈춤' }));
    } finally {
      jest.useRealTimers();
    }
  });

  test('따로 바꾼 감정, 제목, 내용을 모두 저장한다', async () => {
    const draft = createDiaryDraft(db, diary(date), onError);
    draft.change({ moods: ['proud'] });
    draft.flush();
    draft.change({ title: '제목' });
    draft.change({ content: '내용' });
    await draft.flush();
    expect(await getDiary(db, date)).toEqual({
      date,
      title: '제목',
      content: '내용',
      moods: ['proud'],
    });
  });

  test('감정만 골라도 저장하고, 모두 비우면 삭제한다', async () => {
    const draft = createDiaryDraft(db, diary(date), onError);
    draft.change({ moods: ['calm'] });
    await draft.flush();
    expect(await getDiary(db, date)).toEqual(diary(date, { moods: ['calm'] }));
    draft.change({ moods: [], content: ' \n' });
    await draft.flush();
    expect(await getDiary(db, date)).toBeNull();
  });

  test('삭제한 뒤 화면을 나가도 되살아나지 않고, 다른 날의 일기는 남는다', async () => {
    await saveDiary(db, diary('2026-12-29', { title: '어제' }));
    const draft = createDiaryDraft(db, diary(date), onError);
    draft.change({ title: '지울 일기' });
    expect(await draft.remove()).toBe(true);
    await draft.flush();
    expect((await listDiaries(db, '2026-12-01', '2026-12-31')).map(headline)).toEqual(['어제']);
  });

  test('저장이나 삭제에 실패하면 알리고, 내용을 잃지 않는다', async () => {
    const draft = createDiaryDraft(db, diary(date), onError);
    const failure = jest.spyOn(db, 'runAsync').mockRejectedValue(new Error('저장 공간 부족'));
    draft.change({ title: '소중한 글' });
    expect(await draft.flush()).toBe(false);
    expect(await draft.remove()).toBe(false);
    expect(onError).toHaveBeenCalledTimes(2);
    failure.mockRestore();
    expect(await draft.flush()).toBe(true);
    expect(await getDiary(db, date)).toEqual(diary(date, { title: '소중한 글' }));
  });
});
