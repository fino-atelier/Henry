import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from '../database';
import { toDate } from '../dates';
import { openTestDatabase } from '../testing/openTestDatabase';
import {
  goToMonth,
  monthsBetween,
  monthWeeks,
  moveMonth,
  visibleRange,
} from '../calendar/calendar';
import {
  formatPeriod,
  includesDate,
  isValid,
  moveEnd,
  moveStart,
  newPeriod,
  setAllDay,
  type Period,
} from './period';
import { addSchedule, listSchedules, removeSchedule, updateSchedule } from './schedules';

const now = new Date(2026, 11, 29, 14, 20);

// '2026-12-29 15:00' 또는 '2026-12-29'(하루 종일)로 기간을 짧게 쓴다.
function period(start: string, end = start): Period {
  const [startDate, startTime = null] = start.split(' ');
  const [endDate, endTime = null] = end.split(' ');
  return { startDate, startTime, endDate, endTime };
}

describe('달력', () => {
  test('일요일부터 시작하고 앞뒤 달의 날짜로 채운다', () => {
    const weeks = monthWeeks('2026-12-29');
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toBe('2026-11-29');
    expect(weeks[4][6]).toBe('2027-01-02');
  });

  test('4주짜리 달과 6주짜리 달도 빠짐없이 보여 준다', () => {
    expect(monthWeeks('2026-02-10')).toHaveLength(4);
    expect(monthWeeks('2026-08-10').flat()).toContain('2026-08-31');
    expect(monthWeeks('2026-08-10')).toHaveLength(6);
  });

  test('옆으로 넘길 때 보이는 앞뒤 달의 날짜까지 읽는다', () => {
    expect(visibleRange('2026-12-29')).toEqual({ from: '2026-11-01', to: '2027-02-06' });
    // 31일에서 짧은 달로 넘어갈 때도 달을 건너뛰지 않는다.
    expect(visibleRange('2027-01-31')).toEqual({ from: '2026-11-29', to: '2027-03-06' });
  });

  test('넘겨 볼 수 있는 달은 마지막 날짜가 있는 달에서 끝난다', () => {
    expect(monthsBetween(2026, 2027)).toHaveLength(24);
    expect(monthsBetween(2026, 2027, '2027-01-01').at(-1)).toBe('2027-01-01');
    expect(monthsBetween(2026, 2026, '2026-12-29').at(-1)).toBe('2026-12-01');
  });

  test('달을 넘기면 1일, 이번 달로 돌아오면 오늘을 고른다', () => {
    expect(moveMonth('2026-12-31', 1, '2026-12-29')).toBe('2027-01-01');
    expect(moveMonth('2027-03-31', -1, '2026-12-29')).toBe('2027-02-01');
    expect(moveMonth('2027-01-01', -1, '2026-12-29')).toBe('2026-12-29');
  });

  test('연도와 월을 골라 이동하고, 같은 달을 고르면 날짜를 유지한다', () => {
    expect(goToMonth('2026-12-31', 2028, 2, '2026-12-29')).toBe('2028-02-01');
    expect(goToMonth('2026-12-31', 2025, 11, '2026-12-29')).toBe('2025-11-01');
    expect(goToMonth('2028-02-01', 2026, 12, '2026-12-29')).toBe('2026-12-29');
    expect(goToMonth('2026-12-31', 2026, 12, '2026-12-29')).toBe('2026-12-31');
  });
});

describe('기간', () => {
  test('새 일정은 오늘이면 다음 정각, 다른 날이면 오전 9시부터 1시간이다', () => {
    expect(newPeriod('2026-12-29', now)).toEqual(period('2026-12-29 15:00', '2026-12-29 16:00'));
    expect(newPeriod('2026-12-31', now)).toEqual(period('2026-12-31 09:00', '2026-12-31 10:00'));
  });

  test('밤 11시가 넘어도 고른 날에 시작한다', () => {
    const night = new Date(2026, 11, 31, 23, 40);
    expect(newPeriod('2026-12-31', night)).toEqual(period('2026-12-31 23:00', '2027-01-01 00:00'));
  });

  test('하루 종일을 켜면 시간이 없어지고, 끄면 다시 생긴다', () => {
    const allDay = setAllDay(period('2026-12-31 10:00', '2026-12-31 11:00'), true, now);
    expect(allDay).toEqual(period('2026-12-31'));
    expect(setAllDay(allDay, false, now)).toEqual(period('2026-12-31 09:00', '2026-12-31 10:00'));
    expect(setAllDay(period('2026-12-31', '2027-01-02'), false, now)).toEqual(
      period('2026-12-31 09:00', '2027-01-02 10:00')
    );
  });

  test('시작을 옮기면 길이를 유지한다', () => {
    expect(
      moveStart(period('2026-12-29 22:00', '2026-12-29 23:30'), toDate('2026-12-31', '23:00'))
    ).toEqual(period('2026-12-31 23:00', '2027-01-01 00:30'));
    expect(moveStart(period('2026-12-29', '2026-12-31'), toDate('2027-01-05', null))).toEqual(
      period('2027-01-05', '2027-01-07')
    );
  });

  test('종료가 시작보다 빠르면 저장할 수 없다', () => {
    const start = period('2026-12-29 15:00', '2026-12-29 16:00');
    expect(isValid(moveEnd(start, toDate('2026-12-29', '14:59')))).toBe(false);
    expect(isValid(moveEnd(start, toDate('2026-12-29', '15:00')))).toBe(true);
    expect(isValid(period('2026-12-29', '2026-12-28'))).toBe(false);
  });

  test('여러 날 일정은 매일 나오고, 밤 12시에 끝나면 다음 날에는 나오지 않는다', () => {
    const trip = period('2026-12-30', '2027-01-01');
    expect(includesDate(trip, '2026-12-29')).toBe(false);
    expect(includesDate(trip, '2026-12-31')).toBe(true);
    expect(includesDate(trip, '2027-01-01')).toBe(true);
    const party = period('2026-12-31 22:00', '2027-01-01 00:00');
    expect(includesDate(party, '2026-12-31')).toBe(true);
    expect(includesDate(party, '2027-01-01')).toBe(false);
  });

  test.each([
    [period('2026-12-29'), '하루 종일'],
    [period('2026-12-29', '2026-12-31'), '오늘 ~ 12월 31일 (목)'],
    [period('2026-12-29 11:00', '2026-12-29 12:30'), '오전 11:00 ~ 오후 12:30'],
    [period('2026-12-29 11:00', '2026-12-29 11:00'), '오전 11:00'],
    [period('2026-12-29 23:00', '2026-12-30 01:00'), '오늘 오후 11:00 ~ 내일 오전 1:00'],
  ])('%j → %s', (value, expected) => {
    expect(formatPeriod(value, now)).toBe(expected);
  });
});

describe('저장', () => {
  let db: SQLiteDatabase;

  beforeEach(async () => {
    db = openTestDatabase();
    await migrate(db);
  });

  const titles = async (from: string, to = from) =>
    (await listSchedules(db, from, to)).map((schedule) => schedule.title);

  test('범위와 겹치는 일정만, 하루 종일 → 시간 순서로 읽는다', async () => {
    await addSchedule(db, '오후', period('2026-12-29 15:00', '2026-12-29 16:00'));
    await addSchedule(db, '오전', period('2026-12-29 09:00', '2026-12-29 10:00'));
    await addSchedule(db, '종일', period('2026-12-29'));
    await addSchedule(db, '긴 여행', period('2026-11-01', '2027-02-01'));
    await addSchedule(db, '모레', period('2026-12-31'));
    expect(await titles('2026-12-29')).toEqual(['긴 여행', '종일', '오전', '오후']);
  });

  test('고른 일정만 고치고 삭제한다', async () => {
    await addSchedule(db, ' 치과 ', period('2026-12-29'));
    await addSchedule(db, "'); DROP TABLE schedules;--", period('2026-12-29'));
    const changed = period('2026-12-30 09:00', '2026-12-30 10:00');
    await updateSchedule(db, 1, '치과 예약', changed);
    expect(await listSchedules(db, '2026-12-30', '2026-12-30')).toEqual([
      { id: 1, title: '치과 예약', period: changed },
    ]);
    await removeSchedule(db, 1);
    expect(await titles('2026-12-01', '2026-12-31')).toEqual(["'); DROP TABLE schedules;--"]);
  });
});
