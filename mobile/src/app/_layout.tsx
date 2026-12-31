import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { ACCENT } from '../colors';
import { DATABASE_NAME, migrate } from '../database';
import { PrivacyCover } from '../PrivacyCover';

// 일기나 일정이 저장되면 목록이 알 수 있도록 데이터베이스의 변경 알림을 켠다.
const databaseOptions = { enableChangeListener: true };

export default function RootLayout() {
  return (
    <KeyboardProvider>
      <SQLiteProvider databaseName={DATABASE_NAME} options={databaseOptions} onInit={migrate}>
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: '#fff' },
            headerTintColor: ACCENT,
            headerTitleStyle: { color: '#101828' },
            headerBackButtonDisplayMode: 'minimal',
            // iOS 26의 상단 바는 기본이 투명해서 내용이 그 아래로 들어가 가려진다.
            headerTransparent: false,
            headerStyle: { backgroundColor: '#fff' },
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
      </SQLiteProvider>
      <PrivacyCover />
      <StatusBar style="dark" />
    </KeyboardProvider>
  );
}
