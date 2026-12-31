import { SymbolView } from 'expo-symbols';

import { ACCENT } from '../colors';
import { describe, type Condition } from './weather';

export function WeatherIcon(props: { condition: Condition; hour?: number; size: number }) {
  const look = describe(props.condition, props.hour);
  if (!look) return null;
  return (
    <SymbolView
      name={look.icon}
      size={props.size}
      tintColor={ACCENT}
      accessibilityLabel={look.label}
    />
  );
}
