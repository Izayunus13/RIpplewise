// Grants (or with --revoke removes) the `admin` custom claim used by /[locale]/admin/* (§16.7).
// Usage: node scripts/set-admin.mjs someone@example.com [--revoke]
// Credentials: Application Default Credentials, or the Auth emulator when FIREBASE_AUTH_EMULATOR_HOST is set.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error('usage: node scripts/set-admin.mjs <email> [--revoke]');
  process.exit(1);
}
initializeApp(process.env.FIREBASE_AUTH_EMULATOR_HOST ? { projectId: 'demo-ripplewise' } : undefined);
const user = await getAuth().getUserByEmail(email);
const claims = { ...(user.customClaims ?? {}) };
if (flag === '--revoke') delete claims.admin;
else claims.admin = true;
await getAuth().setCustomUserClaims(user.uid, claims);
console.log(`${email}: admin = ${claims.admin === true} (the user must sign in again for the claim to apply)`);
