import {
  SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold, useFonts,
} from '@expo-google-fonts/space-grotesk';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DialogProvider } from '../src/ui/dialog';
import { AccentCtx } from '../src/ui/kit';
import { LockGate } from '../src/ui/lock';
import { StoreProvider, useStore } from '../src/ui/store';
import { C } from '../src/ui/theme';

SplashScreen.preventAutoHideAsync();

function Navigation() {
  const { accent } = useStore().data.settings;
  return (
    <AccentCtx.Provider value={accent}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'slide_from_right' }} />
    </AccentCtx.Provider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold,
  });
  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <DialogProvider>
        <StoreProvider>
          <LockGate>
            <Navigation />
          </LockGate>
        </StoreProvider>
      </DialogProvider>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
