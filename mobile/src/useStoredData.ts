import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

// 데이터베이스에서 읽은 값을 돌려주고, 표가 바뀔 때마다 다시 읽는다.
// read는 useCallback으로 감싸 넘긴다. 아직 읽는 중이면 undefined다.
export function useStoredData<T>(
  table: string,
  read: (db: SQLiteDatabase) => Promise<T>,
  errorTitle: string
) {
  const db = useSQLiteContext();
  const [data, setData] = useState<T>();

  useEffect(() => {
    let latest = 0;
    async function load() {
      const request = ++latest;
      try {
        const found = await read(db);
        // 늦게 도착한 이전 결과가 새 결과를 덮지 않게 한다.
        if (request === latest) setData(found);
      } catch {
        if (request === latest) Alert.alert(errorTitle, '앱을 다시 열어 주세요.');
      }
    }
    load();
    const subscription = addDatabaseChangeListener(({ tableName }) => {
      if (tableName === table) load();
    });
    return () => {
      latest = -1;
      subscription.remove();
    };
  }, [db, table, read, errorTitle]);

  return data;
}
