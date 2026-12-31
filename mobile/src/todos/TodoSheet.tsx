import { useState } from 'react';
import { Keyboard } from 'react-native';

import { formatDate, formatTime, toDate, toDateString, toTimeString } from '../dates';
import { Picker, ToggleRow } from '../DateTimeFields';
import { Sheet, SheetInput } from '../Sheet';
import { toggleDate, toggleTime, type Due } from './due';

type Props = {
  // 제목을 넘기면 할 일 전체를 고치고, 넘기지 않으면 마감일만 고른다.
  initialTitle?: string;
  initialDue: Due | null;
  onCancel: () => void;
  onDone: (due: Due | null, title: string) => void;
};

export function TodoSheet({ initialTitle, initialDue, onCancel, onDone }: Props) {
  const editsTitle = initialTitle !== undefined;
  // 마감일만 고르러 들어왔을 때는 날짜를 켠 상태로 시작한다.
  const [start] = useState(() => ({
    title: initialTitle ?? '',
    due: editsTitle ? initialDue : toggleDate(initialDue, true, new Date()),
  }));
  const [title, setTitle] = useState(start.title);
  const [due, setDue] = useState<Due | null>(start.due);
  const now = new Date();
  const changed =
    title !== start.title || due?.date !== start.due?.date || due?.time !== start.due?.time;
  const canFinish = !editsTitle || title.trim() !== '';

  // 키보드가 선택기를 가리지 않게 닫고 나서 바꾼다.
  function changeDue(next: Due | null) {
    Keyboard.dismiss();
    setDue(next);
  }

  return (
    <Sheet
      title={editsTitle ? '할 일 수정' : '마감일'}
      canFinish={canFinish}
      changed={changed}
      onCancel={onCancel}
      onDone={() => onDone(due, title)}
    >
      {editsTitle && (
        <SheetInput
          value={title}
          onChangeText={setTitle}
          placeholder="할 일을 입력하세요"
          accessibilityLabel="할 일 제목"
        />
      )}
      <ToggleRow
        label="날짜"
        value={due && formatDate(due.date, now)}
        on={due !== null}
        onToggle={(on) => changeDue(toggleDate(due, on, new Date()))}
      />
      {due && (
        <Picker
          mode="date"
          value={toDate(due.date, due.time)}
          onPick={(picked) => setDue({ ...due, date: toDateString(picked) })}
        />
      )}
      <ToggleRow
        label="시간"
        value={due?.time ? formatTime(due.time) : null}
        on={Boolean(due?.time)}
        onToggle={(on) => changeDue(toggleTime(due, on, new Date()))}
      />
      {due?.time && (
        <Picker
          mode="time"
          value={toDate(due.date, due.time)}
          onPick={(picked) => setDue({ ...due, time: toTimeString(picked) })}
        />
      )}
    </Sheet>
  );
}
