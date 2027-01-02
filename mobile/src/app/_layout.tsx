import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { DATABASE_NAME, migrate } from '../database';
import { PushProvider } from '../notifications/PushProvider';
import { PrivacyCover } from '../PrivacyCover';
import { useColors, useIsDark } from '../theme';

// 일기나 일정이 저장되면 목록이 알 수 있도록 데이터베이스의 변경 알림을 켠다.
const databaseOptions = { enableChangeListener: true };

export default function RootLayout() {
  const colors = useColors();
  const isDark = useIsDark();
  const base = isDark ? DarkTheme : DefaultTheme;
  // 화면을 넘길 때 뒤에 비치는 바탕과 하단 바도 같은 색을 쓰게 한다.
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.separator,
    },
  };

  return (
    <ThemeProvider value={theme}>
      <KeyboardProvider>
        <SQLiteProvider databaseName={DATABASE_NAME} options={databaseOptions} onInit={migrate}>
          <PushProvider>
            <Stack
              screenOptions={{
                contentStyle: { backgroundColor: colors.background },
                headerTintColor: colors.accent,
                headerTitleStyle: { color: colors.text },
                headerBackButtonDisplayMode: 'minimal',
                // iOS 26의 상단 바는 기본이 투명해서 내용이 그 아래로 들어가 가려진다.
                headerTransparent: false,
                headerStyle: { backgroundColor: colors.background },
                headerShadowVisible: false,
                scrollEdgeEffects: { top: 'hidden' },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="diary/[date]" options={{ title: '일기' }} />
              <Stack.Screen name="weather" options={{ title: '날씨' }} />
              <Stack.Screen name="settings" options={{ title: '설정' }} />
              <Stack.Screen name="region" options={{ title: '지역 선택' }} />
            </Stack>
          </PushProvider>
        </SQLiteProvider>
        <PrivacyCover />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </KeyboardProvider>
    </ThemeProvider>
  );
}
