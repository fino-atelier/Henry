import type { SymbolViewProps } from 'expo-symbols';

import type { Region } from './region';

type Sky = 'clear' | 'cloudy' | 'overcast';
type Precipitation = 'none' | 'rain' | 'sleet' | 'snow' | 'shower';

// 기상청이 관측하지 못한 값은 null로 온다.
export type Condition = { sky: Sky | null; precipitation: Precipitation | null };

export type Weather = {
  region: Region;
  source: string;
  current: Condition & {
    observedAt: string;
    temperature: number | null;
    humidity: number | null;
    windSpeed: number | null;
    rainfall: number | null;
  };
  hours: (Condition & {
    time: string;
    temperature: number | null;
    precipitationChance: number | null;
  })[];
  days: (Condition & {
    date: string;
    low: number | null;
    high: number | null;
    precipitationChance: number | null;
  })[];
};

type Look = { label: string; icon: SymbolViewProps['name'] };

const PRECIPITATION: Record<Exclude<Precipitation, 'none'>, Look> = {
  rain: { label: '비', icon: { ios: 'cloud.rain', android: 'rainy' } },
  sleet: { label: '비 또는 눈', icon: { ios: 'cloud.sleet', android: 'rainy_snow' } },
  snow: { label: '눈', icon: { ios: 'cloud.snow', android: 'weather_snowy' } },
  shower: { label: '소나기', icon: { ios: 'cloud.heavyrain', android: 'rainy' } },
};

const DAY: Record<Sky, Look> = {
  clear: { label: '맑음', icon: { ios: 'sun.max', android: 'sunny' } },
  cloudy: { label: '구름 많음', icon: { ios: 'cloud.sun', android: 'partly_cloudy_day' } },
  overcast: { label: '흐림', icon: { ios: 'cloud', android: 'cloud' } },
};

const NIGHT: Record<Sky, Look> = {
  ...DAY,
  clear: { label: '맑음', icon: { ios: 'moon.stars', android: 'bedtime' } },
  cloudy: { label: '구름 많음', icon: { ios: 'cloud.moon', android: 'partly_cloudy_night' } },
};

// 비나 눈이 오면 하늘 상태보다 먼저 보여준다. 둘 다 모르면 null이다.
export function describe({ sky, precipitation }: Condition, hour = 12): Look | null {
  if (precipitation && precipitation !== 'none') return PRECIPITATION[precipitation];
  if (!sky) return null;
  return (hour >= 6 && hour < 18 ? DAY : NIGHT)[sky];
}

// '2026-12-30T16:00:00+09:00'에서 그 지역의 시각을 꺼낸다. 휴대폰의 시간대와 관계없이 같다.
export const localTime = (iso: string) => iso.slice(11, 16);
export const localHour = (iso: string) => Number(iso.slice(11, 13));

export function formatDegrees(value: number | null) {
  // -0.4를 반올림하면 '-0'이 되므로 0을 더해 '0'으로 만든다.
  return value === null ? '-' : `${Math.round(value) + 0}°`;
}
