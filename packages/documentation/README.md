# Product notes

Design and product decision records for Veronica. The engineering docs live in `/docs`.

## The one-sentence product

One assistant, one memory, one task list — running on your phone and in your browser, using your device's own model when it can and the cloud when it must.

## Non-goals (v1)

- Being a general-purpose automation tool over other apps.
- Being a chat toy. If Veronica cannot *do* the thing, she says so.
- Hiding where inference happened. Every answer carries its source.

## Decision records

### DR-1 — Share contracts, never UI

React and Compose are different tools with different idioms. Sharing a component library across platforms produces a web app that feels wrong on Android and a phone app that feels like a website. Sharing *contracts* keeps the product coherent without that cost.

Consequence: routing, models and tool definitions are duplicated — deliberately, with tests on both sides rather than a code generator. A generator was rejected because the Android types would still need hand-written Firestore mappers.

### DR-2 — Local-only is a refusal, not a preference

A "prefer local" setting that silently uses the cloud is a privacy lie. `ONLY_ON_DEVICE` therefore refuses cloud-only work with a code and a recovery hint. This costs a little usability and buys the only property that makes the switch meaningful.

### DR-3 — Tasks are first-class, not chat metadata

Chat sync is easy and almost useless for the stated goal ("start a task anywhere, continue elsewhere"). A task document carries the plan, step states, results, the active device and a version. The chat is a view onto the work, not the work itself.

### DR-4 — Demo mode ships

A submission that cannot be run without a billing account is a submission judges cannot evaluate. Demo mode is a labelled simulation with the same routing, storage interfaces and agent loop; only the model is fake, and the UI says so.

### DR-5 — The agent asks before it acts

Approval gates are the difference between an assistant and an uncontrolled process. The default is to pause. Users who trust the loop can turn the gates off per category.

## Open questions

1. Should memory extraction from conversations be opt-in per message, per conversation, or global? Current default: never automatic.
2. Should the task list be user-visible *and* agent-owned, or should agent tasks live in a separate queue?
3. How much of the cloud research step should be surfaced (sources, intermediate steps) versus summarised?
4. On devices without Nano, is "Cloud only" an acceptable steady state, or does the product need a cheaper local model for the offline promise?
