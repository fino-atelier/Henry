import type { SQLiteDatabase } from 'expo-sqlite';

import { isEmpty, removeDiary, saveDiary, type Diary } from './diaries';

const SAVE_DELAY = 500;

// 편집 중인 일기를 자동으로 저장한다. 글자마다 저장하지 않고 입력이 잠시 멈추면 저장한다.
// 감정과 글을 모두 비운 일기는 남기지 않고 삭제한다.
export function createDiaryDraft(db: SQLiteDatabase, initial: Diary, onError: () => void) {
  let diary = initial;
  let saved = initial;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // 저장을 한 줄로 세운다. 동시에 저장하면 이전 내용이 나중에 저장될 수 있다.
  let queue = Promise.resolve(true);

  async function write() {
    if (diary === saved) return;
    const next = diary;
    if (isEmpty(next)) await removeDiary(db, next.date);
    else await saveDiary(db, next);
    saved = next;
  }

  // 기다리지 않고 지금 저장한다. 성공하면 true를 돌려준다.
  function flush() {
    clearTimeout(timer);
    queue = queue.then(write).then(
      () => true,
      () => {
        onError();
        return false;
      }
    );
    return queue;
  }

  function change(part: Partial<Omit<Diary, 'date'>>) {
    diary = { ...diary, ...part };
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DELAY);
  }

  async function remove() {
    const previous = diary;
    diary = { date: diary.date, title: '', content: '', moods: [] };
    const removed = await flush();
    // 삭제하지 못했으면 다음 저장에서 지워지지 않도록 내용을 되돌린다.
    if (!removed) diary = previous;
    return removed;
  }

  return { change, flush, remove };
}
