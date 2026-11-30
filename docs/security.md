# Security

## Threat model

Veronica holds personal memory, conversations and task history. The assets that matter:

1. **Content** — what the user told Veronica, and what she saved.
2. **Inference locality** — whether a given request left the device.
3. **Action authority** — what an agent may do without approval.

The adversaries considered:

| Adversary | Goal | Mitigation |
| --- | --- | --- |
| Another signed-in user | Read someone else's data | Per-user path + ownership check on every rule |
| A modified client | Write arbitrary fields, oversized payloads, spoofed ownership | Document shape validation in rules; `uid` must equal the path owner |
| A script hitting the API without the app | Bypass the UI | App Check attestation (reCAPTCHA Enterprise / Play Integrity) |
| A malicious/compromised dependency in the browser | Exfiltrate tokens or data | No third-party scripts; CSP-friendly build; tokens are Firebase-managed |
| A prompt-injection attempt via a document | Make the agent act off-device | Approval gates; `requireNetworkApproval`; local-only mode |
| An operator mistake | Leak secrets into git | `.gitignore` blocks `.env*`, `google-services.json`, `local.properties`, keystores; Android supports a no-`google-services.json` path |

Out of scope here: device compromise, a malicious Firebase project owner, and supply-chain attacks on Firebase itself.

## Authorization: rules, not client checks

Every document lives under `users/{uid}` and the rules require:

```js
request.auth.uid == uid
```

plus, per collection, a **field allow-list** (`keys().hasOnly([...])`), type checks, size caps, and enum membership. For example a memory must have a category in the four allowed values, content ≤ 20,000 characters, ≤ 24 tags, and a boolean `pinned`.

This matters because a client-side check is not a control. The rules are the control; the UI simply avoids offering impossible actions.

Notable invariants enforced server-side:

- A message must belong to the conversation in its path.
- A task must use a known `agent` and `status`.
- A device must be `web` or `android`.
- Settings documents may only contain their known keys.
- Anything not explicitly matched under `users/{uid}` falls through to `allow read, write: if false`.

## App Check

App Check is enforced at the Firebase service level, not in rules (rules cannot see the token). Enable enforcement in the console **after** every client is attested:

- Web: `ReCaptchaEnterpriseProvider` with `isTokenAutoRefreshEnabled: true`. A debug provider is available via `VITE_APPCHECK_DEBUG=1`.
- Android: `PlayIntegrityAppCheckProviderFactory` in release, `DebugAppCheckProviderFactory` in debug. The debug token printed in Logcat must be registered in the console.

If App Check is enforced before a client is attested, AI Logic and Firestore calls fail closed — which is the correct direction.

## Inference locality

Locality is a security property, not a performance setting:

- `ONLY_ON_DEVICE` never falls back. A cloud-only task under that mode is **refused**, never silently sent.
- A `private` memory record and the global local-only switch both force `ONLY_ON_DEVICE`.
- The reason string is rendered with the answer, so the claim is auditable by the user.
- The engine reports the **measured** source (`response.inferenceSource` on both platforms), not the requested one.

## Agent authority

- Tools declare scopes; anything off-device or messaging another person requires approval by default.
- `comms.draft` only drafts; it cannot send.
- A step that needs approval parks the whole task in `awaiting_approval` and stops executing.
- The agent cannot create new tools at runtime; the tool list is a closed enum in contracts.

## Secrets

| Secret | Where it lives | Committed? |
| --- | --- | --- |
| Firebase web config | `apps/web/.env.local` | No (`.env*` ignored, `.env.example` committed) |
| Android Firebase values | `apps/android/local.properties` | No |
| `google-services.json` | `apps/android/app/` | No |
| Service account keys | never in this repo | No |
| App Check debug token | Logcat → console | No |

Firebase web API keys are not secrets in the traditional sense (they identify the project), which is why the real protection is rules + App Check. Service account credentials, however, are secrets and must never be added.

## Data lifecycle

- **Export**: Settings → Export writes conversations, tasks, memory, devices and settings as JSON.
- **Delete**: individual memories and conversations are deletable; the cascade for a conversation deletes its messages in a batch.
- **Retention**: `retentionDays` is captured in settings; automatic pruning is **not implemented** (documented gap).
- **Local wipe**: demo mode can clear everything this browser stored.

## Known gaps

1. No rate limiting or abuse quotas beyond Firebase's own.
2. No PII redaction before cloud calls.
3. No encryption beyond Firebase's at-rest/in-transit defaults (no client-side E2E).
4. No audit trail of approvals persisted beyond the task document.
5. Retention pruning is not implemented.
6. Android does not yet request `POST_NOTIFICATIONS` at runtime (nothing sends notifications yet).

These are listed so they are decisions, not surprises.
