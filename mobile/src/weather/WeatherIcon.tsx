import { SymbolView } from 'expo-symbols';

import { useColors } from '../theme';
import { describe, type Condition } from './weather';

export function WeatherIcon(props: { condition: Condition; hour?: number; size: number }) {
  const colors = useColors();
  const look = describe(props.condition, props.hour);
  if (!look) return null;
  return (
    <SymbolView
      name={look.icon}
      size={props.size}
      tintColor={colors.accent}
      accessibilityLabel={look.label}
    />
  );
}
