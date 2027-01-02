import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, type ReactNode } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Button } from '../Button';
import { removeAllData } from '../database';
import { getMinMagnitude, MAGNITUDES, saveMinMagnitude } from '../earthquakes/earthquakes';
import { getPreferences, savePreference, type Preferences } from '../notifications/preferences';
import { usePush } from '../notifications/PushProvider';
import { Text } from '../Text';
import { themedStyles, useColors } from '../theme';
import { type } from '../typography';
import { useStoredData } from '../useStoredData';
import { fullName, getRegion } from '../weather/region';

const NOTIFICATIONS: { name: keyof Preferences; label: string }[] = [
  { name: 'warnings', label: '기상특보' },
  { name: 'earthquakes', label: '지진' },
  { name: 'tsunamis', label: '지진해일' },
];

export function SettingsScreen() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const db = useSQLiteContext();
  const region = useStoredData('settings', getRegion, '지역을 불러오지 못했습니다');
  const minMagnitude = useStoredData('settings', getMinMagnitude, '설정을 불러오지 못했습니다');
  const preferences = useStoredData('settings', getPreferences, '알림 설정을 불러오지 못했습니다');
  const { permission, failed, ask } = usePush();
  const removing = useRef(false);

  async function chooseMagnitude(magnitude: number) {
    try {
      await saveMinMagnitude(db, magnitude);
    } catch {
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.');
    }
  }

  async function toggle(name: keyof Preferences, enabled: boolean) {
    try {
      await savePreference(db, name, enabled);
    } catch {
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.');
    }
  }

  async function allowNotifications() {
    try {
      if (permission === 'undecided') await ask();
      else await Linking.openSettings();
    } catch {
      Alert.alert('알림을 켜지 못했습니다', '잠시 후 다시 시도해 주세요.');
    }
  }

  async function removeAll() {
    if (removing.current) return;
    removing.current = true;
    try {
      await removeAllData(db);
      Alert.alert('모두 삭제했습니다', '처음 설치했을 때와 같은 상태예요.');
    } catch {
      Alert.alert('삭제하지 못했습니다', '데이터는 그대로 있어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      removing.current = false;
    }
  }

  // 되돌릴 수 없으므로 두 번 묻는다.
  function confirmRemoveAll() {
    Alert.alert(
      '모든 데이터를 삭제할까요?',
      '할 일, 일정, 일기와 고른 설정이 이 휴대폰에서 모두 사라집니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '계속',
          style: 'destructive',
          onPress: () =>
            Alert.alert('정말 삭제할까요?', '삭제한 데이터는 되돌릴 수 없습니다.', [
              { text: '취소', style: 'cancel' },
              { text: '모두 삭제', style: 'destructive', onPress: removeAll },
            ]),
        },
      ]
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scroll}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Section title="날씨">
        <Button
          style={styles.row}
          onPress={() => router.navigate('/region')}
          accessibilityRole="button"
          accessibilityHint="다른 지역을 고릅니다"
        >
          <Text style={styles.label}>지역</Text>
          {region !== undefined && (
            <Text style={styles.link}>{region ? fullName(region) : '지역 선택'}</Text>
          )}
        </Button>
      </Section>

      <Section title="알림">
        <Text style={styles.note}>
          알림은 아직 시험하고 있어요. 지금 고르면 실제 경보 알림이 시작될 때 그대로 적용돼요.
          기상특보는 위에서 고른 지역의 것만 알려드려요.
        </Text>
        {permission === 'unavailable' && (
          <Text style={styles.note}>Android에서는 아직 알림을 받을 수 없어요.</Text>
        )}
        {(permission === 'undecided' || permission === 'denied') && (
          <Button style={styles.row} onPress={allowNotifications} accessibilityRole="button">
            <Text style={styles.label}>
              {permission === 'undecided'
                ? '이 휴대폰에서 알림 받기'
                : '휴대폰에서 알림이 꺼져 있어요'}
            </Text>
            <Text style={styles.link}>
              {permission === 'undecided' ? '알림 켜기' : '설정 열기'}
            </Text>
          </Button>
        )}
        {permission === 'allowed' && failed && (
          <Text style={styles.note} accessibilityLiveRegion="polite">
            알림 설정을 서버에 전하지 못했어요. 인터넷에 연결한 뒤 앱을 다시 열면 다시 시도해요.
          </Text>
        )}
        {preferences &&
          NOTIFICATIONS.map(({ name, label }) => (
            <View key={name} style={styles.row}>
              <Text style={styles.label}>{label}</Text>
              <Switch
                value={preferences[name]}
                onValueChange={(enabled) => toggle(name, enabled)}
                trackColor={{ true: colors.accentFill }}
                accessibilityLabel={`${label} 알림`}
              />
            </View>
          ))}
      </Section>

      <Section title="지진 규모">
        <Text style={styles.note}>
          고른 규모 이상의 국내 지진을 오늘 화면에 하루 동안 보여드리고, 알림도 같은 규모부터
          보내요. 지진해일은 규모와 관계없어요. 긴급재난문자를 대신하지 않으니 재난문자를 켜 두세요.
        </Text>
        <View style={styles.choices} accessibilityRole="radiogroup">
          {MAGNITUDES.map((magnitude) => {
            const selected = magnitude === minMagnitude;
            return (
              <Button
                key={magnitude}
                style={[styles.choice, selected && styles.choiceSelected]}
                onPress={() => chooseMagnitude(magnitude)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`규모 ${magnitude.toFixed(1)} 이상`}
              >
                <Text
                  style={[styles.choiceText, selected && styles.choiceTextSelected]}
                  maxFontSizeMultiplier={1.5}
                >
                  {magnitude.toFixed(1)}
                </Text>
              </Button>
            );
          })}
        </View>
      </Section>

      <Section title="데이터">
        <Text style={styles.note}>
          할 일, 일정, 일기는 이 휴대폰에만 저장됩니다. Henry 서버로 보내지 않습니다. 알림을 켜면
          알림용 주소와 고른 지역, 알림 설정만 서버에 저장합니다.
        </Text>
        <Button style={styles.row} onPress={confirmRemoveAll} accessibilityRole="button">
          <Text style={styles.remove}>모든 데이터 삭제</Text>
        </Button>
      </Section>

      <Section title="정보">
        <View style={styles.row} accessible>
          <Text style={styles.label}>버전</Text>
          <Text style={styles.value}>{Constants.expoConfig?.version}</Text>
        </View>
        <View style={styles.row} accessible>
          <Text style={styles.label}>날씨, 지진 자료</Text>
          <Text style={styles.value}>기상청</Text>
        </View>
      </Section>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20 },
  scroll: { paddingBottom: 24 },
  section: { marginTop: 24 },
  sectionTitle: { marginBottom: 4, ...type.title3, color: colors.text },
  note: { marginVertical: 6, ...type.subheadline, lineHeight: 22, color: colors.textTertiary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    minHeight: 52,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  choices: { flexDirection: 'row', gap: 8, marginTop: 6 },
  choice: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: 10,
  },
  choiceSelected: { borderColor: colors.accentFill, backgroundColor: colors.accentFill },
  choiceText: { ...type.body, color: colors.text },
  choiceTextSelected: { fontWeight: '700', color: colors.onAccent },
  label: { flexShrink: 1, ...type.body, color: colors.text },
  value: { ...type.body, color: colors.textTertiary },
  link: { flexShrink: 1, textAlign: 'right', ...type.body, color: colors.accent },
  remove: { flexShrink: 1, ...type.headline, color: colors.danger },
}));
