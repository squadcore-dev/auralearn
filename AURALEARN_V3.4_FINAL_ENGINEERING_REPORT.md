# AuraLearn V3.4 Final Engineering Report

**Date:** 2026-12-07  
**Overall disposition:** **Local automated checks PASS; not approved for production or controlled student testing.**

## Executive result

The existing application architecture was preserved. The Stage 1 per-document revision guard, Stage 2 UID-scoped realtime listeners, and post-write server-confirmation recovery remain in place. This audit added Emulator rules regressions for anonymous access and UID-spoofed profile operations, plus a Windows local quality-gate script. No production Firebase project, student record, rule deployment, index deployment, or migration was touched.

The automated evidence is useful but bounded: 15/15 Node tests, 21/21 Firestore Emulator tests, and 81/81 isolated browser-fixture assertions passed. The local browser harness previously exercised the production data-service and recovery modules against Firebase Emulators. No hosted Firebase, real Google sign-in, physical-device, or independent-device end-to-end synchronization test was performed.

**Do not represent cross-device synchronization as complete.** The current save path can partially commit multiple documents; stale revisions are rejected but not merged; there is no durable app-owned offline operation queue; and listeners cover only the currently loaded, capped account data. A reported hosted composite-index error remains unresolved in a controlled Firebase project.

## Architecture and data boundaries

| Data | Current persistence | Scope and limitation |
|---|---|---|
| Auth account metadata | `users/{uid}` | Firebase UID is the ownership key. Metadata is written after successful cloud recovery. |
| Student profile, learning preferences/history, weekly plan, XP and evidence logs | `users/{uid}/profile/main` | Cloud-backed. Bounded histories and app limits apply. |
| Language, provider selection, mode, task and context-sharing settings | `users/{uid}/settings/main` | Cloud-backed. Provider secrets are not included. |
| Courses/workspaces, completion/progress, assessment state/history | `users/{uid}/workspaces/{workspaceId}` | Cloud-backed and UID-scoped. The application limits loaded workspaces. |
| Concepts, knowledge state, evidence counters, review dates and notes | Workspace subcollections | Cloud-backed. Stage 1 revision checks are per document; no conflict merge exists. |
| Sessions and chat messages | Nested sessions/messages | Cloud-backed; only the configured recent-message/session limits are loaded and listened to. |
| Original course-file blobs and extracted course text | Browser IndexedDB | Device-local; does not transfer to a second device. |
| BYOK provider keys | Browser `localStorage`, namespaced by UID | Device-local and readable by code with same-origin access; keys are sent from the browser to provider endpoints. |
| Separate streak/achievement records | No distinct persistence model found | Not synchronized as a separate model. XP and learning evidence are persisted. |

`saveAppState()` writes profile/settings concurrently and then writes workspace records and sessions in sequence. Revision guards prevent a stale document from silently replacing a newer cloud revision, but this is not a multi-document transaction. Earlier writes may commit before a later write fails. A rejected local edit remains in the open tab; no durable queue guarantees it survives restart.

## Findings by severity

| Severity | Finding | Disposition |
|---|---|---|
| CRITICAL | No confirmed critical defect from the local source and Emulator evidence. | Not a production security certification. |
| HIGH | Independent-device account recovery and two-way synchronization are not demonstrated. | Genuine same-UID Phone A/Phone B or equivalent browser-profile test remains required. |
| HIGH | Offline app edits have no durable operation queue; stale writes have no merge workflow. | Do not blindly replay a saved whole-state snapshot. Design idempotent per-document operations and conflict reconciliation first. |
| HIGH | The prior hosted restore report cites a missing composite-index error. | Repository index definitions exist, but no controlled hosted project was used to verify deployment or recovery. |
| HIGH | New mastery still requires a trustworthy app-observable independent-evidence verifier. | Current behavior conservatively prevents model-only claims from granting new independent mastery/XP; this remains a student-testing blocker. |
| MEDIUM | BYOK keys live in browser storage and provider requests originate in the browser. | No service-account key was found; do not use privileged/shared keys. A backend proxy is required for centrally managed credentials. |
| MEDIUM | Revision checks are client-side and are not enforced by Firestore rules for older clients. | Consider a backward-compatible server-enforced version design; no schema or rules migration was made. |
| MEDIUM | Google auth, hosted rules/indexes, live providers, production service-worker behavior, HTTPS headers, and Android TWA association are not verified. | See the readiness checklist and security audit. |
| LOW | Course files and BYOK keys are device-local; some data types (e.g. distinct streaks/achievements) have no separate cloud model. | Document to learners and decide whether these data should synchronize. |

## Validation results

| Check | Result | Exact scope |
|---|---|---|
| Node regression tests | **PASS — 15/15** | Ten top-level `tests/*.test.mjs` files. |
| Firestore Emulator suite | **PASS — 21/21** | Isolated demo project `demo-auralearn-stage1`; includes transactions, listener behavior, server confirmation, ownership, anonymous denial, and UID-spoof denial. |
| Browser fixture | **PASS — 81/81** | `tests/audit-tests.html`; test mode blocks production storage, Firebase/Firestore traffic, and external AI providers. |
| Production data-service browser harness | **PASS — prior local Emulator run** | Same-browser emulator-auth save/refresh/recovery. Not Google sign-in or a second device. |
| Local quality gate | **PASS** | Node + Emulator tests, 36 JS/MJS syntax checks, JSON parsing, and PWA icon existence. |
| Hosted Firebase, Google sign-in, real providers, devices | **NOT TESTED** | No production or hosted test project was accessed. |

The gate can be run on Windows with:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\run-local-quality-gate.ps1
```

The execution-policy option applies only to that child PowerShell process. The gate is a local automated check, not a production-release approval.

## Files inspected

- Application and learning: `index.html`, `style1.css`, `app1.js`, `auralearn-prompt1.js`, `auralearn-v34-engine.js`, `learning-profile1.js`, `assessment-utils.mjs`, `gemini-interactions.mjs`, `ui-translations1.js`.
- Auth and persistence: `auth/auth-bootstrap.js`, `auth/auth-service.js`, `auth/sign-in-flow.mjs`, `auth/recovery-flow.mjs`, `auth/initial-save-policy.mjs`, `auth/data-service.js`, `auth/versioned-write.mjs`, `auth/versioned-document-write.mjs`, `auth/realtime-buffer.mjs`, `auth/realtime-events.mjs`, `auth/realtime-listeners.mjs`, `auth/realtime-state.mjs`, `session-message-deletion.mjs`.
- Firebase, security and PWA: `firebase.js`, `firebase-config.js`, `firebase.json`, `firebase.emulator.json`, `firestore.rules`, `firestore.indexes.json`, `sw1.js`, `manifest1.json`, `twa-manifest.json`, `RELEASE-GUIDE.md`.
- Tests: `tests/audit-app.html`, `tests/audit-isolation.js`, `tests/audit-tests.html`, `tests/audit-tests.js`, Node regression tests under `tests/`, `tests/emulator/package.json`, `tests/emulator/package-lock.json`, `tests/emulator/firestore.integration.test.mjs`, and `tests/emulator/production-save-harness.html`.
- Reports: `AURALEARN_V3.4_FULL_AUDIT_REPORT.md`, `AURALEARN_V3.4_REPAIR_REPORT.md`, `AURALEARN_V3.4_FINAL_TEST_REPORT.md`, `AURALEARN_V3.4_CROSS_DEVICE_SYNC_IMPLEMENTATION_REPORT.md`, and `AURALEARN_V3.4_REMAINING_TASKS.md`.

## Files changed in this audit pass

- `tests/emulator/firestore.integration.test.mjs` — added anonymous read/write and UID-spoofed profile access assertions.
- `tests/run-local-quality-gate.ps1` — added a fail-fast Windows local validation gate.
- `AURALEARN_V3.4_FINAL_ENGINEERING_REPORT.md` — created.
- `AURALEARN_V3.4_SECURITY_AUDIT.md` — created.
- `AURALEARN_V3.4_TESTING_READINESS_CHECKLIST.md` — created.
- `AURALEARN_V3.4_FINAL_TEST_REPORT.md`, `AURALEARN_V3.4_CROSS_DEVICE_SYNC_IMPLEMENTATION_REPORT.md`, `AURALEARN_V3.4_REMAINING_TASKS.md`, `AURALEARN_V3.4_REPAIR_REPORT.md` — updated current test totals/status.

No application behavior, Firestore schema, rules, indexes, or production data were changed in this audit pass.

## Remaining release blockers

1. Resolve and verify required composite indexes on an approved non-production Firebase project.
2. Run Google sign-in, sign-out, session persistence, expired-session and account-switch tests on supported browsers/devices.
3. Demonstrate same-account recovery and two-way synchronization in two independent environments.
4. Implement and test a durable offline operation queue and explicit conflict reconciliation without losing evidence, XP, assessment history, or deletions.
5. Test rules across all nested collections and verify chat deletion/retry and complete profile/progress restoration.
6. Complete live provider tests with non-privileged keys; choose BYOK-only disclosure or an authenticated server proxy.
7. Verify production security headers, service-worker update/offline behavior, privacy disclosures, and TWA Digital Asset Links using real signing data.
8. Complete accessibility/performance checks and design an independent-evidence verifier before controlled student testing.

See [the final test report](./AURALEARN_V3.4_FINAL_TEST_REPORT.md), [the security audit](./AURALEARN_V3.4_SECURITY_AUDIT.md), [the cross-device implementation report](./AURALEARN_V3.4_CROSS_DEVICE_SYNC_IMPLEMENTATION_REPORT.md), and [the readiness checklist](./AURALEARN_V3.4_TESTING_READINESS_CHECKLIST.md).
