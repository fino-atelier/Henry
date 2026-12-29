import { dayFrom, formatTime } from '../dates';
import { formatDue, isOverdue, toggleDate, toggleTime } from './due';

const morning = new Date(2026, 11, 29, 8, 30);
const yearEnd = new Date(2026, 11, 31, 23, 40);

describe('날짜와 시간 켜고 끄기', () => {
  const due = { date: '2026-12-30', time: '15:00' };

  test('시간을 켜면 날짜도 오늘로 켜진다', () => {
    expect(toggleTime(null, true, morning)).toEqual({ date: '2026-12-29', time: '09:00' });
  });

  test('이미 고른 날짜는 시간을 켜도 바뀌지 않는다', () => {
    const dateOnly = { date: '2026-12-30', time: null };
    expect(toggleTime(dateOnly, true, morning)).toEqual({ date: '2026-12-30', time: '09:00' });
  });

  test('밤 11시 이후에 시간을 켜도 오늘 안의 시간이 된다', () => {
    expect(toggleTime(null, true, yearEnd)).toEqual({ date: '2026-12-31', time: '23:59' });
  });

  test('날짜를 끄면 시간도 꺼진다', () => {
    expect(toggleDate(due, false, morning)).toBeNull();
  });

  test('시간을 끄면 날짜는 남는다', () => {
    expect(toggleTime(due, false, morning)).toEqual({ date: '2026-12-30', time: null });
  });
});

describe('표시', () => {
  test('해가 바뀌어도 내일을 계산한다', () => {
    expect(dayFrom(yearEnd, 1)).toBe('2027-01-01');
  });

  test.each([
    [{ date: '2026-12-28', time: null }, '어제'],
    [{ date: '2026-12-29', time: null }, '오늘'],
    [{ date: '2026-12-30', time: '00:05' }, '내일 오전 12:05'],
    [{ date: '2026-12-31', time: null }, '12월 31일 (목)'],
    [{ date: '2027-01-03', time: '15:00' }, '2027년 1월 3일 (일) 오후 3:00'],
  ])('%j → %s', (due, expected) => {
    expect(formatDue(due, morning)).toBe(expected);
  });

  test('낮 12시는 오후다', () => {
    expect(formatTime('12:00')).toBe('오후 12:00');
  });
});

describe('기한이 지났는지', () => {
  test.each([
    ['어제', { date: '2026-12-28', time: null }, true],
    ['오늘, 시간 없음', { date: '2026-12-29', time: null }, false],
    ['오늘, 1분 전', { date: '2026-12-29', time: '08:29' }, true],
    ['오늘, 1분 뒤', { date: '2026-12-29', time: '08:31' }, false],
    ['내일, 이른 시간', { date: '2026-12-30', time: '00:00' }, false],
  ])('%s', (_, due, expected) => {
    expect(isOverdue(due, morning)).toBe(expected);
  });
});
