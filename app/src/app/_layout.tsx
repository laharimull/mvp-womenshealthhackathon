import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors, fonts } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({ DMSans_400Regular, DMSans_700Bold, Fraunces_600SemiBold });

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
          headerTitleStyle: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'fade',
        }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ headerShown: false }} />
        <Stack.Screen name="consumer" options={{ title: 'Home', headerShown: false, animation: 'none' }} />
        <Stack.Screen name="assessments" options={{ title: 'Assessment', headerBackVisible: false, animation: 'none' }} />
        <Stack.Screen name="timeline" options={{ title: 'Timeline', headerBackVisible: false, animation: 'none' }} />
        <Stack.Screen name="me" options={{ title: 'Profile', headerBackVisible: false, animation: 'none' }} />
        <Stack.Screen name="provider/index" options={{ title: 'Patients', headerBackVisible: false }} />
        <Stack.Screen name="provider/[id]" options={{ title: 'Clinical brief' }} />
        <Stack.Screen name="research" options={{ title: 'Research evaluation' }} />
        <Stack.Screen name="results/[id]" options={{ title: 'Results by patient' }} />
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
