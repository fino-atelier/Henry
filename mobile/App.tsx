import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PrivacyCover } from './src/PrivacyCover';
import { TodoScreen } from './src/todos/TodoScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <TodoScreen />
      <PrivacyCover />
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}
