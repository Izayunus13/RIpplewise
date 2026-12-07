// Web push via FCM. The service worker gets the (public) config through its registration URL.
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from 'firebase/messaging';
import { getDb, getFirebaseApp, publicConfig, emulatorMode } from './client';

export type PushResult = 'granted' | 'denied' | 'unsupported' | 'unconfigured';

export async function enablePush(uid: string): Promise<PushResult> {
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (emulatorMode || !vapidKey) return 'unconfigured';
  if (!(await isSupported())) return 'unsupported';
  if ((await Notification.requestPermission()) !== 'granted') return 'denied';

  const params = new URLSearchParams(
    Object.entries(publicConfig).filter((e): e is [string, string] => typeof e[1] === 'string'),
  );
  const serviceWorkerRegistration = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${params}`);
  const token = await getToken(getMessaging(getFirebaseApp()), { vapidKey, serviceWorkerRegistration });
  await setDoc(doc(getDb(), 'users', uid, 'fcmTokens', token), { createdAt: serverTimestamp(), lastSeenAt: serverTimestamp() });
  return 'granted';
}

/** Foreground pushes (the app is open): show them in-app instead of a system notification. */
export async function onForegroundMessage(cb: (payload: MessagePayload) => void): Promise<() => void> {
  if (emulatorMode || !(await isSupported())) return () => {};
  return onMessage(getMessaging(getFirebaseApp()), cb);
}
