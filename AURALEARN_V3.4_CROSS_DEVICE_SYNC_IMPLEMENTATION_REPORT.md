# AuraLearn V3.4 Cross-Device Sync & Account Recovery Implementation Report

**Date:** 2026-12-07  
**Overall status:** **PARTIAL — Stage 1 revision checks and Stage 2 realtime listener behavior passed isolated Firestore Emulator tests; genuine device-to-device recovery is not verified.**

## Summary

The repository uses the Firebase Authentication UID as the owner key for Firestore paths and has an initial cloud restore path. Stages 1 and 2 were verified against a locally run Firestore Emulator using the isolated demo project `demo-auralearn-stage1`; no production Firebase project was accessed or changed. Emulator clients verified listener delivery, cleanup, UID switching denial, reconnection, and the Stage 1 transaction behavior. Independent device environments and a hosted Firebase test project were not available, so full app recovery and genuine device-to-device sync remain unverified.

The prior safe fix changed bootstrap ordering. Stage 1 adds a per-document optimistic revision check: the loaded document's server `updatedAt` value and a SHA-256 fingerprint of the document content are compared inside a Firestore transaction before updating or deleting it. Stage 2 adds UID-scoped Firestore listeners after authenticated recovery, applies accepted snapshots to local state, and defers them while local cloud writes are pending. The Emulator suite verified matching writes/deletes, stale-write rejection, concurrent contention, timestamps, missing/legacy timestamps, UID rules isolation, listener lifecycle, account switching denial, and reconnection. These protections do not merge rejected edits, provide a durable offline queue, protect against old clients bypassing transactions, or prove that the full app restores the same account on two independent devices.

## Root causes and findings

### Recovery and indexes

- `auth/auth-bootstrap.js` obtains the Firebase Auth UID and calls `loadAppState(uid, user)` before exposing `app1.js`.
- The initial `loadAppState` calls `getProfile`, `getSettings`, and `listWorkspaces` together. `listWorkspaces` issues `where("ownerId", "==", uid)` with `orderBy("updatedAt", "desc")`; Firestore needs the corresponding `workspaces` composite index.
- `firestore.indexes.json` already defines that index and the other compound query indexes. `firebase.json` maps both the rules and index files. A checked-in configuration does **not** deploy indexes to the Firebase project.
- The user's reported missing-index failure was not accompanied by a live SDK error URL or stack. The likely initial failing query is `listWorkspaces`; exact live-query attribution remains unverified.
- `ensureUserRecord` previously ran before cloud restoration. It only creates/updates `users/{uid}` metadata (not the learning profile), but could write metadata even when the subsequent restore failed. The new flow avoids that side effect.

### Identity, persistence, and scope

| Data | Current cloud location / local-only location | Owner and current save/restore behavior |
|---|---|---|
| Firebase account metadata | `users/{uid}` | Firebase Auth UID; `ensureUserRecord` updates email/display/photo/login metadata after successful load. |
| Learner profile, preferences, onboarding, weekly plan, XP and bounded XP/evidence logs | `users/{uid}/profile/main` | UID; saved by `saveProfile` through `saveAppState`, restored by `getProfile`/`loadAppState`. |
| Language, provider, mode, task and context-sharing settings | `users/{uid}/settings/main` | UID; saved/restored by `saveSettings`/`getSettings`. Provider secrets are excluded. |
| Workspaces/courses, active session, assessment state/history | `users/{uid}/workspaces/{workspaceId}` | UID; saved/restored by `saveWorkspace`/`getWorkspace`/`listWorkspaces`. |
| Concepts, knowledge state, evidence counters, review schedules and notes | Workspace `concepts` and `notes` subcollections | UID through parent path; saved/restored by `saveWorkspaceRecords`/`listWorkspaceRecords`. |
| Sessions and chat messages | Nested `sessions` and `messages` subcollections | UID through parent path; saved/restored by session/message methods. The app loads at most 20 recent messages per session. |
| Course file blobs and extracted course text | Browser IndexedDB | Device-local, keyed by UID/course; not transferred. Workspace metadata may retain `sourceFileName`. |
| BYOK provider keys | Browser `localStorage`, key namespaced by UID | Device-local and intentionally not uploaded; re-entry is required on another device. |
| Separate streak/achievement records | No distinct persistence model found | Not present as separate synchronized types; XP/evidence are persisted. |

Existing local-to-cloud migration is handled in `auth/auth-bootstrap.js`: only when no cloud profile/settings/workspaces exist, it offers a user-confirmed import of the browser legacy state. It records the legacy owner marker only after cloud saving completes and does not delete the original local state. Migration behavior was not changed or tested against a cloud environment in this pass.

### Stage 1 — UID-scoped per-document revisions

- Cloud documents remain granular at the existing Firestore document/subcollection level; no competing data store or schema field was introduced.
- A UID-scoped in-memory revision map records each loaded document's Firestore `updatedAt` server timestamp. The UID is part of every cache key.
- Every `saveAppState` document set now uses a Firestore transaction. New documents are create-only; existing documents are written only if their current `updatedAt` still matches the value loaded by this client.
- Explicit workspace/session/concept/note/message updates and deletes use the same compare-before-write approach.
- Successful writes refresh the local revision from Firestore. A stale baseline raises `sync/conflict`; the cloud value remains unchanged and the app reports the conflict instead of offering a futile retry.
- The revision map is cleared for that UID at the beginning of a full recovery load, so a reload establishes baselines from current cloud state rather than carrying stale revision metadata across recovery.
- A revision token includes the exact Firestore `updatedAt` seconds/nanoseconds and a SHA-256 fingerprint of document content excluding `createdAt`/`updatedAt`. Emulator tests confirmed that changed content with an identical timestamp is still rejected, timestamp nanoseconds are distinguished, and server timestamps resolve as Firestore `Timestamp` values. No revision field or schema migration was introduced.
- The guard is per document, not a transaction over the entire account. `saveAppState` can partially commit earlier documents before a later document conflicts or fails. Cross-document atomicity is not provided.
- `updatedAt` alone is not a monotonically increasing revision. The content fingerprint addresses same-timestamp content changes for this client-side check; it is not server-enforced. Older clients can bypass the guard, and clients with identical content have no meaningful conflict to distinguish. Server-side enforcement/version rollout remains deferred.
- Emulator testing exposed and fixed a null-timestamp comparison bug: a Firestore `Timestamp.isEqual(null)` call threw for legacy documents without `updatedAt`. Missing and string-valued legacy timestamps now compare safely and are covered by Emulator tests.

### Stage 2 — UID-scoped realtime synchronization

- `auth/data-service.js` creates Firestore `onSnapshot` listeners only for the authenticated UID. The listener tree covers the account profile and settings, the first 20 workspaces, each loaded workspace's concepts, notes, and 20 most-recent sessions, and the latest 20 messages for each listened-to session. Queries include the owning UID and relevant workspace/session IDs; course file blobs and BYOK credentials remain device-specific.
- `auth/auth-bootstrap.js` starts realtime listeners only after the account recovery completes and the app script loads. Starting again for the same UID is idempotent. Sign-out/private-session cleanup stops listeners; switching UIDs stops the previous connection before starting the next one.
- Listener callbacks are serialized so hashing/revision processing cannot reorder consecutive snapshots. Transient network interruption is handled by Firestore's listener reconnection. Terminal listener errors are surfaced in the app status; they do not crash the app.
- `auth/realtime-buffer.mjs` coalesces pending changes by stable record key. `app1.js` defers snapshot application while a debounced or in-flight local save is pending. Stage 1 revision baselines are accepted only after the snapshot is applied, so a deferred snapshot cannot silently advance a stale write's baseline. The losing edit is not automatically retried or merged.
- `auth/realtime-state.mjs` applies record-level updates without awarding XP. It deduplicates messages, XP/evidence logs, and assessment history; keeps XP, course completion, evidence counts, and `MASTERED` knowledge state monotonic; ignores child snapshots after their workspace is absent; and does not treat an initially missing document as a deletion.
- Emulator tests used separate authenticated Firestore clients with a synthetic UID. They verified cloud update delivery, duplicate-start prevention, unsubscribe cleanup, account switch cleanup and permission denial, and listener recovery after `disableNetwork`/`enableNetwork`. Node regressions cover buffer deferral/coalescing and learning-integrity state merges.
- Stage 2 does not implement offline operation queueing or conflict merging. Listener query caps match the current recovery page limits; older workspace/session/message records outside those limits are not live-subscribed. The Emulator tests do not exercise Google sign-in, the full auth/recovery/app bootstrap, hosted rules/indexes, or physical devices.

## Changes made

1. Added `auth/recovery-flow.mjs`:
   - Requires the authenticated user UID to match the UID being recovered.
   - Loads cloud state first and validates that the return is an object.
   - Calls `ensureUserRecord` only after successful loading/validation.
2. Updated `auth/auth-bootstrap.js` to use the recovery flow before exposing the app.
3. Added `tests/account-recovery.test.mjs` to cover successful ordering, failed cloud read, invalid restore result, and UID mismatch.
4. Added `auth/versioned-write.mjs` and tests for per-document transaction preconditions, concurrent stale writes, create races, stale deletes, and independent document updates.
5. Updated `app1.js` to show a conflict-specific message, hide a retry that would repeat the stale write, and warn that local edits remain only in the open tab.
6. Updated the final test report and remaining-task list with the current findings and truthful statuses.
7. Added an isolated Emulator configuration and 11 Firestore integration tests. Corrected the rules-test harness to use `RulesTestContext.firestore()` and fixed safe comparison for null/legacy timestamps.

### Files reviewed

- `AURALEARN_V3.4_FINAL_TEST_REPORT.md`
- `AURALEARN_V3.4_REMAINING_TASKS.md`
- `auth/data-service.js`
- `auth/auth-bootstrap.js`
- `auth/auth-service.js`
- `firebase.js`, `firebase-config.js`, and `firebase.json`
- `firestore.rules` and `firestore.indexes.json`
- `app1.js`, `learning-profile1.js`, and `auralearn-v34-engine.js`
- Existing Node tests for sign-in, learning profile, assessment, Gemini, and session-message deletion
- `auth/recovery-flow.mjs` and `tests/account-recovery.test.mjs`
- `auth/versioned-write.mjs` and `tests/versioned-write.test.mjs`
- `auth/realtime-buffer.mjs`, `auth/realtime-events.mjs`, `auth/realtime-listeners.mjs`, and `auth/realtime-state.mjs`
- `tests/realtime-sync.test.mjs`
- `firebase.emulator.json`
- `tests/emulator/package.json`, `tests/emulator/package-lock.json`, and `tests/emulator/firestore.integration.test.mjs`

### Stage 1 files modified

- `auth/auth-bootstrap.js`
- `auth/recovery-flow.mjs` (new)
- `auth/data-service.js`
- `auth/versioned-write.mjs` (new)
- `firebase.emulator.json` (new)
- `app1.js`
- `tests/account-recovery.test.mjs` (new)
- `tests/versioned-write.test.mjs` (new)
- `tests/emulator/package.json` and `tests/emulator/package-lock.json` (new)
- `tests/emulator/firestore.integration.test.mjs` (new)
- `AURALEARN_V3.4_CROSS_DEVICE_SYNC_IMPLEMENTATION_REPORT.md` (new)
- `AURALEARN_V3.4_FINAL_TEST_REPORT.md`
- `AURALEARN_V3.4_REMAINING_TASKS.md`

`firestore.rules`, `firestore.indexes.json`, and the learning engine were not changed. The repository already contains the relevant index definitions; deployment and rules validation remain external blockers.

### Stage 2 files modified

- `auth/auth-bootstrap.js`
- `auth/data-service.js`
- `auth/realtime-buffer.mjs` (new)
- `auth/realtime-events.mjs` (new)
- `auth/realtime-listeners.mjs` (new)
- `auth/realtime-state.mjs` (new)
- `app1.js`
- `tests/realtime-sync.test.mjs` (new)
- `tests/emulator/firestore.integration.test.mjs`
- `tests/emulator/package.json`
- `AURALEARN_V3.4_CROSS_DEVICE_SYNC_IMPLEMENTATION_REPORT.md`
- `AURALEARN_V3.4_FINAL_TEST_REPORT.md`
- `AURALEARN_V3.4_REMAINING_TASKS.md`

Stage 2 inspected the bootstrap/recovery flow, data-service persistence/cache methods, app save-generation and state-update paths, listener normalization and state merge helpers, Firestore indexes/rules, and existing Node/Emulator regression tests. No production rules, indexes, or data were deployed or changed.

## Index deployment

The repository contains five composite index definitions:

- `workspaces`: `ownerId ASC`, `updatedAt DESC`.
- `sessions`: `ownerId ASC`, `workspaceId ASC`, `updatedAt DESC`.
- `concepts` and `notes`: `ownerId ASC`, `workspaceId ASC`, `position ASC`.
- `messages`: `ownerId ASC`, `sessionId ASC`, `position DESC`.

No index was deployed or tested against a Firebase project. From the repository root, after selecting a **controlled test project**, deploy only its index definitions with:

```text
firebase deploy --only firestore:indexes --project <TEST_FIREBASE_PROJECT_ID>
```

No index or rules deployment was run. Emulator tests use a `demo-` project ID and local `127.0.0.1:8080`; Firebase CLI 15.38.1 and Firestore Emulator 1.22.0 were installed only for local testing.

## Synchronization and integrity status

- **Account recovery:** cloud read precedes account metadata update; full state restore still depends on deployed indexes and successful Firestore access.
- **Realtime updates:** implemented at the Firestore listener/local-state layer and verified with separate Emulator clients. This does not constitute end-to-end app or device verification. Debounced full-state save behavior remains; Stage 1 rejects stale per-document writes instead of merging them.
- **Conflict handling:** Stage 1 detects/rejects stale writes per document using Firestore transactions. It does not merge changes; the losing edit remains only in the open tab and the user must preserve it before reloading. The rule set does not enforce revisions, older clients can bypass the guard, and message IDs are position-derived (a collision is rejected, not merged).
- **Offline queue:** no app-owned durable outbox is implemented. Current queued save intent is in memory; failed saves surface an error/manual retry. Closing while offline can lose unsaved local edits. No persistent Firestore cache was enabled because blindly replaying old snapshots could increase stale-write risk without a conflict policy.
- **Account isolation:** paths and listener events are scoped by UID, the app verifies the active UID before applying events, and Firestore rules check `request.auth.uid == userId`. Emulator tests confirmed own-profile access, cross-UID read/update denial, old-listener cleanup, and a denied listener for the switched UID. Hosted rules and a real Firebase Auth account switch remain untested.
- **Mastery/XP integrity:** the learning engine has duplicate reward IDs and mastery safeguards, but persistence does not have a cross-device transaction/merge layer. Cross-device retry/concurrency behavior is not verified.
- **Sign-out:** private-session cleanup stops Firestore listeners and clears in-memory private globals; cloud data is not deleted by sign-out. Emulator unsubscribe behavior passed, but a real Firebase sign-out/account-switch flow was not run.

## Verification

| Test | Result | Notes |
|---|---|---|
| Node test suite | **PASS — 15 tests, 15 passed, 0 failed** | Ten top-level `tests/*.test.mjs` files; includes realtime-state/buffer regressions and learning, recovery, assessment, Gemini, sign-in, deletion, and revision tests. |
| Firestore Emulator integration suite | **PASS — 21 tests, 21 passed, 0 failed** | Firebase SDK 11.10.0, rules-unit-testing 4.0.1, Firestore Emulator 1.22.0; isolated `demo-auralearn-stage1`, local `127.0.0.1:8080`. Covers Stage 1 transaction/revision cases, Stage 2 listeners, post-write confirmation, and anonymous/UID-spoof rules denial. |
| JavaScript/MJS syntax | **PASS — 36 workspace JavaScript/MJS files** | Verified by the local quality gate; Emulator package manifests also parsed successfully. |
| Browser isolated regression suite | **PASS — 81 results** | Rerun locally after Stage 2. Forty isolated checks ran twice plus the repeat-run assertion; Firebase and provider traffic remained blocked. |
| Browser app startup | **PASS — isolated test fixture** | `tests/audit-tests.html`; app script and realtime modules loaded in test mode. This is not a normal Firebase-authenticated startup. |
| Local automated quality gate | **PASS** | `tests/run-local-quality-gate.ps1` runs Node and Emulator suites, JavaScript/MJS syntax checks, JSON parsing, and manifest icon checks; it exits nonzero on any failed command/check. It does not certify external services or devices. |
| npm audit for temporary Emulator test dependencies | **20 advisories reported (14 moderate, 6 high)** | Test-only dependencies; no production dependency manifest was changed. `superstatic@10` also reports Node 20/22/24 support while the environment has Node 26.11.1. |
| Live Firebase recovery and index behavior | **NOT TESTED** | No hosted Firebase project was accessed; indexes/rules were not deployed. |
| Genuine two-device same-UID recovery and sync | **NOT TESTED** | No independent devices/browser profiles used. |

## Required scenario status

| Scenario | Status | Actual result and remaining limitation |
|---|---|---|
| A — New phone recovery | **BLOCKED** | Missing deployed composite index blocks the user's reported restore. The code now avoids metadata writes when restore fails. No Phone A/Phone B test. |
| B — Two-way synchronization | **BLOCKED — genuine app/device E2E NOT TESTED** | Separate same-UID Emulator clients demonstrated live snapshot delivery and the app's buffer/state logic passed unit tests. The authenticated app bootstrap, cloud recovery across devices, and physical/browser-profile Phone A/Phone B scenario were not tested. |
| C — Reinstallation | **NOT TESTED** | UID-keyed cloud recovery path exists; no clean-device/reinstall test. |
| D — Offline recovery | **NOT TESTED — app-level queue absent** | Emulator listeners reconnected after network disable/enable, but there is no durable app outbox or offline operation replay. |
| E — Account isolation | **PASS — Emulator rules test only** | Synthetic UIDs verified that a user can read their own profile and another UID cannot read or update it. Full account-switch/browser-cache isolation is not covered. |
| F — Concurrent changes | **PASS — Emulator primitive only; merge NOT IMPLEMENTED** | Two Firestore clients using the same baseline produced exactly one successful update and one `sync/conflict`; stale writes/deletes preserved the cloud winner. Losing edits are not merged. No physical or browser-client contention test. |
| G — Legacy migration | **NOT TESTED** | Existing confirmation/owner marker path reviewed; no migration test with isolated cloud state. |
| H — Failure recovery | **BLOCKED** | An Emulator transaction against an unreachable local endpoint failed with `unavailable`, left cloud data unchanged, and a later write against the healthy Emulator succeeded. Unit tests confirm failed initial reads do not write metadata. Permission denial, actual missing-index response, timeout, partial writes, app closure, expired auth and account recovery retry remain untested. |

## Remaining work and limitations

1. Stages 1 and 2 passed their isolated Emulator suites. Follow-up rules coverage now includes anonymous access and UID-spoofed profile operations; current Emulator total is 21/21. Do not treat this as hosted-project or two-device verification.
2. Decide whether server-side revision enforcement is required for old cached clients. That requires a backward-compatible rules/schema rollout and migration plan; do not deploy without approval and Emulator tests.
3. Implement Stage 3 durable UID-scoped offline operations only after operations are idempotent and safe to replay; test app restart, long offline periods, and partial writes.
4. Implement Stage 4 conflict reconciliation/merging that preserves mastery evidence, unique XP rewards, assessment history, and deletion intent. A rejected stale write must not be blindly retried with a newer revision.
5. Test the authenticated app and same account on two independent device/browser environments, including initial restore, two-way edits, reinstall, and account switching. Until then, cross-device sync is not complete.
6. Course file contents and BYOK keys remain device-local by design in this implementation.
