# Setup

What you (the project owner) need to do by hand, in order. Everything else is scripted. Steps marked **(now)** unblock Phase 2 and can be done while the build runs.

## 1. Firebase CLI login (now)
The CLI on this machine has no authorized account, and logging in needs a browser.
```powershell
firebase login
firebase projects:list   # must show ripplewise-8cdd6
```
Once this works, the build can register the web app and fetch its config via CLI (`firebase apps:create web`, `firebase apps:sdkconfig`), so you may be able to skip step 3.

## 2. Firebase Console → Authentication (now)
Project **ripplewise-8cdd6** → *Build → Authentication → Get started* (if not yet enabled) → *Sign-in method*:
1. Enable **Google**: set the public-facing project name ("Ripplewise") and a support email, then save.
2. Enable **Email/Password** (leave "Email link" off).
3. *Settings → Authorized domains*: keep `localhost`; add your production domain(s) later (the App Hosting domain `*.hosted.app` and any custom domain).

## 3. Register the web app (now, unless step 1 lets the CLI do it)
*Project settings → General → Your apps → Add app → Web* (`</>`), nickname `ripplewise-web`, **without** Firebase Hosting (we use App Hosting). Copy the config into `.env.local` at the repo root:
```dotenv
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=ripplewise-8cdd6.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=ripplewise-8cdd6
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```
These values are public by design (security comes from rules + App Check). `.env.local` is git-ignored anyway.

## 4. Blaze plan (needed before deploying Functions / App Hosting)
*Upgrade* → Blaze (pay-as-you-go). Scheduled Cloud Functions and App Hosting both require it. Set a budget alert (for example USD 5) under *Usage and billing*. Local development with the emulators needs no billing.

## 5. Cloud Messaging (web push)
*Project settings → Cloud Messaging → Web configuration → Web Push certificates → Generate key pair*. Put the public key in `.env.local`:
```dotenv
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
```

## 6. App Check
*Build → App Check → Apps → ripplewise-web → reCAPTCHA Enterprise* (create the key in Google Cloud if asked). Add the site key:
```dotenv
NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY=
```
For local development the app registers a **debug token**: copy it from the browser console into *App Check → Manage debug tokens*. Turn on **enforcement** for Firestore and Functions only after the app works with App Check in monitoring mode.

## 7. Ripplewise AI (optional: without it, Plip answers from the template bank)
1. Create an Anthropic API key. Read the provider's commercial terms / data-use policy before production.
2. Local: `.env.local` → `ANTHROPIC_API_KEY=…` (optional `AI_MODEL`, default `claude-opus-5-5`).
3. Production: `firebase apphosting:secrets:set anthropic-api-key` (it is referenced from `apphosting.yaml`).

## 8. Deploy (only when you say so)
Nothing is deployed automatically. When you decide to deploy:
```powershell
firebase deploy --only firestore:rules,firestore:indexes,functions
firebase apphosting:backends:create   # first time: connect the GitHub repo, branch main
```
---
_This file grows during Phase 2 (emulator commands, test commands, troubleshooting)._
