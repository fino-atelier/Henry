// 시간은 날짜 안에만 있을 수 있다. 그래서 "날짜 없이 시간만" 있는 값은 만들 수 없다.
export type Due = {
  date: string; // 2026-12-29
  time: string | null; // 15:00
};

const pad = (value: number) => String(value).padStart(2, '0');

// toISOString()은 세계 표준시 기준이라 한국의 오전 9시 전에는 하루 전 날짜가 나온다.
export function toDateString(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toTimeString(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toDate(date: string, time: string | null) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = (time ?? '00:00').split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute);
}

export function dayFrom(now: Date, days: number) {
  return toDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
}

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

export function formatDate(date: string, now: Date) {
  if (date === dayFrom(now, -1)) return '어제';
  if (date === dayFrom(now, 0)) return '오늘';
  if (date === dayFrom(now, 1)) return '내일';
  const value = toDate(date, null);
  const year = value.getFullYear() === now.getFullYear() ? '' : `${value.getFullYear()}년 `;
  return `${year}${value.getMonth() + 1}월 ${value.getDate()}일 (${'일월화수목금토'[value.getDay()]})`;
}

export function formatTime(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${pad(minute)}`;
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
