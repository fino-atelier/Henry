import type { SQLiteDatabase } from 'expo-sqlite';

import { addMemo, removeMemo, updateMemo, type Memo } from './memos';

const SAVE_DELAY = 500;

export type MemoDraft = ReturnType<typeof createMemoDraft>;

// 편집 중인 메모를 자동으로 저장한다. 글자마다 저장하지 않고 입력이 잠시 멈추면 저장한다.
// 내용을 모두 지운 메모는 목록에 남기지 않고 삭제한다.
export function createMemoDraft(db: SQLiteDatabase, memo: Memo | null, onError: () => void) {
  let id = memo?.id ?? null;
  let body = memo?.body ?? '';
  let savedBody = body;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // 저장을 한 줄로 세운다. 동시에 저장하면 새 메모가 두 개 생길 수 있다.
  let queue = Promise.resolve(true);

  async function write() {
    if (body === savedBody) return;
    const next = body;
    if (next.trim() === '') {
      if (id !== null) await removeMemo(db, id);
      id = null;
    } else if (id === null) {
      id = await addMemo(db, next, new Date());
    } else {
      await updateMemo(db, id, next, new Date());
    }
    savedBody = next;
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

  function change(next: string) {
    body = next;
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DELAY);
  }

  async function remove() {
    const previous = body;
    body = '';
    const removed = await flush();
    // 삭제하지 못했으면 다음 저장에서 지워지지 않도록 내용을 되돌린다.
    if (!removed) body = previous;
    return removed;
  }

  return { change, flush, remove };
}
