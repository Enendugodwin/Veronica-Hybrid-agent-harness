# Testing

## What runs today

```bash
npm test                 # 34 tests: routing policy + domain invariants
npm run typecheck        # strict TypeScript across contracts, prompts, web
npm run build            # production web build
npm run test:e2e         # 2 Playwright smoke tests against the real UI

cd apps/android
./gradlew :app:testDebugUnitTest   # 12 routing/parity tests
./gradlew :app:assembleDebug       # compile + package
```

## Current verification status

| Suite | Count | Result |
| --- | --- | --- |
| Contracts unit (vitest) | 34 | ✅ passing |
| Android unit (JUnit) | 13 | ✅ passing (see note below) |
| Web E2E (Playwright, demo mode) | 2 | ✅ passing |
| Android `assembleDebug` | — | ✅ APK builds (21.8 MB, debug) |
| Android install + launch on emulator | — | ✅ runs on Pixel 7 / API 36, demo mode |
| Android manual: sign-in → chat → routing badge | — | ✅ answered `on-device` for a single-turn summary |

## Bugs found by actually running it (and fixed)

1. **Every request routed to cloud on Android.** `isMultiTurn` was computed *after*
   the user message was persisted, so every request looked multi-turn, which makes
   on-device ineligible. Now "multi-turn" means *Veronica has already replied*.
   Fixed in `VeronicaViewModel.kt`, `VeronicaContext.tsx` and `Composer.tsx`.
2. **`research.web` demanded approval despite `requireNetworkApproval = false`.**   The scope was missing from `DEFAULT_GRANTED_SCOPES`, so the scope check forced a
   prompt that contradicted the setting. Fixed in `packages/contracts/src/agents.ts`.
3. **Refusal code contradicted its message.** Asking for research under
   on-device-only in an existing conversation reported `MULTI_TURN_REQUIRES_CLOUD`
   while the message said research needs cloud. Code precedence now matches the
   reason, in both languages.
4. **Android top bar collapsed** (`fillMaxSize(0.12f)` constrained width, not just
   height), hiding the screen title and truncating the status pill to "Si…".
5. **Pinned memories matched every query** (unit test caught it).
6. **Demo summariser returned raw text** for short inputs, with no `Summary:` marker.

## The brief's acceptance matrix, mapped

| # | Test | Expected | Where | Status |
| --- | --- | --- | --- | --- |
| 1 | Web authentication | Success | Manual, demo or Firebase | ✅ demo; Firebase path untested live |
| 2 | Android authentication | Success | Manual | ✅ demo; Firebase path untested live |
| 3 | Same account on both | Same identity | Firebase Auth, same project | ⏳ requires a project |
| 4 | Web conversation saved | In Firestore | Manual | ✅ demo store; Firestore path untested |
| 5 | Android conversation saved | In Firestore | Manual | ✅ demo store; Firestore path untested |
| 6 | Cross-device messages sync | Realtime | Two clients, one account | ⏳ requires a project |
| 7 | Cross-device task relay | Continues correctly | Start on web, open Android | ⏳ requires a project |
| 8 | Web local inference | Works on supported Chrome | Manual | ⏳ needs Chrome 139+ + Nano |
| 9 | Android local inference | Works on supported device | Manual | ⏳ needs a Nano-capable device |
| 10 | Cloud inference | Success | Manual | ⏳ requires a project |
| 11 | Local-only mode never silently falls back | Refusal | **Automated** | ✅ `routing.test.ts`, `InferenceRouterTest.kt`, `smoke.spec.ts` |
| 12 | Preferred local reports cloud fallback | `fellBack`, reason | **Automated** | ✅ both suites |
| 13 | Offline operation | Local features work | Manual (devtools offline) | ✅ demo mode is inherently offline |
| 14 | Reconnection syncs pending changes | Queue drains | Manual | ⚠️ Firestore offline cache; not exercised |
| 15 | Unauthorized access denied | Rules reject | Emulator + rules tests | ⚠️ rules written, not yet tested |
| 16 | App Check configured | Valid attestation | Console | ⏳ requires a project |

The honest summary: **policy is tested, infrastructure is not**. The routing guarantee is the part most likely to be quietly wrong, so it is the part with real coverage on both platforms.

## What the tests actually prove

`packages/contracts/tests/routing.test.ts`

- Every mode × availability × connectivity combination resolves deterministically.
- `ONLY_ON_DEVICE` is never satisfied by a cloud plan, across the full task matrix.
- `PREFER_ON_DEVICE` marks `fellBack` and explains *why*.
- Multi-turn, PDF/audio/video and cloud-only task types are refused locally with the right error code.
- Task-type heuristics and conflict resolution behave as specified.

`InferenceRouterTest.kt` — the same properties, from the Kotlin implementation, so the two clients cannot drift.

`packages/contracts/tests/domain.test.ts` — memory search ranking (including "a pinned row is not a match"), task progress, device liveness, message schema rejecting unattributable writes, path construction.

## Adding rules tests (recommended next)

`@firebase/rules-unit-testing` gives real coverage of the authorization story:

```bash
npm i -D @firebase/rules-unit-testing
npx firebase emulators:exec --only firestore "npm run test:rules"
```

Cases worth writing first:

1. User A cannot read or write `users/B/...` (expect `permission-denied`).
2. A memory with `category: "made-up"` is rejected.
3. A message whose `conversationId` does not match its path is rejected.
4. A task with `status: "exfiltrating"` is rejected.
5. A settings document with an unknown key is rejected.
6. Signed-out reads are rejected.

## Live-project smoke check

The Playwright suite is pinned to demo mode (`VITE_FORCE_DEMO=1`), so it never touches
a real project. To exercise the configured project instead:

```bash
npm run dev -w @veronica/web      # normal dev server, uses .env.local
node scripts/smoke-live.mjs you@example.com yourpassword
```

It reports the mode, the sign-in outcome (or the exact user-facing error), and — when
signed in — sends one message and checks that the exchange renders, which exercises
Auth → Firestore → inference routing in one pass.

## Android unit tests on this machine (JDK 23)

`gradlew :app:testDebugUnitTest` fails here with `Could not find or load main class Test`:
Gradle 8.14.3's test worker passes its classpath through an `@argfile` that the JDK 23
launcher mis-parses. It is a toolchain incompatibility, not a test failure — the test
classes compile fine.

Workaround used to verify them:

```powershell
cd apps/android
$cp = "app\build\tmp\kotlin-classes\debugUnitTest;app\build\tmp\kotlin-classes\debug;" +
      "<junit-4.13.2.jar>;<hamcrest-core-1.3.jar>;<kotlin-stdlib-2.4.21.jar>;<kotlinx-serialization-core-jvm.jar>"
java -cp $cp org.junit.runner.JUnitCore com.veronica.app.domain.InferenceRouterTest
# -> OK (13 tests)
```

CI avoids the issue entirely by running on Temurin JDK 21 (see `.github/workflows/ci.yml`).
Locally, use JDK 17–21 for the Gradle test task.

## Manual smoke script (5 minutes)

1. `npm run dev`, sign in with any demo account.
2. Send "Summarise this: …" → assistant answers; the footer says on-device (simulated) or cloud.
3. Switch the top-bar mode to **On-device only**, then ask a research question → a refusal card with `TASK_REQUIRES_CLOUD` and a recovery hint. **Nothing** was sent.
4. Settings → enable **Local-only mode** → the mode selector is replaced by a "Local-only" badge.
5. Turn on **Agent mode**, run "Research post-quantum TLS" → Tasks shows a plan; the `memory.write` step parks at **awaiting approval**; approving resumes and completes.
6. Memory → add an entry marked **private** → it renders with a `private` badge.
7. Devices → this browser is registered with probed capabilities.
8. DevTools → offline → send a cloud-only request → offline refusal, not a silent failure.

Then repeat 2–3 on Android with the same flow (no camera/voice there yet).
