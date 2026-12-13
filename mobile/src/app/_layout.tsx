import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import {
  clearSession,
  getCurrentUser,
  getSavedUser,
  getToken,
} from "@/services/auth";

import { getShop, initializeDatabase } from "@/database/database";
import { refreshSubscriptionCache } from "@/services/subscription";

import { ToastProvider } from "@/components/ui/ToastProvider";
import { ThemeProvider } from "@/theme/ThemeContext";
import SplashScreen from "@/components/ui/SplashScreen";

type InitialRoute = "/login" | "/(tabs)";

// Prevent repeated initialization if RootLayout remounts.
let appInitializationPromise: Promise<InitialRoute> | null = null;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function prepareApp(): Promise<InitialRoute> {
  if (!appInitializationPromise) {
    appInitializationPromise = (async () => {
      try {
        // 1. Initialize local SQLite database.
        initializeDatabase();
        console.log("SQLite initialized successfully!");

        await wait(2500);

        let destination: InitialRoute = "/login";

        const token = await getToken();
        const savedUser = await getSavedUser();

        // 2. Check whether a saved session exists.
        if (token && savedUser) {
          try {
            // 3. Validate the saved session with the backend.
            const currentUser = await getCurrentUser();

            const localShop = getShop();

            if (localShop?.cloud_id === currentUser.shop_id) {
              destination = "/(tabs)";

              console.log("Online session restored.");

              // 4. Refresh subscription information.
              // Subscription errors must not prevent app startup.
              try {
                await refreshSubscriptionCache();
                console.log("Subscription cache updated successfully.");
              } catch (subscriptionError) {
                console.warn(
                  "Could not refresh subscription. Using cached information.",
                  subscriptionError,
                );
              }
            } else {
              console.log("No matching local shop found.");
            }
          } catch (error) {
            const status = (error as { status?: number }).status;

            // Only a 401 means the authentication session is invalid.
            if (status === 401) {
              await clearSession();
              console.log("Session expired. Please log in again.");
            } else {
              // 5. Network unavailable or another temporary error.
              // Try restoring the existing local session.
              const localShop = getShop();

              if (localShop?.cloud_id === savedUser.shop_id) {
                destination = "/(tabs)";
                console.log("Offline session restored.");

                // Do not overwrite the cached subscription here.
                // The existing SQLite subscription remains available.
              } else {
                console.log("No matching local shop found.");
              }
            }
          }
        }

        return destination;
      } catch (error) {
        console.error("App initialization error:", error);
        throw error;
      }
    })();
  }

  return appInitializationPromise;
}

function AppInitializer() {
  const router = useRouter();

  const [appReady, setAppReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState<InitialRoute>("/login");

  useEffect(() => {
    let mounted = true;

    prepareApp()
      .then((destination) => {
        if (mounted) {
          setInitialRoute(destination);
          setAppReady(true);
        }
      })
      .catch(() => {
        if (mounted) {
          setInitialRoute("/login");
          setAppReady(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (appReady) {
      router.replace(initialRoute);
    }
  }, [appReady, initialRoute, router]);

  if (!appReady) {
    return <SplashScreen />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="sales/new" />
      <Stack.Screen name="sales/[id]" />
      <Stack.Screen name="sales/[id]/invoice" />
      <Stack.Screen name="sales/[id]/return" />
      <Stack.Screen name="sales/returns" />
      <Stack.Screen name="sales/returns/[returnId]" />
      <Stack.Screen name="purchases" />
      <Stack.Screen name="shop-profile" />
      <Stack.Screen name="edit-shop" />
      <Stack.Screen name="purchases/new" />
      <Stack.Screen name="purchases/[id]" />
      <Stack.Screen name="categories" />
      <Stack.Screen name="products" />
      <Stack.Screen name="customers" />
      <Stack.Screen name="inventory/[id]" />
      <Stack.Screen name="database-console" />
      <Stack.Screen name="expenses/index" />
      <Stack.Screen name="expenses/[id]" />
      <Stack.Screen name="suppliers/index" />
      <Stack.Screen name="suppliers/[id]" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppInitializer />
      </ToastProvider>
    </ThemeProvider>
  );
}
