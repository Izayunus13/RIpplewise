// Auth actions for the UI. Errors are rethrown as FirebaseError; map `error.code` to localized text in the UI.
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { getFirebaseAuth } from './client';
import { getAppCheckToken } from './appcheck';

const google = () => new GoogleAuthProvider();

/** Popup first; falls back to a full-page redirect when the popup is blocked or unsupported (call completeRedirectSignIn on load). */
export async function signInWithGoogle(): Promise<User | null> {
  const auth = getFirebaseAuth();
  try {
    return (await signInWithPopup(auth, google())).user;
  } catch (e) {
    if (e instanceof FirebaseError && ['auth/popup-blocked', 'auth/operation-not-supported-in-environment'].includes(e.code)) {
      await signInWithRedirect(auth, google());
      return null; // the page navigates away
    }
    throw e;
  }
}

export async function completeRedirectSignIn(): Promise<User | null> {
  return (await getRedirectResult(getFirebaseAuth()))?.user ?? null;
}

export async function signUpWithEmail(email: string, password: string, displayName?: string): Promise<User> {
  const { user } = await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
  if (displayName) await updateProfile(user, { displayName });
  return user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  return (await signInWithEmailAndPassword(getFirebaseAuth(), email, password)).user;
}

export const resetPassword = (email: string) => sendPasswordResetEmail(getFirebaseAuth(), email);
export const signOutUser = () => signOut(getFirebaseAuth());

/** Which re-auth the delete flow needs: the UI asks for a password only for email accounts. */
export function reauthMethod(user: User): 'password' | 'google' {
  return user.providerData.some((p) => p.providerId === 'password') ? 'password' : 'google';
}

/**
 * Re-authenticate → delete the Auth user. The onUserDeleted Function then recursively deletes users/{uid}
 * (ARCHITECTURE §8); clients cannot delete alerts/aiMessages themselves.
 */
export async function deleteAccount(password?: string): Promise<void> {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('Not signed in');
  if (reauthMethod(user) === 'password') {
    if (!password || !user.email) throw new Error('Password required');
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  } else {
    await reauthenticateWithPopup(user, google());
  }
  await deleteUser(user);
}

/** Headers for our own API routes (/api/ai/chat): Firebase ID token + App Check token when configured. */
export async function authHeaders(): Promise<Record<string, string>> {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('Not signed in');
  const [idToken, appCheck] = await Promise.all([user.getIdToken(), getAppCheckToken()]);
  return { Authorization: `Bearer ${idToken}`, ...(appCheck ? { 'X-Firebase-AppCheck': appCheck } : {}) };
}
