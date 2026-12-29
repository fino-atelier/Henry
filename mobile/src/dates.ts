// 날짜는 '2026-12-29', 시간은 '15:00' 형태의 글자로 다룬다. 글자 순서가 곧 시간 순서다.
export const pad = (value: number) => String(value).padStart(2, '0');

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
