// Browser-side Firebase singletons (lazy). Never import from server code: the server uses ./admin.ts.
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { initAppCheck } from './appcheck';

/** E2E / local mode: Auth + Firestore emulators with the demo project (no real project, no App Check, no FCM). */
export const emulatorMode = process.env.NEXT_PUBLIC_USE_EMULATORS === '1';

// NEXT_PUBLIC_* must be referenced literally so Next inlines them.
const config = emulatorMode
  ? { apiKey: 'demo-api-key', authDomain: 'demo-ripplewise.firebaseapp.com', projectId: 'demo-ripplewise', appId: 'demo-app' }
  : {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    };

/** False until the web-app config is in .env.local (or emulator mode is on): the UI shows a setup notice instead of crashing. */
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

/** Public config for the FCM service worker (all values are public by design). */
export const publicConfig = config;

let db: Firestore | undefined;
let auth: Auth | undefined;

export function getFirebaseApp(): FirebaseApp {
  if (!firebaseConfigured) throw new Error('Firebase is not configured: copy the web-app config into .env.local (see SETUP.md).');
  const app = getApps().length ? getApp() : initializeApp(config);
  if (typeof window !== 'undefined' && !emulatorMode) initAppCheck(app); // before any Firestore/Functions call
  return app;
}

export function getDb(): Firestore {
  if (db) return db;
  const app = getFirebaseApp();
  db = initializeFirestore(
    app,
    typeof window === 'undefined' ? {} : { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) },
  );
  if (emulatorMode) connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return db;
}

export function getFirebaseAuth(): Auth {
  if (auth) return auth;
  auth = getAuth(getFirebaseApp());
  if (emulatorMode) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  return auth;
}
