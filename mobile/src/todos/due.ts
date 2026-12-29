import { dayFrom, formatDate, formatTime, pad, toTimeString } from '../dates';

// 시간은 날짜 안에만 있을 수 있다. 그래서 "날짜 없이 시간만" 있는 값은 만들 수 없다.
export type Due = {
  date: string; // 2026-12-29
  time: string | null; // 15:00
};

// 날짜를 끄면 시간도 함께 꺼진다.
export function toggleDate(due: Due | null, on: boolean, now: Date): Due | null {
  if (!on) return null;
  return due ?? { date: dayFrom(now, 0), time: null };
}

// 시간을 켜면 날짜도 함께 켜진다. 날짜가 없었다면 오늘로 정한다.
export function toggleTime(due: Due | null, on: boolean, now: Date): Due | null {
  if (!on) return due && { ...due, time: null };
  const nextHour = now.getHours() + 1;
  return {
    date: due?.date ?? dayFrom(now, 0),
    time: due?.time ?? (nextHour < 24 ? `${pad(nextHour)}:00` : '23:59'),
  };
}

export function formatDue(due: Due, now: Date) {
  const date = formatDate(due.date, now);
  return due.time ? `${date} ${formatTime(due.time)}` : date;
}

export function isOverdue(due: Due, now: Date) {
  const today = dayFrom(now, 0);
  if (due.date !== today) return due.date < today;
  return due.time !== null && due.time < toTimeString(now);
}
