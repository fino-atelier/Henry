import { createServerData } from '../useServerData';
import type { Warnings } from './warnings';
import type { Weather } from './weather';

const useWeatherData = createServerData<Weather>();
const useWarningsData = createServerData<Warnings>();

export function useWeather(regionId: string | undefined, now: Date) {
  return useWeatherData(regionId && `/v1/weather/${encodeURIComponent(regionId)}`, now);
}

export function useWarnings(regionId: string | undefined, now: Date) {
  return useWarningsData(regionId && `/v1/warnings/${encodeURIComponent(regionId)}`, now);
}
