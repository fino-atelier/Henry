import { formatDate, formatTime, toDate, toDateString, toTimeString } from '../dates';

// 하루 종일이면 시작과 끝의 시간이 모두 null이고, 아니면 둘 다 있다.
export type Period = {
  startDate: string;
  startTime: string | null;
  endDate: string;
  endTime: string | null;
};

const HOUR = 60 * 60 * 1000;

const startOf = (period: Period) => toDate(period.startDate, period.startTime);
const endOf = (period: Period) => toDate(period.endDate, period.endTime);

function timedPeriod(start: Date, end: Date): Period {
  return {
    startDate: toDateString(start),
    startTime: toTimeString(start),
    endDate: toDateString(end),
    endTime: toTimeString(end),
  };
}

// 새 일정은 1시간짜리다. 오늘이면 다음 정각에, 다른 날이면 오전 9시에 시작한다.
export function newPeriod(date: string, now: Date): Period {
  const isToday = date === toDateString(now);
  // 밤 11시가 넘으면 다음 정각이 내일이므로 오늘 밤 11시로 정한다.
  const hour = isToday ? Math.min(now.getHours() + 1, 23) : 9;
  const start = toDate(date, `${hour}:00`);
  return timedPeriod(start, new Date(start.getTime() + HOUR));
}

export function setAllDay(period: Period, allDay: boolean, now: Date): Period {
  if (allDay) return { ...period, startTime: null, endTime: null };
  const { startDate, startTime, endDate, endTime } = newPeriod(period.startDate, now);
  // 하루짜리는 1시간 일정이 되고, 여러 날이면 마지막 날짜를 지킨다.
  if (period.endDate <= endDate) return { startDate, startTime, endDate, endTime };
  return { startDate, startTime, endDate: period.endDate, endTime };
}

// 시작을 옮기면 일정의 길이가 유지되도록 끝도 함께 옮긴다.
export function moveStart(period: Period, start: Date): Period {
  if (period.startTime === null) {
    const days = Math.round((endOf(period).getTime() - startOf(period).getTime()) / (24 * HOUR));
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days);
    return { ...period, startDate: toDateString(start), endDate: toDateString(end) };
  }
  const length = endOf(period).getTime() - startOf(period).getTime();
  return timedPeriod(start, new Date(start.getTime() + length));
}

export function moveEnd(period: Period, end: Date): Period {
  return {
    ...period,
    endDate: toDateString(end),
    endTime: period.endTime === null ? null : toTimeString(end),
  };
}

export function isValid(period: Period) {
  return endOf(period) >= startOf(period);
}

// 밤 12시에 끝나는 일정은 다음 날에는 표시하지 않는다.
export function includesDate(period: Period, date: string) {
  if (date < period.startDate || date > period.endDate) return false;
  return !(period.endTime === '00:00' && date === period.endDate && date !== period.startDate);
}

export function formatPeriod(period: Period, now: Date) {
  const { startDate, startTime, endDate, endTime } = period;
  if (startTime === null || endTime === null) {
    if (startDate === endDate) return '하루 종일';
    return `${formatDate(startDate, now)} ~ ${formatDate(endDate, now)}`;
  }
  if (startDate === endDate) {
    const start = formatTime(startTime);
    return startTime === endTime ? start : `${start} ~ ${formatTime(endTime)}`;
  }
  return `${formatDate(startDate, now)} ${formatTime(startTime)} ~ ${formatDate(endDate, now)} ${formatTime(endTime)}`;
}
