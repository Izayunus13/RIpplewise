# Setup

What you (the project owner) need to do by hand, in order. Everything else is scripted. Steps marked **(now)** unblock Phase 2 and can be done while the build runs.

## 1. Firebase CLI login (now)
The CLI on this machine has no authorized account, and logging in needs a browser.
```powershell
firebase login
firebase projects:list   # must show ripplewise-8cdd6
```
Once this works, the build can register the web app and fetch its config via CLI (`firebase apps:create web`, `firebase apps:sdkconfig`), so you may be able to skip step 3.

## 1b. Create the Firestore database (now)
*Build → Firestore Database → Create database* → **Standard edition**, location **`asia-southeast2` (Jakarta)**, start in production mode (our rules replace the defaults on deploy).
The Cloud Functions are pinned to the same region (`REGION` in `functions/src/index.ts`). If you pick another location, change `REGION` to match before deploying.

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
The same values go into `apphosting.yaml` (replace each `REPLACE_ME`), because App Hosting does not read `.env.local`. `.env.example` lists every variable.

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
1. Create a Gemini API key at https://aistudio.google.com/apikey.
   On the free tier, Google may use prompts and responses to improve its products, and human reviewers may read them (the owner accepted this on 2026-12-07; switch to the paid tier to opt out). Ripplewise sends only numbers, dates, category names and the user's redacted question, but the question is still user text.
2. Local: `.env.local` → `GEMINI_API_KEY=…` (optional `AI_MODEL`, default `gemini-3.5-flash-lite`).
   Anthropic still works as an alternative: leave `GEMINI_API_KEY` empty and set `ANTHROPIC_API_KEY` (default model `claude-opus-5-5`).
3. Production: `firebase apphosting:secrets:set gemini-api-key` (it is referenced from `apphosting.yaml`).
4. **Rotate the key that was pasted into the chat (only you can do this).** In https://aistudio.google.com/apikey, create a new key, put it in `.env.local` (and the App Hosting secret), then delete the old key.

Owner decision 2026-12-07: the free tier is acceptable (DECISIONS O2).

## 8. Deploy (only when you say so)
Nothing is deployed automatically. When you decide to deploy:
```powershell
firebase deploy --only firestore:rules,firestore:indexes,functions   # builds functions first (predeploy)
firebase apphosting:backends:create   # first time: connect the GitHub repo, branch main
```
The first deploy of the v2 Firestore triggers may ask you to enable the Eventarc, Cloud Scheduler and Pub/Sub APIs. If it fails with an Eventarc permission error right after enabling them, wait a few minutes and run it again.

## 9. Local development and tests
| Task | Command |
|---|---|
| Dev server against the **emulators** (no Firebase project needed) | `.env.local`: `NEXT_PUBLIC_USE_EMULATORS=1`, then `npm --prefix functions run build` and `npx firebase emulators:start --only auth,firestore,functions --project demo-ripplewise`; in another terminal `npm run dev` |
| Dev server against the real project | fill `.env.local` (steps 3, 5, 6, 7), `npm run dev` |
| Unit tests (engine, format, data, functions logic) | `npm test` (includes `functions/src/*.test.ts`) |
| Firestore rules tests (starts the emulator itself) | `npm run test:rules` |
| Functions end-to-end smoke test | `npm --prefix functions run build`, then `npx firebase emulators:exec --only firestore,functions,auth --project demo-ripplewise "node functions/scripts/emulator-smoke.cjs"` |
| Type-check | `npm run typecheck` (app) · `npm --prefix functions run typecheck` (functions; install once with `npm --prefix functions ci`) |
| i18n completeness (keys, placeholders, plurals) | `npm run check:i18n` |

## 10. Not verifiable without the real project
FCM delivery and dead-token pruning, the 15-minute schedule on Cloud Scheduler (tested only in-process), App Check / reCAPTCHA, the Google sign-in popup/redirect, and the offline multi-tab cache in a real browser. Check these after the first deploy.
