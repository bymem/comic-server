import "../../global.css";
import "~/lib/fonts";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { useEffect } from "react";
import { useColorScheme as useActiveScheme } from "nativewind";
import { ActivityIndicator, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "~/api/fetcher";
import { Button, Text } from "~/components/ui";
import { useAccent } from "~/lib/accent";
import { useColorScheme } from "~/lib/useColorScheme";
import { useAuthStore } from "~/stores/auth";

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

  // Never show the previous user's cached data to the next one
  useEffect(() => {
    if (status === "signedOut" || status === "choosing") {
      queryClient.clear();
    }
  }, [status]);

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
              </View>
            ) : (
              // Only the routes the current state allows exist; anything else redirects to the first allowed one
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Protected guard={status === "signedIn" && !onboarding}>
                  <Stack.Screen name="(tabs)" />
                  {/* Full screen over everything, no tabs (spec 1.4) */}
                  <Stack.Screen
                    name="read/[id]"
                    options={{
                      presentation: "fullScreenModal",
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
              </Stack>
            )}
          </SafeAreaProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
