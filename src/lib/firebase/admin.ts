import 'server-only';
// Admin SDK for Next.js route handlers. Credentials come from ADC (App Hosting service account) — no key files.
// Locally: `gcloud auth application-default login`, or run against emulators (FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST).
import { getApps, initializeApp, type App } from 'firebase-admin/app';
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

function adminApp(): App {
  return getApps()[0] ?? initializeApp(projectId ? { projectId } : undefined);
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
