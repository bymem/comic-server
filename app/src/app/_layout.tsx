import "../../global.css";
// Apps: localStorage / sessionStorage before any store reads them
import "~/lib/nativeStorage";
import "~/lib/fonts";
// TV: everything larger (sets NativeWind's rem; after global.css)
import "~/lib/tvScale";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { useColorScheme as useActiveScheme } from "nativewind";
import { ActivityIndicator, AppState, Platform, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "~/api/fetcher";
import { CollageBackground } from "~/components/CollageBackground";
import { Button, Text } from "~/components/ui";
import { useAccent } from "~/lib/accent";
import { native } from "~/lib/server";
import { useColorScheme } from "~/lib/useColorScheme";
import { useTVMenuKey } from "~/lib/useTVMenuKey";
import { useAuthStore } from "~/stores/auth";

// The startup screen (the blurred collage, app.json) stays up until the app knows who's signed in
SplashScreen.preventAutoHideAsync();

/**
 * The navigator's own page containers show while a page is first drawn; without our colours they're light grey
 * and flash white in dark mode. Same values as --background / --foreground / --edge / --fill-brand in global.css.
 */
const navigationThemes = {
  light: {
    ...DefaultTheme,
    colors: { ...DefaultTheme.colors, background: "#ffffff", card: "#ffffff", text: "#000000", border: "#e9eaeb", primary: "#c48259" },
  },
  dark: {
    ...DarkTheme,
    colors: { ...DarkTheme.colors, background: "#0b090a", card: "#0b090a", text: "#f5f3ef", border: "#1f2123", primary: "#c48259" },
  },
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Client errors (404, 403, …) won't change on retry
      retry: (failureCount, error) =>
        !(error instanceof ApiError && error.status < 500) && failureCount < 2,
    },
  },
});

/**
 * TV: as soon as the app loses focus (Home button, another app, the screensaver) it covers itself and logs
 * out, so coming back opens "Who's reading?" and never shows the last page, not even for a moment. The cover
 * goes up on the first sign ("inactive"), before the system takes its picture of the app. Returns whether
 * the cover is up.
 */
function useLockOnLeave(): boolean {
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    if (!Platform.isTV) {
      return;
    }
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setCovered(false);
        return;
      }
      setCovered(true);
      useAuthStore.getState().lock();
    });
    return () => subscription.remove();
  }, []);
  return covered;
}

export default function RootLayout() {
  const status = useAuthStore((state) => state.status);
  const onboarding = useAuthStore((state) => state.onboarding);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  useColorScheme();
  const accentStyle = useAccent();
  const { colorScheme } = useActiveScheme();

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (status !== "loading") {
      SplashScreen.hideAsync();
    }
  }, [status]);

  // Never show the previous user's cached data to the next one
  useEffect(() => {
    if (status === "signedOut" || status === "choosing" || status === "needsServer") {
      queryClient.clear();
    }
  }, [status]);

  const covered = useLockOnLeave();
  // TV: Menu goes back a page
  useTVMenuKey();

  return (
    // Gesture root: the reader's pinch, pan and tap gestures need it
    <GestureHandlerRootView style={[{ flex: 1 }, accentStyle]}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={navigationThemes[colorScheme === "dark" ? "dark" : "light"]}>
          <SafeAreaProvider>
            {status === "loading" ? (
              <View className="flex-1 items-center justify-center bg-background">
                <ActivityIndicator />
              </View>
            ) : status === "unreachable" ? (
              <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
                <Text size="lg" className="font-semibold">
                  Can't reach the server
                </Text>
                <Button variant="brand" onPress={bootstrap}>
                  <Text>Try again</Text>
                </Button>
                {native && (
                  <Button variant="ghost" onPress={useAuthStore.getState().changeServer}>
                    <Text>Change server</Text>
                  </Button>
                )}
              </View>
            ) : (
              // Only the routes the current state allows exist; anything else redirects to the first allowed one
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Protected guard={status === "signedIn" && !onboarding}>
                  <Stack.Screen name="(tabs)" />
                  {/* Full screen over everything, no tabs (spec 1.4). TV: a plain page, as the remote's presses never reach a pop-up */}
                  <Stack.Screen
                    name="read/[id]"
                    options={{
                      presentation: Platform.isTV ? "card" : "fullScreenModal",
                      animation: "fade",
                    }}
                  />
                </Stack.Protected>
                <Stack.Protected guard={status === "needsSetup" || onboarding}>
                  <Stack.Screen name="setup" />
                </Stack.Protected>
                <Stack.Protected guard={status === "offeringPin"}>
                  <Stack.Screen name="pin" />
                </Stack.Protected>
                <Stack.Protected guard={status === "choosing"}>
                  <Stack.Screen name="who" />
                </Stack.Protected>
                <Stack.Protected guard={status === "signedOut"}>
                  <Stack.Screen name="login" />
                </Stack.Protected>
                <Stack.Protected guard={status === "needsServer"}>
                  <Stack.Screen name="server" />
                </Stack.Protected>
              </Stack>
            )}
            {/* TV, away from the app: the login page's blurred collage over everything, so the last page is never seen again */}
            {covered && (
              <View className="bg-background" style={StyleSheet.absoluteFill}>
                <CollageBackground />
              </View>
            )}
          </SafeAreaProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
