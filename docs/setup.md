# Setup

Two paths: **demo mode** (zero configuration, everything works locally) and **full setup** (real hybrid inference on Firebase AI Logic).

> **Already provisioned in this workspace:** project `veronica-dev` (region
> `europe-west1` for Firestore), apps `veronica-web`, `veronica-android`
> (`com.veronica.app`), `veronica-android-debug` (`com.veronica.app.debug`).
> `apps/web/.env.local` and `apps/android/local.properties` hold real values.
> Firestore rules are deployed. **Still console-only:** initialising Authentication,
> the Blaze upgrade, enabling AI Logic, creating the Storage bucket, and App Check keys.

---

## A. Demo mode — nothing to configure

```bash
npm install
npm run dev
```

- Web: http://localhost:5173 — sign in with any email and a 4+ character password. That creates a **local demo identity**; data stays in `localStorage`.
- Android: `cd apps/android && ./gradlew :app:assembleDebug && adb install -r app/build/outputs/apk/debug/app-debug.apk`. Same demo identity behaviour, data in DataStore.

In demo mode the UI shows a violet **"Simulated local"** badge, because the on-device engine is a rule-based simulation, not a model. The routing policy, memory, tasks, sync plumbing and approvals are all real.

---

## B. Full setup

### 1. Firebase project

1. Create a project at <https://console.firebase.google.com>.
2. Upgrade to the **Blaze** plan. Firebase AI Logic requires it (there is a no-cost tier for the API itself, but Blaze is a billing prerequisite).
3. Enable, in the console:
   - **Authentication** → Sign-in method → Email/Password (and Google if you want the web button).
   - **Firestore Database** → create in production mode, pick a region.
   - **Storage** → default bucket.
   - **App Check** → register reCAPTCHA Enterprise (Web) and Play Integrity (Android).
   - **Remote Config** → create a parameter `cloud_model` (string, default `gemini-2.5-flash`).
   - **AI Logic** → enable, and enable the **hybrid / on-device** capability for both apps.

### 2. Register the two apps in the same project

- **Web app** → copy the config values.
- **Android app** → package name `com.veronica.app` (add `com.veronica.app.debug` too if you want debug builds attested separately).

### 3. Web client

```bash
cp apps/web/.env.example apps/web/.env.local
```

Fill:

```dotenv
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=1:...:web:...

VITE_APPCHECK_RECAPTCHA_SITE_KEY=...   # leave blank to disable App Check locally
VITE_APPCHECK_DEBUG=0                  # set 1 to use the App Check debug provider
VITE_CLOUD_MODEL=gemini-2.5-flash
```

Then `npm run dev`. The top bar should switch from "Simulated local" to "Gemini Nano" (Chrome 139+ desktop with the Prompt API) or "Cloud only" (any other browser).

> **Chrome Prompt API requirements.** Desktop Chrome 139+, and the model must be present. If Chrome reports `downloadable`, the UI shows an **Enable on-device** button — the download must be triggered by a user gesture, which is why it is not automatic.

### 4. Android client

Either drop `google-services.json` into `apps/android/app/` (the plugin is applied automatically when that file exists), **or** use the runtime-options path so nothing secret is committed:

```properties
# apps/android/local.properties  (gitignored)
sdk.dir=C:/Users/you/AppData/Local/Android/Sdk
FIREBASE_API_KEY=...
FIREBASE_APPLICATION_ID=1:...:android:...
FIREBASE_PROJECT_ID=...
FIREBASE_GCM_SENDER_ID=...
FIREBASE_STORAGE_BUCKET=...
```

Build:

```bash
cd apps/android
./gradlew :app:assembleDebug
```

App Check on Android:
- Debug builds use the **debug provider** and print a token to Logcat (`DebugAppCheckProvider`). Register that token under App Check → Apps → Manage debug tokens, otherwise AI Logic calls are rejected once enforcement is on.
- Release builds use **Play Integrity**, which requires the app to be installed from Play (or an allow-listed build).

### 5. Deploy rules

```bash
npx firebase login
npx firebase use --add          # select your project, choose an alias
npx firebase deploy --only firestore:rules,storage:rules
```

Rules are the only server-side authorization; see [security.md](security.md).

### 6. Optional: local emulators

```bash
npx firebase emulators:start --only auth,firestore,storage
```

Then in `apps/web/.env.local`:

```dotenv
VITE_USE_EMULATORS=1
VITE_EMULATOR_HOST=127.0.0.1
```

The web client connects Auth → 9099, Firestore → 8080, Storage → 9199. Emulator data is ephemeral.

### 7. Deploy the web app

```bash
npm run build            # apps/web/dist
npx firebase deploy --only hosting
```

`firebase.json` serves `apps/web/dist` with an SPA rewrite, immutable caching for hashed assets, and `nosniff` / `DENY` frame headers.

For a hackathon submission the hosted URL should be publicly reachable and the demo account should not require payment. Consider seeding a demo user with a few memories and one completed task so judges see a populated product.

---

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Top bar says "Simulated local" after adding keys | `.env.local` not picked up | Restart `npm run dev`; Vite reads env at startup |
| `ON_DEVICE_UNAVAILABLE` | Chrome without Prompt API, or model not downloaded | Use a supported desktop Chrome, click **Enable on-device**, or switch to *Prefer cloud* |
| AI Logic `PERMISSION_DENIED` | App Check not attested | Register the debug token (debug) or verify Play Integrity / reCAPTCHA (prod) |
| Firestore `permission-denied` | Rules not deployed, or document shape rejected | `npx firebase deploy --only firestore:rules`; check the console rules playground |
| Android build fails on `google-services` | `google-services.json` present but malformed | Remove it and use `local.properties`, or re-download |
| Android: `on-device status unknown` | Device/OS without Nano support | Expected on emulators and most devices; cloud path is used |
| Gradle JDK error | JDK < 17 or a very new JDK | Set `JAVA_HOME` to JDK 17–21; the wrapper pins Gradle 8.14.3 |
| `npm install` engine warnings | Node < 22 for some transitive packages | Warnings only; the build targets Node 20.11+ |
