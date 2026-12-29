import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from '../database';
import { openTestDatabase } from '../testing/openTestDatabase';
import { createMemoDraft } from './memoDraft';
import { addMemo, getMemo, joinBody, listMemos, splitBody, summarize } from './memos';

let db: SQLiteDatabase;

beforeEach(async () => {
  db = openTestDatabase();
  await migrate(db);
});

const bodies = async (search?: string) => (await listMemos(db, search)).map((memo) => memo.body);

describe('목록과 검색', () => {
  test('최근에 고친 메모가 먼저 나온다', async () => {
    await addMemo(db, '새 메모', new Date(2000));
    await addMemo(db, '옛 메모', new Date(1000));
    expect(await bodies()).toEqual(['새 메모', '옛 메모']);
  });

  test('본문의 단어로 찾고, 단어가 여럿이면 모두 있는 메모만 찾는다', async () => {
    await addMemo(db, '장보기\n우유와 달걀', new Date(1000));
    await addMemo(db, '우유 유통기한', new Date(2000));
    expect(await bodies('우유')).toHaveLength(2);
    expect(await bodies(' 달걀  우유 ')).toEqual(['장보기\n우유와 달걀']);
    expect(await bodies('커피')).toEqual([]);
  });

  test('특수문자와 SQL처럼 생긴 검색어도 글자 그대로 찾는다', async () => {
    await addMemo(db, '할인 50%', new Date(1000));
    await addMemo(db, '방 번호 502', new Date(2000));
    expect(await bodies('50%')).toEqual(['할인 50%']);
    expect(await bodies('_')).toEqual([]);
    expect(await bodies('\\')).toEqual([]);
    expect(await bodies("' OR '1'='1")).toEqual([]);
  });
});

test('빈 줄을 건너뛴 첫 줄이 제목, 다음 줄이 미리보기다', () => {
  expect(summarize('\n  장보기 \n\n우유\n달걀')).toEqual({ title: '장보기', preview: '우유' });
  expect(summarize('한 줄')).toEqual({ title: '한 줄', preview: '' });
});

test('제목과 내용으로 나눴다가 합쳐도 글이 바뀌지 않는다', () => {
  expect(splitBody('장보기\n우유\n\n달걀')).toEqual({ title: '장보기', content: '우유\n\n달걀' });
  for (const body of ['', '제목만', '제목\n내용', '제목\n\n내용\n', '\n제목 없는 내용']) {
    const { title, content } = splitBody(body);
    expect(joinBody(title, content)).toBe(body);
  }
});

describe('자동 저장', () => {
  const onError = jest.fn();
  beforeEach(() => onError.mockClear());

  test('새 메모를 연달아 저장해도 하나만 생긴다', async () => {
    const draft = createMemoDraft(db, null, onError);
    draft.change('안');
    draft.flush();
    draft.change('안녕');
    await draft.flush();
    expect(await bodies()).toEqual(['안녕']);
  });

  test('입력이 멈추면 저장한다', async () => {
    jest.useFakeTimers();
    try {
      createMemoDraft(db, null, onError).change('잠시 멈춤');
      await jest.advanceTimersByTimeAsync(499);
      expect(await bodies()).toEqual([]);
      await jest.advanceTimersByTimeAsync(1);
      expect(await bodies()).toEqual(['잠시 멈춤']);
    } finally {
      jest.useRealTimers();
    }
  });

  test('고치지 않고 닫으면 수정한 시각이 그대로다', async () => {
    const id = await addMemo(db, '그대로', new Date(1000));
    await createMemoDraft(db, await getMemo(db, id), onError).flush();
    expect((await getMemo(db, id))?.updatedAt).toEqual(new Date(1000));
  });

  test('빈 메모는 만들지 않고, 내용을 모두 지운 메모는 삭제한다', async () => {
    const empty = createMemoDraft(db, null, onError);
    empty.change('  \n');
    await empty.flush();
    expect(await bodies()).toEqual([]);

    const id = await addMemo(db, '지울 내용', new Date(1000));
    const draft = createMemoDraft(db, await getMemo(db, id), onError);
    draft.change('');
    await draft.flush();
    expect(await bodies()).toEqual([]);
  });

  test('삭제한 뒤 화면을 나가도 되살아나지 않고, 다른 메모는 남는다', async () => {
    await addMemo(db, '남길 메모', new Date(1000));
    const id = await addMemo(db, '지울 메모', new Date(2000));
    const draft = createMemoDraft(db, await getMemo(db, id), onError);
    draft.change('지우기 직전에 고침');
    expect(await draft.remove()).toBe(true);
    await draft.flush();
    expect(await bodies()).toEqual(['남길 메모']);
  });

  test('저장이나 삭제에 실패하면 알리고, 내용을 잃지 않는다', async () => {
    const id = await addMemo(db, '원래 내용', new Date(1000));
    const draft = createMemoDraft(db, await getMemo(db, id), onError);
    const failure = jest.spyOn(db, 'runAsync').mockRejectedValue(new Error('저장 공간 부족'));
    draft.change('고친 내용');
    expect(await draft.flush()).toBe(false);
    expect(await draft.remove()).toBe(false);
    expect(onError).toHaveBeenCalledTimes(2);

    failure.mockRestore();
    expect(await draft.flush()).toBe(true);
    expect(await bodies()).toEqual(['고친 내용']);
  });
});
