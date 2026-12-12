import 'server-only';
// Admin SDK for Next.js route handlers. Credentials: FIREBASE_SERVICE_ACCOUNT on Vercel, else ADC (App Hosting).
// Locally: `gcloud auth application-default login`, or run against emulators (FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST).
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const emulators = process.env.NEXT_PUBLIC_USE_EMULATORS === '1';
if (emulators) {
  // Admin SDK reads these at first use; without them it would verify emulator tokens against production.
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
}
const projectId = emulators ? 'demo-ripplewise' : process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

// Vercel has no ADC: there the service-account JSON comes from FIREBASE_SERVICE_ACCOUNT (one line).
const serviceAccount = emulators ? undefined : process.env.FIREBASE_SERVICE_ACCOUNT;

function adminApp(): App {
  if (getApps()[0]) return getApps()[0];
  if (serviceAccount) return initializeApp({ credential: cert(JSON.parse(serviceAccount)), projectId });
  return initializeApp(projectId ? { projectId } : undefined);
}

export const getAdminDb = () => getFirestore(adminApp());
export const adminAuth = () => getAuth(adminApp());
export { loadEngineInputAdmin, type AdminUserData } from './admin-load';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Verifies `Authorization: Bearer <Firebase ID token>` and, when App Check is configured for the web app,
 * the `X-Firebase-AppCheck` token. Throws HttpError(401) on failure.
 */
export async function verifyRequest(req: Request): Promise<{ uid: string; email?: string; admin: boolean }> {
  const idToken = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!idToken) throw new HttpError(401, 'Missing ID token');

  const appCheckRequired = !emulators && Boolean(process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY);
  if (appCheckRequired) {
    const appCheckToken = req.headers.get('x-firebase-appcheck');
    if (!appCheckToken) throw new HttpError(401, 'Missing App Check token');
    await getAppCheck(adminApp())
      .verifyToken(appCheckToken)
      .catch(() => {
        throw new HttpError(401, 'Invalid App Check token');
      });
  }

  try {
    const t = await adminAuth().verifyIdToken(idToken);
    // `admin` is a custom claim set by scripts/set-admin.mjs (§16.7 admin tools).
    return { uid: t.uid, ...(t.email && { email: t.email }), admin: t.admin === true };
  } catch {
    throw new HttpError(401, 'Invalid ID token');
  }
}
