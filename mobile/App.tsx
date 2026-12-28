import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PrivacyCover } from './src/PrivacyCover';
import { DATABASE_NAME, migrate } from './src/database';
import { TodoScreen } from './src/todos/TodoScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrate}>
        <TodoScreen />
      </SQLiteProvider>
      <PrivacyCover />
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}
