import { useEffect } from 'react';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { preloadExerciseCatalog } from '@/utils/workout-templates';

const backgroundColor = '#0B0B0F';

export default function RootLayout() {
  useEffect(() => {
    preloadExerciseCatalog().catch((error: unknown) => {
      console.error('Liikekirjaston esilataus epäonnistui.', error);
    });
  }, []);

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
          <Stack.Screen name="workout-template-editor" />
        </Stack>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}
