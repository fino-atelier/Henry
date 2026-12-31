import { formatDate, formatTime } from '../dates';
import { localTime } from './weather';

export type Warning = {
  kind: string;
  // 1 주의보, 2 경보, 3 중대경보
  level: number;
  label: string;
  // 고른 지역의 일부에만 내려졌을 때 그 구역의 이름
  zones: string[];
  // 아직 발효되지 않았을 때만 있다.
  startsAt: string | null;
  endsAt: string | null;
};

export type Warnings = {
  source: string;
  checkedAt: string | null;
  // 서버가 기상청을 한동안 확인하지 못했다.
  late: boolean;
  warnings: Warning[];
};

export function describeWarning({ zones, startsAt, endsAt }: Warning, now: Date) {
  return [
    startsAt ? `${formatMoment(startsAt, now)} 발효 예정` : '발효 중',
    endsAt && `${formatMoment(endsAt, now)} 해제 예정`,
    zones.length > 0 && zones.join(', '),
  ]
    .filter(Boolean)
    .join(' · ');
}

// 특보가 없는 것과 확인하지 못한 것을 구분해 알려준다. 덧붙일 말이 없으면 null이다.
export function warningNote(data: Warnings | undefined, failed: boolean, now: Date) {
  if (!data) return failed ? '기상특보를 확인하지 못했어요.' : null;
  if (failed || data.late) {
    return data.checkedAt
      ? `새 기상특보를 확인하지 못했어요. ${formatMoment(data.checkedAt, now)} 기준이에요.`
      : '기상특보를 확인하지 못했어요.';
  }
  return null;
}

export function formatMoment(iso: string, now: Date) {
  return `${formatDate(iso.slice(0, 10), now)} ${formatTime(localTime(iso))}`;
}
