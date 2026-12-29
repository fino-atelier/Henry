import { dayFrom, toDate, toDateString } from '../dates';

// 그 달이 들어가는 달력의 날짜를 일요일부터 한 주씩 묶는다. 앞뒤 달의 날짜로 빈칸을 채운다.
export function monthWeeks(date: string) {
  const first = toDate(`${date.slice(0, 7)}-01`, null);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const weekCount = Math.ceil((first.getDay() + daysInMonth) / 7);
  return Array.from({ length: weekCount }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => dayFrom(first, week * 7 + day - first.getDay()))
  );
}

// 달을 넘기면 1일을 고른다. 이번 달로 돌아오면 오늘을 고른다.
export function moveMonth(date: string, months: number, today: string) {
  const current = toDate(date, null);
  const first = toDateString(new Date(current.getFullYear(), current.getMonth() + months, 1));
  return first.slice(0, 7) === today.slice(0, 7) ? today : first;
}

// 연도와 월을 직접 골랐을 때. 보고 있던 달을 다시 고르면 고른 날짜를 그대로 둔다.
export function goToMonth(date: string, year: number, month: number, today: string) {
  const [currentYear, currentMonth] = date.split('-').map(Number);
  const months = (year - currentYear) * 12 + month - currentMonth;
  return months === 0 ? date : moveMonth(date, months, today);
}

// 연도 바퀴에 나올 연도. 올해의 앞뒤 100년이다.
export function yearsAround(thisYear: number) {
  return Array.from({ length: 201 }, (_, index) => thisYear - 100 + index);
}

export function formatMonth(date: string) {
  const [year, month] = date.split('-').map(Number);
  return `${year}년 ${month}월`;
}
