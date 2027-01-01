import { StyleSheet, View } from 'react-native';

import { Button } from '../Button';
import { ACCENT, ACCENT_DARK } from '../colors';
import { hapticSelection } from '../haptics';
import { Text } from '../Text';
import { type } from '../typography';
import { MAX_MOODS, MOODS, toggleMood, type MoodId } from './moods';

type Props = { moods: MoodId[]; onChange: (moods: MoodId[]) => void };

export function MoodPicker({ moods, onChange }: Props) {
  return (
    <View style={styles.grid}>
      {MOODS.map(({ id, emoji, label }) => {
        const selected = moods.includes(id);
        const disabled = !selected && moods.length >= MAX_MOODS;
        return (
          <Button
            key={id}
            style={[styles.mood, selected && styles.selected, disabled && styles.disabled]}
            onPress={() => {
              hapticSelection();
              onChange(toggleMood(moods, id));
            }}
            disabled={disabled}
            accessibilityRole="checkbox"
            accessibilityLabel={label}
            accessibilityState={{ checked: selected, disabled }}
          >
            <Text style={styles.emoji}>{emoji}</Text>
            <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
          </Button>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  mood: {
    width: '25%',
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: 12,
  },
  selected: { borderColor: ACCENT, backgroundColor: '#fff1ea' },
  disabled: { opacity: 0.35 },
  emoji: { fontSize: 24 },
  label: { ...type.footnote, color: '#475467' },
  labelSelected: { fontWeight: '600', color: ACCENT_DARK },
});
