# End-to-end tests

Not implemented. This document records the intended shape so the gap is explicit.

## Why not Playwright yet

The web app ships a service worker and a demo storage layer; a naive E2E run against `vite preview` would test the service worker as much as the product. The first E2E suite should run against the Firebase emulators with a seeded account.

## Suggested first suite

| Flow | Assertion |
| --- | --- |
| Sign in (demo) | Lands on Home; device registered |
| Send a summary request | Assistant bubble appears with a source label |
| Force `ONLY_ON_DEVICE` + research | Refusal card with `TASK_REQUIRES_CLOUD`; **no network request** to the AI endpoint |
| Agent run | Task appears, pauses at approval, resumes on approve, reaches `completed` |
| Memory add/delete | Row appears, then disappears; count updates |
| Reload | Conversation and memory persist |
| Offline | Cloud-only request refuses; local summary still works |

## Android

Use `androidx.compose.ui.test` with `createAndroidComposeRule`. Instrumented tests need a device or emulator with Play services; on-device inference assertions must be gated on `OnDeviceModelStatus.AVAILABLE` so the suite does not fail on unsupported hardware.
