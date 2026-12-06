import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold, useFonts } from '@expo-google-fonts/atkinson-hyperlegible';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors, fonts } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({ AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
          headerTitleStyle: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ title: 'Welcome' }} />
        <Stack.Screen name="consumer" options={{ title: 'Your hair health', headerBackVisible: false }} />
        <Stack.Screen name="provider/index" options={{ title: 'Patients', headerBackVisible: false }} />
        <Stack.Screen name="provider/[id]" options={{ title: 'Clinical brief' }} />
        <Stack.Screen name="research" options={{ title: 'Research evaluation' }} />
        <Stack.Screen name="stylist/index" options={{ title: 'Stylist', headerBackVisible: false }} />
        <Stack.Screen name="stylist/[client]" options={{ title: 'Client' }} />
        <Stack.Screen name="sharing" options={{ title: 'Sharing' }} />
        <Stack.Screen name="lab-request" options={{ title: 'Request labs' }} />
        <Stack.Screen name="provider/requests" options={{ title: 'Lab requests' }} />
        <Stack.Screen name="salon/[pro]" options={{ title: 'Messages and visits' }} />
        <Stack.Screen name="labs" options={{ title: 'My lab results' }} />
        <Stack.Screen name="profile" options={{ title: 'My signal profile' }} />
        <Stack.Screen name="assessment" options={{ presentation: 'modal', title: 'Assessment' }} />
      </Stack>
    </>
  );
}
