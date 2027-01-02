import { View } from 'react-native';

import { Button } from '../Button';
import { hapticSelection } from '../haptics';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import { useLargeText } from '../useLargeText';
import { MAX_MOODS, MOODS, toggleMood, type MoodId } from './moods';

type Props = { moods: MoodId[]; onChange: (moods: MoodId[]) => void };

export function MoodPicker({ moods, onChange }: Props) {
  const styles = useStyles();
  const large = useLargeText();
  return (
    <View style={styles.grid}>
      {MOODS.map(({ id, emoji, label }) => {
        const selected = moods.includes(id);
        const disabled = !selected && moods.length >= MAX_MOODS;
        return (
          <Button
            key={id}
            style={[
              styles.mood,
              large && styles.moodLarge,
              selected && styles.selected,
              disabled && styles.disabled,
            ]}
            onPress={() => {
              hapticSelection();
              onChange(toggleMood(moods, id));
            }}
            disabled={disabled}
            accessibilityRole="checkbox"
            accessibilityLabel={label}
            accessibilityState={{ checked: selected, disabled }}
          >
            <Text style={styles.emoji} maxFontSizeMultiplier={1.8}>
              {emoji}
            </Text>
            <Text
              style={[styles.label, selected && styles.labelSelected]}
              maxFontSizeMultiplier={1.8}
            >
              {label}
            </Text>
          </Button>
        );
      })}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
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
  moodLarge: { width: '50%' },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  disabled: { opacity: 0.35 },
  emoji: { fontSize: 24 },
  label: { ...type.footnote, color: colors.textSecondary },
  labelSelected: { fontWeight: '600', color: colors.onAccentSoft },
}));
