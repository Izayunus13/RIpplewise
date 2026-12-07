// App Check (reCAPTCHA Enterprise). Without a site key the app still runs; the server only enforces App Check when the key is set.
import type { FirebaseApp } from 'firebase/app';
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';

let appCheck: AppCheck | null | undefined;

export function initAppCheck(app: FirebaseApp): AppCheck | null {
  if (appCheck !== undefined) return appCheck;
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY;
  if (!siteKey) return (appCheck = null);
  if (process.env.NODE_ENV !== 'production') {
    // Dev: the SDK logs a debug token to the console; register it in Console → App Check → Manage debug tokens.
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      process.env.NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN || true;
  }
  return (appCheck = initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true }));
}

/** Token for the X-Firebase-AppCheck header, or null when App Check is not configured. */
export async function getAppCheckToken(): Promise<string | null> {
  return appCheck ? (await getToken(appCheck)).token : null;
}
