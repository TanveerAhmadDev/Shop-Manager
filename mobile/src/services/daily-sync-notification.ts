import * as Notifications from "expo-notifications";

// Show notifications even when Shop-Manage is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Request notification permission when needed.
async function prepareNotificationPermission(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();

  if (existing.granted) {
    return true;
  }

  const requested = await Notifications.requestPermissionsAsync();

  return requested.granted;
}

// Notify that cloud synchronization has started.
export async function notifySyncStarted(): Promise<void> {
  try {
    const permissionGranted = await prepareNotificationPermission();

    if (!permissionGranted) return;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Shop-Manage",
        body: "Your internet connection is back. Syncing your data to the cloud...",
        sound: "default",
      },
      trigger: null,
    });
  } catch (error) {
    console.error("Could not show sync started notification:", error);
  }
}

// Notify that cloud synchronization has finished.
export async function notifySyncCompleted(failedCount: number): Promise<void> {
  try {
    const permissionGranted = await prepareNotificationPermission();

    if (!permissionGranted) return;

    const hasErrors = failedCount > 0;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: hasErrors
          ? "Shop-Manage Sync Completed with Errors"
          : "Shop-Manage Sync Successful",
        body: hasErrors
          ? `${failedCount} synchronization operation(s) failed. Please check your internet connection and try again.`
          : "Your data has been synchronized successfully with the cloud.",
        sound: "default",
      },
      trigger: null,
    });
  } catch (error) {
    console.error("Could not show sync completed notification:", error);
  }
}
