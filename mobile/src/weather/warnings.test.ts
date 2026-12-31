import { describeWarning, warningNote, type Warning, type Warnings } from './warnings';

const now = new Date(2026, 11, 31, 15, 0);
const warning: Warning = {
  kind: 'cold_wave',
  level: 1,
  label: '한파주의보',
  zones: [],
  startsAt: null,
  endsAt: null,
};
const checked: Warnings = {
  source: '기상청',
  checkedAt: '2026-12-31T14:59:10+09:00',
  late: false,
  warnings: [],
};

test('발효 중인지, 언제 발효되고 해제되는지 알려준다', () => {
  expect(describeWarning(warning, now)).toBe('발효 중');
  expect(describeWarning({ ...warning, startsAt: '2026-12-31T21:00:00+09:00' }, now)).toBe(
    '오늘 오후 9:00 발효 예정'
  );
  expect(
    describeWarning(
      { ...warning, endsAt: '2027-01-01T09:00:00+09:00', zones: ['강릉산지', '강릉평지'] },
      now
    )
  ).toBe('발효 중 · 내일 오전 9:00 해제 예정 · 강릉산지, 강릉평지');
});

test('확인하지 못했으면 특보가 없다고 하지 않는다', () => {
  expect(warningNote(undefined, false, now)).toBeNull();
  expect(warningNote(undefined, true, now)).toContain('확인하지 못했어요');
  expect(warningNote(checked, false, now)).toBeNull();
  expect(warningNote(checked, true, now)).toContain('오늘 오후 2:59 기준');
  expect(warningNote({ ...checked, late: true }, false, now)).toContain('오늘 오후 2:59 기준');
  expect(warningNote({ ...checked, late: true, checkedAt: null }, false, now)).toBe(
    '기상특보를 확인하지 못했어요.'
  );
});
