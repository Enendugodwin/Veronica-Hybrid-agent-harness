# Veronica

**Your personal AI operating layer — one assistant, one memory, one task list, across Android and the web.**

Veronica is a hybrid-AI product built on **Firebase AI Logic**: Gemini Nano on-device when the hardware can do it, cloud Gemini when the task needs it, and an honest label on every answer saying which one ran.

- **Web client** — React 19 + TypeScript + Vite + Tailwind 4 (desktop workspace, PWA).
- **Android client** — Kotlin + Jetpack Compose + Firebase AI Logic hybrid (voice-first companion).
- **Shared contracts** — one TypeScript package defining inference routing, memory, tasks, devices and agent tools; mirrored in Kotlin and covered by tests on both sides.

---

## Live deployment

- **Web:** https://veronica-dev.web.app (Firebase Hosting, project `veronica-dev`)
- **Android:** `com.veronica.app.debug`, signed into the same project
- **Auth:** Email/Password and Google are enabled
- **Inference:** Firebase AI Logic, Gemini Developer API backend (`gemini-3.8-flash`),
  so it runs without a Blaze plan. On-device Nano is used when the device reports it.
  (`gemini-2.5-flash` is being retired for new projects — the model is set in
  `VITE_CLOUD_MODEL` / `CLOUD_MODEL`.)
- **Data:** Firestore `users/{uid}/…`, owner-only, validated per collection

A reviewer account exists for the demo. Ask the submitter for its password — it is
deliberately not written into this repository.

### What the shipped app does *not* do

It is a chat client with memory, tasks and hybrid routing. It has **no device tools**:
no timer, alarm, calendar, SMS, contacts, maps or notification access. Ask it to set an
alarm and it says so. A deterministic device-command layer exists in
`apps/android/.../device/` (parser, intents, notification listener) but is **not
installed in the recorded build**.

## Screens

| | |
| --- | --- |
| ![The phone, signed in and synced](docs/android-live-sync.png) | ![The web app, live](docs/web-live.png) |
| **Phone** — signed into the same account; the web conversation synced down | **Web** — https://veronica-dev.web.app, real Gemini replies |
| ![Alarms](docs/android-alarms.png) | ![Notifications](docs/android-notifications.png) |
| **Clock** — the device's own alarms (system app, not Veronica) | **Notification shade** — five real notifications |
| ![Message draft](docs/android-sms-draft.png) | ![Voice](docs/android-assistant.png) |
| **Messages** — draft prepared by handoff | **Assistant** — spoken replies, mic with auto-send |

## Recordings

- `docs/veronica-demo.webm` — 80 s, narrated, demo-mode UI.
- `docs/veronica-run.mp4` — 46 s, silent, emulator: alarms → notifications → draft → app.
- `docs/veronica-run2.mp4` — 25 s, silent, the same walk cut tighter.

## Demo — 80 seconds

[docs/veronica-demo.webm](docs/veronica-demo.webm) — narrated walkthrough of the phone app: the
one-tap demo entry, a real conversation, spoken replies, voice input, and an agent step waiting for
approval. The screenshots behind it are in `docs/`.

## Status (read this first)

This repository is a working, buildable implementation of the plan, with an honest line between "verified" and "scaffolded".

| Area | Status | Evidence |
| --- | --- | --- |
| Monorepo, shared contracts, workspace builds | **Done** | `npm run build`, `npm test` |
| Inference routing policy (4 modes, no silent fallback) | **Done** | 34 tests: `packages/contracts/tests/*` + `InferenceRouterTest.kt` |
| Web app: chat, agent mode, memory, tasks, devices, settings | **Done** | `apps/web`, 2 Playwright tests green |
| Web hybrid engine (Firebase AI Logic + Chrome Nano probe) | **Done, untested live** | Needs a Blaze project to execute |
| Android app: auth, chat, tasks/approvals, memory, devices, settings | **Done** | Builds + runs on Pixel 7 / API 36 emulator |
| Android hybrid engine (Firebase AI Logic + ML Kit Prompt API) | **Done, untested live** | Needs a real device with Gemini Nano |
| Firestore/Storage rules | **Done, untested against emulator** | `firebase/*.rules` |
| Demo mode (no Firebase project) | **Done** | Local store + clearly-labelled simulated engine |
| Voice output / input | **Done on both** — Web: Web Speech API (speak replies, mic auto-send). Android: `SpeechRecognizer` + `TextToSpeech`, spoken replies with a voice toggle | Feature-detected |
| Camera capture / vision input | **Web: done** (image attach). **Android: not yet** | — |
| Push notifications, FCM | **Not implemented** | Documented gap |
| PDF parsing | **Not implemented** (routing + UI ready, extraction missing) | Documented gap |
| Google integrations (Drive/Gmail/Calendar) | **Not implemented** | Deliberate: phase 8+ |

Two platform limits are encoded as architecture, not accidents:

1. On-device inference is **single-turn text (+ one image)**. Multi-turn chat, PDF, audio, video and tool calling are **cloud-only**.
2. Nano availability is **probed at runtime** on both clients. `ONLY_ON_DEVICE` **refuses loudly** instead of falling back — local-only is a privacy promise.

---

## Quick start (no Firebase project needed)

```bash
npm install
npm run dev          # http://localhost:5173
```

With no `.env.local`, the app runs in **demo mode**: storage is local to the browser and inference is a clearly-labelled simulated engine. Every screen, the router, the agent loop, approvals and memory work.

If Firebase keys are present but the project has no sign-in provider enabled yet, use **Continue in demo mode** on the sign-in screen. The web app signs in with a local identity; the Android app switches that device to the local graph and restarts into the assistant.

Run the tests:

```bash
npm test             # contracts + routing policy
npm run typecheck    # TypeScript, strict
```

Android (JDK 17+, Android SDK 36):

```bash
cd apps/android
./gradlew :app:assembleDebug        # Windows: gradlew.bat
./gradlew :app:testDebugUnitTest    # routing parity tests
```

Without credentials the Android app also runs in demo mode (DataStore + simulated engine). With credentials but no enabled auth provider, tap **Continue in demo mode** on the sign-in screen.

The phone build is voice-first: tap the mic, speak, and the finished phrase is sent without touching the keyboard. Replies are read aloud (toggle at the bottom of the Assistant screen) and can be stopped mid-sentence.

| Assistant | Listening | Demo entry |
| --- | --- | --- |
| ![Assistant](docs/android-assistant.png) | ![Listening](docs/android-listening.png) | ![Demo entry](docs/android-demo-entry.png) |

---

## Real hybrid inference

1. Create a Firebase project on the **Blaze** plan (AI Logic requires it).
2. Enable **Authentication** (Email/Password), **Firestore**, **Storage**, **App Check**, **Remote Config**, and **AI Logic**.
3. Register a **Web app** and an **Android app** in the same project.
4. Web: copy `apps/web/.env.example` → `apps/web/.env.local` and fill the values.
5. Android: either drop `google-services.json` into `apps/android/app/`, or put the values in `apps/android/local.properties`:

```properties
FIREBASE_API_KEY=...
FIREBASE_APPLICATION_ID=1:...:android:...
FIREBASE_PROJECT_ID=...
FIREBASE_GCM_SENDER_ID=...
FIREBASE_STORAGE_BUCKET=...
```

6. Deploy rules: `npx firebase deploy --only firestore:rules,storage:rules`.

Full walkthrough, including App Check and emulator setup: **[docs/setup.md](docs/setup.md)**.

---

## Repository layout

```
veronica/
├── apps/
│   ├── web/                  React + Vite client (PWA)
│   └── android/              Kotlin + Compose client
├── packages/
│   ├── contracts/            Shared TS types, zod schemas, routing policy (+ tests)
│   ├── prompts/              Shared persona and agent prompts
│   └── documentation/        Product/design notes
├── firebase/                 Firestore + Storage rules, indexes
├── docs/                     architecture, setup, security, testing
├── tests/                    integration + e2e notes
├── firebase.json
└── README.md
```

---

## How the pieces fit

**Routing.** `resolveInferencePlan()` is a pure function in `packages/contracts/src/routing.ts`, mirrored by `InferenceRouter` in Kotlin. It takes the task type, the user's mode, runtime availability, turn count, attachments and connectivity, and returns either a plan (`source`, `fellBack`, `reason`) or a refusal (`code`, `message`, `recovery`). Both clients render that `reason` next to the answer.

**Sync.** A conversation is shared, but so is the *task*: plan, per-step status, results, the device currently executing, and a version for conflict resolution. Firestore realtime listeners drive both clients, so a task started in the browser appears mid-flight on the phone.

**Agents.** One orchestrator: understand → plan → check permissions → select tools → execute → verify → synchronise → report. Tools are narrow and auditable (`memory.search`, `memory.write`, `tasks.create`, `research.web`, `docs.analyze`, `device.info`, `security.insights`, `comms.draft`). Anything irreversible or off-device requires approval; the task pauses in `awaiting_approval` until the user says yes.

**Privacy.** `MemoryRecord.sensitivity = "private"` and the global **local-only mode** both force on-device execution. Cloud-requiring work is then refused with an explanation instead of being sent.

---

## Design decisions worth arguing about

- **No UI sharing between clients.** React and Compose are different tools; sharing contracts instead of components is what prevents two drifting products.
- **On-device is not a fallback for quality.** It is chosen when the task fits its real limits. Pretending Nano can do multi-turn tool calling would produce a worse product and a dishonest demo.
- **Demo mode is a feature, not a shortcut.** A judge or contributor can clone this repo, run one command, and see the whole system — including the routing decisions — before provisioning anything.
- **Failures are visible.** Refusals carry a recovery hint; blocked/again-unsupported requests never silently succeed somewhere else.

---

## Licence and attribution

Original work for the #BuildHybridAI hackathon. Firebase, Gemini and Android are trademarks of Google LLC. No third-party component code is vendored in this repository.
