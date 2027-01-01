import { dayFrom, toDate, toDateString } from '../dates';

// 그 달의 달력이 몇 줄인지
export function weekCount(date: string) {
  const [year, month] = date.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  return Math.ceil((new Date(year, month - 1, 1).getDay() + daysInMonth) / 7);
}

// 그 달이 들어가는 달력의 날짜를 일요일부터 한 주씩 묶는다. 앞뒤 달의 날짜로 빈칸을 채운다.
export function monthWeeks(date: string) {
  const first = toDate(`${date.slice(0, 7)}-01`, null);
  return Array.from({ length: weekCount(date) }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => dayFrom(first, week * 7 + day - first.getDay()))
  );
}

// 옆으로 넘기는 동안 앞뒤 달도 보이므로, 세 달의 달력에 나오는 첫날과 마지막 날을 구한다.
export function visibleRange(date: string) {
  const [year, month] = date.split('-').map(Number);
  const days = (step: number) =>
    monthWeeks(toDateString(new Date(year, month - 1 + step, 1))).flat();
  return { from: days(-1)[0], to: days(1).at(-1)! };
}

// 두 연도 사이의 모든 달의 1일. lastDate가 있으면 그 달까지만이다.
export function monthsBetween(firstYear: number, lastYear: number, lastDate?: string) {
  const months = Array.from({ length: (lastYear - firstYear + 1) * 12 }, (_, index) =>
    toDateString(new Date(firstYear, index, 1))
  );
  return lastDate === undefined ? months : months.filter((month) => month <= lastDate);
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

// 달력은 올해의 앞뒤 100년까지 볼 수 있다.
export const YEARS_AROUND = 100;

export function formatMonth(date: string) {
  const [year, month] = date.split('-').map(Number);
  return `${year}년 ${month}월`;
}
