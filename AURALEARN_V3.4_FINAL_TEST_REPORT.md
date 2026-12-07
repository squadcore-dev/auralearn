# AuraLearn V3.4 Final Test Report

**Date:** 2026-12-07

## Automated and local results

| Test | Result | Scope and limits |
|---|---|---|
| `node --test tests/*.test.mjs` | **PASS — 14 tests, 14 passed, 0 failed** | Includes six realtime buffer/state regressions plus assessment, recovery, versioned-write, Gemini, learning-profile/engine, deletion, and mocked sign-in tests. |
| Firestore Emulator integration suite | **PASS — 14 tests, 14 passed, 0 failed** | Firebase SDK 11.10.0, rules-unit-testing 4.0.1, Firestore Emulator 1.22.0; local Windows environment, isolated `demo-auralearn-stage1`, `127.0.0.1:8080`. Eleven Stage 1 tests and three Stage 2 listener tests; no production project/data used. |
| `node --check` for changed JavaScript/MJS | **PASS — 9 files** | Syntax only; Emulator package JSON and lockfile parse. No lint, type-check, or production build is configured. |
| Browser `tests/audit-tests.html` | **PASS — 81 results** | Rerun after Stage 2 using a local Node HTTP server and the isolated fixture. Forty checks ran twice plus the repeat-run assertion; no failures. Test mode blocks production localStorage, Firebase/Firestore network, and external AI providers. |
| Browser app startup | **PASS (test fixture)** | The test-only app and realtime modules loaded in a local browser. Not a normal Firebase-authenticated startup. |
| Browser code-runner isolation | **PASS (previous run)** | Parent storage access was denied; external `fetch` was blocked by the iframe CSP. The browser logged the expected CSP-blocked request errors. |
| Responsive/localization smoke | **PASS (limited; previous run)** | At 390×844, document width did not exceed the viewport for Arabic, English, or French; Arabic used RTL and English/French LTR. This is browser automation, not a physical-device test, and was not rerun after sync changes. |
| JSON and PWA assets | **PASS / NOT READY** | `firebase.json`, `firestore.indexes.json`, `manifest1.json`, and `twa-manifest.json` parse; all three manifest icons exist. `/.well-known/assetlinks.json` is absent. |
| Emulator test dependency audit | **20 advisories (14 moderate, 6 high)** | Reported by temporary Emulator test dependencies only; no production dependency manifest was changed. `superstatic@10` warns that it supports Node 20/22/24 while this environment uses Node 26.11.1. |

The browser suite uses synthetic data and blocks provider/Firebase traffic. Its results do not prove cloud persistence, account isolation, real provider responses, or production browser behavior.

## Requested behavior coverage

| Area | Result |
|---|---|
| Gemini parsing/request construction/history/attachment payload construction | **PASS — unit fixtures**; live API, rate limits, and provider account/model access not tested. |
| Greeting without subject routing | **PASS — isolated browser regression**. |
| Learning profile, planner, task routing, and V3.4 learning transitions | **PASS — unit/regression suites**. |
| Chat deletion/retry/owner checks | **PASS — helper tests and isolated browser flow**; **Firestore Emulator and refresh-after-cloud-delete NOT TESTED**. |
| Assessment question validation/scoring and no mastery award | **PASS — unit and isolated browser checks**; limited to source-grounded multiple choice. |
| Model-only independence cannot grant mastery/XP | **PASS — isolated regression**; genuine independent-evidence verification is still unavailable. |
| Code execution sandbox and attachment signature checks | **PASS — isolated browser regression**; actual file-picker uploads and provider submission not tested. |
| Account switching/private-state clearing and mobile sign-in selection | **Unit/static checks only**; not tested with real Firebase accounts or phones. |
| Recovery ordering | **PASS — Node unit tests**; verifies cloud state is loaded and minimally validated before user metadata is created, and a failed/invalid load causes no metadata write. No Firebase integration exercised. |
| Per-document stale-write protection | **PASS — Firestore Emulator and mocked tests**; matching updates/deletes succeed, stale writes/deletes conflict, same-baseline concurrent writers commit once, and content changes at an identical timestamp conflict. |
| Realtime state integrity | **PASS — Node regression tests**; XP/evidence/history/message entries are deduplicated, XP and mastery are not downgraded by snapshots, and pending local edits keep cloud changes buffered. |
| Realtime listener lifecycle/delivery | **PASS — Firestore Emulator**; same-account update delivery, duplicate start prevention, unsubscribe cleanup, account-switch denial, ordered consecutive snapshots, and reconnection after network interruption. No Firebase Auth sign-in flow was used. |

## Cross-Device Synchronization & Account Recovery

### Environment and data source of truth

This verification used the Windows workspace and a local Firestore Emulator against the isolated demo project `demo-auralearn-stage1`. Firebase CLI 15.38.1, Firestore Emulator 1.22.0, Firebase SDK 11.10.0, and rules-unit-testing 4.0.1 were used. No production Firebase account/project was accessed; no production rules or indexes were deployed. Phone A/Phone B and a hosted test project were not available. The earlier user-reported browser error was: “Firestore needs a composite index.” The initial `loadAppState` path first runs `listWorkspaces`, querying `ownerId == uid` ordered by `updatedAt DESC`; the corresponding composite index is declared in the repository, but its hosted deployment remains unverified.

The recovery sequence was hardened in the previous pass: AuraLearn reads and validates the UID-scoped cloud state before creating/updating root Firebase user metadata. If initial data loading fails (including an unavailable index), no user metadata write is attempted and the app remains gated.

Stage 1 compares the loaded document's exact `updatedAt` timestamp and SHA-256 document-content fingerprint inside a Firestore transaction before each update/delete. The fingerprint excludes `createdAt`/`updatedAt`, so same-timestamp content changes are detected without adding a schema field. Emulator tests verified nanosecond timestamp differences, resolved server timestamps, missing/string legacy timestamps, stale deletes, and concurrent same-baseline transactions. A null-`updatedAt` comparison bug exposed by the legacy test was fixed. This guard remains client-side; it does not merge losing edits, provide multi-document atomicity, or protect against old clients bypassing the transaction. Conflict UI warns that local edits have not been durably queued.

The Stage 1 transaction/rules tests and Stage 2 listener tests passed 14/14 against the local Firestore Emulator. Stage 1's offline failure case used an unreachable local endpoint, asserted an `unavailable` transaction error, verified the cloud value remained unchanged, and then confirmed a write could succeed against the healthy Emulator endpoint. Stage 2 used separate authenticated Emulator clients with a synthetic UID to observe profile changes, tested callback ordering and listener cleanup, simulated account switching (the UID A client was denied access to UID B paths), and disabled/re-enabled network to verify listener reconnection. These are SDK/Emulator tests, not physical-device or end-to-end app sign-in tests.

Stage 2 starts listeners only after authenticated recovery and app-script loading. It listens to the profile/settings, currently loaded workspaces and their concepts/notes/sessions, and the latest 20 messages per listened-to session. Incoming snapshots are serialized, buffered by record key, and applied only when no local save is pending. Stage 1 revision baselines update only after application acceptance. Mastery, XP, evidence, assessment history, and message records use monotonic/deduplicating state merges; snapshots do not award XP. Permission errors surface in app status. Firestore handles transient reconnection. Offline operation queueing and conflict merging were explicitly not implemented.

Emulator case results: **PASS** matching-revision update; **PASS** stale update rejection with local draft retained; **PASS** matching-revision delete; **PASS** stale-delete rejection; **PASS** concurrent same-baseline updates commit once and reject the retried stale writer; **PASS** missing-document update/delete rejection and create-only write; **PASS** server timestamp resolution and nanosecond precision; **PASS** changed content with an identical timestamp is rejected; **PASS** missing/string legacy `updatedAt` handling; **PASS** unavailable-endpoint transaction failure, unchanged cloud value, and successful write through the healthy Emulator; **PASS** own-UID access and cross-UID read/update denial under the repository rules.

| Persistent data | Current storage and ownership | Cross-device status/limitations |
|---|---|---|
| Firebase account record | `users/{uid}`; Firebase Auth UID is the owner key | Same Google account should resolve to the same UID. Sign-in itself was not tested live. |
| Student profile, learning preferences/history, onboarding, weekly plan, XP and evidence logs | `users/{uid}/profile/main` | Loaded/saved with the account profile and now listened to in realtime. Logs are bounded; Stage 1 revision checks remain client-side, with no server-enforced version. |
| Language, provider, mode, task and context-sharing settings | `users/{uid}/settings/main` | Cloud-backed and listened to in realtime; BYOK provider secrets are excluded. |
| Courses/workspaces, completion counts, active session, assessment state/history | `users/{uid}/workspaces/{workspaceId}` | Cloud-backed and UID-scoped; the first 20 loaded workspaces are listened to. |
| Concepts, knowledge states, review schedules, notes | Workspace `concepts` and `notes` subcollections | Cloud-backed and listened to for loaded workspaces; no conflict merge is implemented. |
| Sessions and chat messages | Nested `sessions` and `messages` subcollections | Cloud-backed; latest 20 sessions/messages are listened to, not an unlimited transcript. |
| Original course file blobs and extracted course text | Browser IndexedDB, keyed by UID and course | **Device-specific; not synchronized.** Re-upload files on another device when source material is needed. |
| Provider API keys | Browser `localStorage`, keyed by UID | **Device-specific; not synchronized.** |
| Streaks/achievements | No separate persisted streak/achievement model found | Not currently synchronized as distinct data types. XP and learning evidence are persisted. |

### Scenario results

| Scenario | Status | Environment, data, and observed result | Loss/duplication/delay | Relevant code and limitation |
|---|---|---|---|---|
| **A — New phone recovery** | **BLOCKED** | No two-phone test. User's Chrome reached the Firestore load stage but stopped on a missing composite index. Expected account profile, settings, courses, concepts, progress, sessions and chat could not be inspected. Unit coverage confirms failed loads do not write user metadata first. | No cloud data loss was observed, but recovery is unverified. No sync duration measured. | `auth/auth-bootstrap.js` (`handleAuthState`), `auth/recovery-flow.mjs` (`loadAccountForRecovery`), `auth/data-service.js` (`loadAppState`), `firestore.indexes.json`. Deploy indexes to a controlled test project and test the same UID. |
| **B — Two-way synchronization** | **BLOCKED — genuine app/device E2E NOT TESTED** | Separate same-UID Emulator clients demonstrated live profile update delivery; Node tests covered app buffer/state handling. Firebase Auth, the full recovery/bootstrap path, and independent Phone A/Phone B environments were not exercised. | The tested Emulator update was delivered once in order. No real-device delay/loss measurement. A stale local write still conflicts rather than merging, and unsaved edits are not durably queued. | `auth/realtime-listeners.mjs`, `auth/realtime-events.mjs`, `auth/realtime-state.mjs`, `auth/realtime-buffer.mjs`, `auth/data-service.js`, `auth/auth-bootstrap.js`, `app1.js`. |
| **C — Reinstallation/recovery** | **BLOCKED / NOT TESTED** | No safe test account or reinstall environment. Static code loads profile/settings/workspaces by authenticated UID and does not use a device ID as the cloud owner. | No result measured. | `auth/data-service.js` (`userDoc`, `requireUid`, `loadAppState`). Requires deployed indexes and a clean, isolated test account. |
| **D — Offline and recovery** | **NOT TESTED — app-level queue absent** | Emulator snapshot listeners reconnected after disabling/re-enabling the listener client's network. No app-owned offline operation queue, restart replay, or real-device offline edit was tested. | No app-level offline data-loss result measured. The existing debounced save can still fail and needs manual retry. | `auth/realtime-listeners.mjs`, `app1.js`; Stage 3 offline queue remains. |
| **E — Account isolation** | **PASS — Emulator rules/listener scope only** | Synthetic UID A could read its own profile; cross-UID read/update were denied. During a simulated switch, UID A's listeners were stopped and its credentials received `permission-denied` for UID B paths; no UID A snapshot was delivered as UID B. Actual Firebase Auth account switching and browser cache isolation were not tested. | No cross-user data was exposed in these Emulator checks. Real account/device result not measured. | `firestore.rules`, `auth/realtime-listeners.mjs`, `auth/realtime-events.mjs`, `tests/emulator/firestore.integration.test.mjs`. No rules were deployed. |
| **F — Simultaneous updates** | **PASS — Emulator primitive only; merge NOT IMPLEMENTED** | Two Firestore SDK clients using one baseline yielded exactly one committed update and one `sync/conflict`; stale writes/deletes left the newer cloud value intact. | No duplicate commit in tested case. The losing edit is not merged; multi-document saves may partially commit. No physical/browser clients tested. | `auth/data-service.js`, `auth/versioned-write.mjs`, `tests/emulator/firestore.integration.test.mjs`. |

Scenarios E and F have Emulator-only PASS results. The listener update-delivery primitive also passed with two separate Emulator clients, but this does not demonstrate independent-device recovery or authenticated app-to-app synchronization. During the reported missing-index failure, bootstrap stops before loading `app1.js`; it does not create an empty learning profile or run a learning-state save.

See [`AURALEARN_V3.4_CROSS_DEVICE_SYNC_IMPLEMENTATION_REPORT.md`](./AURALEARN_V3.4_CROSS_DEVICE_SYNC_IMPLEMENTATION_REPORT.md) for the implementation scope, complete A–H status, migration notes, and deployment/test blockers.

## NOT TESTED

- Google sign-in, sign-out, session restoration, expired sessions, and Firebase auth failures on a configured project or physical Android/iOS device. The mobile redirect selection has mocked coverage only.
- Hosted Firestore rule/index deployment, real Firebase account read/write isolation, persistence across browser refresh, and cloud deletion/retry. Emulator rules compilation and synthetic UID isolation did pass.
- Live Gemini, OpenAI, Claude, Copilot/Azure, or Groq/OpenRouter calls; real multimodal audio/video; provider CORS, rate limits, timeouts, and cost behavior.
- Real browser file uploads/parsing at size limits and mobile memory behavior.
- Production service-worker install/update, offline behavior, cache safety for private data, HTTPS deployment, and actual response security headers.
- TWA verification, signed Android artifact, Digital Asset Links association, accessibility audit, screen-reader/keyboard testing, and performance profiling.

## Test conclusion

Local Node, isolated browser, and Firestore Emulator status are **PASS**. Hosted-project and independent-device end-to-end status are **NOT TESTED**. Do not interpret Emulator coverage as proof of same-account two-device recovery, full app synchronization, production rules/index deployment, provider behavior, or physical-device behavior. Offline queueing and conflict merging remain future stages; the independent-evidence limitation remains a controlled student-testing blocker.
