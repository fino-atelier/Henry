import { useRouter } from 'expo-router';
import { addDatabaseChangeListener, useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ACCENT } from '../colors';
import { formatDate, formatTime, toDateString, toTimeString } from '../todos/due';
import { listMemos, summarize, type Memo } from './memos';

export function MemoListScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [memos, setMemos] = useState<Memo[]>();
  const [search, setSearch] = useState('');

  // 검색어가 바뀌거나 메모가 저장될 때마다 목록을 다시 읽는다.
  useEffect(() => {
    let latest = 0;
    async function load() {
      const request = ++latest;
      try {
        const found = await listMemos(db, search);
        // 늦게 도착한 이전 결과가 새 결과를 덮지 않게 한다.
        if (request === latest) setMemos(found);
      } catch {
        if (request === latest) {
          Alert.alert('메모를 불러오지 못했습니다', '앱을 다시 열어 주세요.');
        }
      }
    }
    load();
    const subscription = addDatabaseChangeListener(({ tableName }) => {
      if (tableName === 'memos') load();
    });
    return () => {
      latest = -1;
      subscription.remove();
    };
  }, [db, search]);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.heading} accessibilityRole="header">
          메모
        </Text>
        <Pressable
          style={styles.add}
          onPress={() => router.navigate('/memo/new')}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>새 메모</Text>
        </Pressable>
      </View>

      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        returnKeyType="search"
        clearButtonMode="while-editing"
        autoCorrect={false}
        placeholder="메모 검색"
        placeholderTextColor="#667085"
        accessibilityLabel="메모 검색"
      />

      <FlatList
        data={memos}
        keyExtractor={(memo) => String(memo.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="automatic"
        renderItem={({ item }) => (
          <MemoRow memo={item} onPress={() => router.navigate(`/memo/${item.id}`)} />
        )}
        ListEmptyComponent={
          memos ? (
            <Text style={styles.empty}>
              {search.trim() ? '찾는 메모가 없습니다.' : '아직 메모가 없습니다.'}
            </Text>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function MemoRow({ memo, onPress }: { memo: Memo; onPress: () => void }) {
  const { title, preview } = summarize(memo.body);
  const date = formatDate(toDateString(memo.updatedAt), new Date());
  // 오늘 고친 메모는 날짜 대신 시간을 보여 준다.
  const updated = date === '오늘' ? formatTime(toTimeString(memo.updatedAt)) : date;

  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.detail} numberOfLines={1}>
        {preview ? `${updated} · ${preview}` : updated}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  heading: { fontSize: 30, fontWeight: '700', color: '#101828' },
  add: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: ACCENT,
  },
  addText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  search: {
    minHeight: 48,
    marginTop: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#98a2b3',
    borderRadius: 10,
    fontSize: 17,
    color: '#101828',
  },
  row: {
    gap: 4,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#d0d5dd',
  },
  title: { fontSize: 17, fontWeight: '600', color: '#101828' },
  detail: { fontSize: 14, color: '#667085' },
  empty: { marginTop: 32, textAlign: 'center', fontSize: 16, color: '#667085' },
});
