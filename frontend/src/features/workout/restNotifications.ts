import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const REST_CHANNEL_ID = 'workout-rest-timer';
const REST_KIND = 'rest-timer';
const REST_TITLE = 'Descanso terminado';
let channelConfigured = false;

async function ensureRestChannel(): Promise<void> {
  if (Platform.OS !== 'android' || channelConfigured) return;
  try {
    await Notifications.setNotificationChannelAsync(REST_CHANNEL_ID, {
      name: 'Temporizador de descanso',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 150, 250],
    });
    channelConfigured = true;
  } catch {
    // Ignore channel setup errors on unsupported environments
  }
}

async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export async function scheduleRestEndNotification(endsAt: number): Promise<string | null> {
  if (endsAt <= Date.now()) return null;

  const granted = await ensureNotificationPermission();
  if (!granted) return null;

  await ensureRestChannel();
  await cancelAllRestNotifications();

  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: REST_TITLE,
        body: 'Es momento de empezar la siguiente serie.',
        sound: true,
        data: { kind: REST_KIND },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(endsAt),
        ...(Platform.OS === 'android' ? { channelId: REST_CHANNEL_ID } : {}),
      },
    });
    return id;
  } catch {
    return null;
  }
}

export async function cancelRestNotification(
  notificationId: string | null | undefined,
): Promise<void> {
  if (!notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignore cancellation errors if already fired or dismissed
  }
}

export async function cancelAllRestNotifications(): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter(
          (item) => item.content.data?.kind === REST_KIND || item.content.title === REST_TITLE,
        )
        .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
    );
  } catch {
    return;
  }
}

export async function triggerRestCompletedHaptic(): Promise<void> {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore haptic errors on devices/simulators without haptic hardware
  }
}
