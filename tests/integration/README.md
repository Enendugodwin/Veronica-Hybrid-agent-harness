# Integration tests

Placeholder for cross-client integration coverage. Nothing here runs by default.

## Intended scope

1. **Contract parity** — serialize a domain object in TypeScript and in Kotlin, write both to the Firestore emulator, assert the documents are byte-identical in shape.
2. **Routing parity** — generate the full input matrix (task × mode × availability × connectivity × turns × attachments) from one JSON fixture consumed by both test suites, so the two `resolveInferencePlan` implementations are compared case-by-case rather than by matching prose.
3. **Task handoff** — client A creates a task and approves a step; client B (second emulator session) must see the same status transition without polling.
4. **Conflict resolution** — two offline writers produce divergent versions; replay order must converge to the documented winner.

## Suggested runner

```bash
npx firebase emulators:exec --only auth,firestore "npm run test:integration"
```

with `@firebase/rules-unit-testing` for the rules assertions referenced in `docs/testing.md`.

## Prerequisite

A shared fixture file (`fixtures/routing-matrix.json`) so neither language owns the truth. This is deliberately not written yet: fabricating a matrix generator without the Firebase project would produce tests that look like coverage without being run end-to-end.
