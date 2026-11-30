# Architecture

## 1. Shape of the system

```
┌───────────────────────────┐        ┌───────────────────────────┐
│  Web client (React 19)    │        │  Android client (Compose) │
│                           │        │                           │
│  features/*               │        │  ui/screens/*             │
│  state/VeronicaContext    │        │  VeronicaViewModel        │
│  ai/HybridEngine          │        │  inference/HybridEngine   │
│  ai/orchestrator          │        │  agents/AgentEngine       │
│  ai/tools                 │        │  data/VeronicaRepository  │
└────────────┬──────────────┘        └────────────┬──────────────┘
             │                                     │
             │  shared contracts (TS ↔ Kotlin)     │
             ▼                                     ▼
┌─────────────────────────────────────────────────────────────────┐
│ Firebase AI Logic                                               │
│   on-device: Gemini Nano (Chrome Prompt API / ML Kit Prompt)    │
│   cloud:     Gemini via Firebase AI Logic                       │
└────────────┬────────────────────────────────────────────────────┘
             │
             ▼
┌─────────────────────────────────────────────────────────────────┐
│ Firestore (per-user)   Auth   Storage   App Check   Remote Config│
└─────────────────────────────────────────────────────────────────┘
```

The two clients share **contracts, not code**. React and Jetpack Compose have different strengths; the risk being managed is product drift, and that is addressed by a single TypeScript package (`packages/contracts`) whose decisions are mirrored and tested in Kotlin.

## 2. Layers, and what each one is allowed to know

| Layer | Web | Android | Responsibility |
| --- | --- | --- | --- |
| Domain contracts | `packages/contracts` | `domain/*.kt` | Types, wire values, routing policy, task conflict rules |
| Persistence | `data/firestoreBackend` / `localBackend` | `data/FirestoreRepository` / `LocalRepository` | Realtime collections, identical document shape |
| Inference | `ai/firebaseProvider` / `demoProvider` | `inference/FirebaseInferenceBackend` / `DemoInferenceBackend` | One job: call the model with a source already chosen |
| Routing | `ai/hybrid.ts` | `inference/HybridEngine.kt` | Decide source, enforce local-only, record fallback + reason |
| Agency | `ai/orchestrator.ts`, `ai/tools.ts` | `agents/AgentEngine.kt` | Plan, permissions, execution, verification |
| Presentation | `features/*` | `ui/screens/*` | Render state; never contains policy |

A backend never re-routes. A screen never contains policy. That is what keeps "where did this answer come from?" answerable.

## 3. Hybrid inference policy

The capability matrix (identical in both languages):

| Task | Local capable | Default |
| --- | --- | --- |
| summarize, classify, extract_tasks, rewrite | yes | prefer on-device |
| sensitive | yes | **only** on-device |
| vision (single image) | yes | prefer on-device |
| research | no — live retrieval + multi-step | prefer cloud |
| chat (multi-turn) | no — turn state is cloud-only | prefer cloud |
| document_analysis | no — PDF is cloud-only | prefer cloud |
| tool_calling | no — function calling is cloud-only | prefer cloud |

Resolution:

```
ONLY_ON_DEVICE   available && capable ? ON_DEVICE : REFUSE(code)
PREFER_ON_DEVICE capable             ? ON_DEVICE
                 offline             ? REFUSE(OFFLINE_CLOUD_UNAVAILABLE)
                 otherwise           ? CLOUD (fellBack = true, reason)
PREFER_IN_CLOUD  online              ? CLOUD
                 offline && capable  ? ON_DEVICE (fellBack = true)
                 otherwise           ? REFUSE(...)
ONLY_IN_CLOUD    online              ? CLOUD : REFUSE(OFFLINE_CLOUD_UNAVAILABLE)
```

`ONLY_ON_DEVICE` is never satisfied by a cloud call, for any task type — a property asserted by a loop over the whole matrix in both test suites.

Additionally, an on-device **call failure** under `PREFER_ON_DEVICE` retries in cloud and marks `fellBack = true` with the failure text. Under `ONLY_ON_DEVICE` it returns the error.

## 4. Memory model

Four categories only: `conversation`, `preference`, `project`, `knowledge`.

- Nothing is promoted to long-term memory implicitly. Writes are explicit (user action or an approved agent step).
- `sensitivity: "private"` marks a record for on-device-only handling.
- Search is deterministic keyword ranking (`searchMemories`) so both clients agree; an AI re-ranker is a future layer, not a dependency.
- Everything is exportable and deletable from Settings.

## 5. Tasks and cross-device handoff

A `VeronicaTask` carries `steps[]` with per-step status, output and error, plus `activeDeviceId` and a monotonic `version`.

- Both clients subscribe to `users/{uid}/tasks`.
- Starting a task on one device and opening the other shows the same step, the same result, and the same pending approval — because the *task document* is the shared state, not the chat transcript.
- Offline edits are replayed by Firestore's local cache (web uses `persistentLocalCache` with multi-tab support).
- `resolveTaskConflict()` defines the merge rule when two divergent edits exist: a terminal status wins; otherwise higher `version`; then newer `updatedAt`; then `originDeviceId` for determinism.

## 6. Agent execution

```
understand → plan → permissions → tools → execute → verify → synchronise → report
```

- **Planner**: cloud model with a JSON contract when Firebase is configured; deterministic heuristic planner otherwise (and as a fallback when the model returns malformed JSON).
- **Permissions**: `TOOLS` declares scopes and `requiresApproval`. `stepNeedsApproval()` adds user preferences (`requireMemoryApproval`, `requireNetworkApproval`).
- **Pause/resume**: an unapproved step flips the task to `awaiting_approval` and returns. Approving resets the step to `pending` and re-enters the executor.
- **Verification**: each tool returns text *and* the step is marked `done`/`failed`; a failed step fails the task but keeps prior outputs.

## 7. Failure modes that are designed, not discovered

| Failure | Behaviour |
| --- | --- |
| Nano absent | `onDevice.available = false`; UI shows "Cloud only"; `PREFER_*` falls back with a reason |
| Nano needs download | `downloadRequired = true`; explicit "Enable on-device" action (Chrome requires a user gesture) |
| Offline + cloud-only task | Refused, `OFFLINE_CLOUD_UNAVAILABLE`, with reconnect hint |
| Local-only + cloud-only task | Refused, `TASK_REQUIRES_CLOUD`, never sent |
| Provider throws mid-stream | Cloud retry only under `PREFER_ON_DEVICE`; otherwise surfaced |
| Malformed planner JSON | Falls back to the heuristic plan |
| Firestore listener error | Collection empties and logs; the app remains usable |
| No Firebase project | Demo mode: local store + simulated engine, clearly labelled |

## 8. What is deliberately not here

- FCM push, background workers, and notification deep links (Android).
- PDF text extraction (routing and UI exist; the parser does not).
- Google Workspace integrations.
- On-device streaming (not supported by the local model path today).
- Any autonomous action that leaves the device without explicit approval.
