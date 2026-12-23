import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

const backgroundColor = '#0B0B0F';

export default function RootLayout() {
  return (
    <ThemeProvider value={DarkTheme}>
      <StatusBar style="light" />
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="workout-details" />
          <Stack.Screen name="workout-session" />
        </Stack>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}
