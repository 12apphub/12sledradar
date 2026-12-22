import Mapbox from '@rnmapbox/maps';
import Constants from 'expo-constants';
import { DarkTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import AppTabs from '@/components/app-tabs';
import '@/lib/nav'; // registers the background navigation task at app start
import '@/lib/recorder'; // registers the background recording task at app start
import { C } from '@/lib/theme';

const token: string = Constants.expoConfig?.extra?.mapboxToken ?? '';
if (token) Mapbox.setAccessToken(token);

SplashScreen.preventAutoHideAsync();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, primary: C.accent, text: C.text } };

export default function RootLayout() {
  useEffect(() => { SplashScreen.hideAsync(); }, []);
  return (
    <ThemeProvider value={theme}>
      <AppTabs />
    </ThemeProvider>
  );
}
