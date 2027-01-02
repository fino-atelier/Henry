import { useRouter } from 'expo-router';

import { Button } from '../Button';
import { Text } from '../Text';
import { themedStyles } from '../theme';
import { type } from '../typography';
import { fullName, type Region } from './region';
import type { Weather } from './weather';

type Props = {
  region: Region | null | undefined;
  weather: Weather | undefined;
  failed: boolean;
  onRetry: () => void;
};

// 날씨를 보여줄 수 없는 이유와 할 수 있는 일을 알려준다. 잘 받았으면 아무것도 보이지 않는다.
export function WeatherStatus({ region, weather, failed, onRetry }: Props) {
  const styles = useStyles();
  const router = useRouter();

  if (region === undefined) return null;
  if (region === null) {
    return (
      <>
        <Text style={styles.message}>어느 지역의 날씨를 알려드릴까요?</Text>
        <ActionButton label="지역 선택" onPress={() => router.navigate('/region')} />
      </>
    );
  }
  if (failed) {
    return (
      <>
        <Text style={styles.message}>
          {weather ? '새 날씨를 받지 못해 이전 날씨를 보여드려요.' : '날씨를 받지 못했어요.'}
        </Text>
        <ActionButton label="다시 시도" onPress={onRetry} />
      </>
    );
  }
  if (weather) return null;
  return <Text style={styles.message}>{fullName(region)}의 날씨를 불러오고 있어요.</Text>;
}

function ActionButton({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Button style={styles.button} onPress={onPress} accessibilityRole="button">
      <Text style={styles.buttonText}>{label}</Text>
    </Button>
  );
}

const useStyles = themedStyles((colors) => ({
  message: {
    marginTop: 16,
    textAlign: 'center',
    ...type.callout,
    lineHeight: 24,
    color: colors.textTertiary,
  },
  button: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.accentFill,
  },
  buttonText: { ...type.callout, fontWeight: '600', color: colors.onAccent },
}));
