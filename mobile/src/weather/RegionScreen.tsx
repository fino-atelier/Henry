import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '../Button';
import { getJson } from '../api';
import { Text } from '../Text';
import { themedStyles, useColors } from '../theme';
import { type } from '../typography';
import { fullName, saveRegion, searchRegions, type Region } from './region';

export function RegionScreen() {
  const styles = useStyles();
  const colors = useColors();
  const db = useSQLiteContext();
  const router = useRouter();
  const [regions, setRegions] = useState<Region[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let current = true;
    getJson<{ regions: Region[] }>('/v1/regions')
      .then((reply) => {
        if (current) setRegions(reply.regions);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  async function choose(region: Region) {
    try {
      await saveRegion(db, region);
      router.back();
    } catch {
      Alert.alert('저장하지 못했습니다', '잠시 후 다시 시도해 주세요.');
    }
  }

  function retry() {
    setFailed(false);
    setAttempt(attempt + 1);
  }

  if (!regions) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>
          {failed ? '지역 목록을 받지 못했어요.' : '지역 목록을 불러오고 있어요.'}
        </Text>
        {failed && (
          <Button style={styles.retry} onPress={retry} accessibilityRole="button">
            <Text style={styles.retryText}>다시 시도</Text>
          </Button>
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        returnKeyType="search"
        clearButtonMode="while-editing"
        autoCorrect={false}
        placeholder="시, 군, 구 이름으로 찾기"
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel="지역 검색"
      />
      <FlatList
        data={searchRegions(regions, search)}
        keyExtractor={(region) => region.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="automatic"
        renderItem={({ item }) => (
          <Button style={styles.row} onPress={() => choose(item)} accessibilityRole="button">
            <Text style={styles.name}>{fullName(item)}</Text>
          </Button>
        )}
        ListEmptyComponent={<Text style={styles.message}>찾는 지역이 없어요.</Text>}
      />
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20 },
  search: {
    minHeight: 48,
    marginVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    ...type.body,
    color: colors.text,
  },
  row: {
    minHeight: 48,
    paddingVertical: 8,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  name: { ...type.body, color: colors.text },
  message: { marginTop: 32, textAlign: 'center', ...type.callout, color: colors.textTertiary },
  retry: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 20 },
  retryText: { ...type.callout, fontWeight: '600', color: colors.accent },
}));
