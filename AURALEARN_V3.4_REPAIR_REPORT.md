# AuraLearn V3.4 Repair Report

**Date:** 2026-12-07  
**Baseline:** [`AURALEARN_V3.4_FULL_AUDIT_REPORT.md`](./AURALEARN_V3.4_FULL_AUDIT_REPORT.md) is the pre-repair audit. This report updates the status of its findings.

## Critical save-confirmation regression update

The reported `transactionOutcome: "committed"` plus `snapshotExists: true` and `mismatchFields: ["language"]` is a post-commit race, not a Firestore string transformation. `saveSettings()` normalizes language to a bounded string, and Firestore preserves that string. A transaction can commit one language and a second valid writer can update `settings/main` before the first writer's authoritative confirmation read. The app serializes its normal same-tab save queue; the exact ordering was reproduced in the Emulator with a second authenticated client. The hosted account was not inspected, so the identity of the competing writer cannot be established from the available runtime log alone.

The profile/settings/workspace/session/message/concept/note `setIfChanged()` path and the guarded `updateIfCurrent()` path share `auth/versioned-document-write.mjs`. They retain the Stage 1 transaction guard and confirm with `getDocFromServer()`. A failed or cache-backed confirmation remains `sync/write-committed-unconfirmed` and preserves the old baseline/pending payload for safe reconciliation. When an authoritative server snapshot exists but differs, the writer now records the latest server revision/signature, clears the obsolete pending confirmation, and raises `sync/conflict`; the UI requires reloading instead of retrying against the newer revision. It does not overwrite the latest cloud value or weaken stale-write checks. Development diagnostics log mismatch paths and expected/stored types only, never learner content or setting values.

The unconditional signed-in startup save was replaced with `auth/initial-save-policy.mjs`. Recovery now marks whether profile/settings initialization is genuinely needed; unchanged recovered accounts do not enqueue a save, while new/partial accounts and explicitly confirmed legacy imports still do. Normal user edits continue through the existing `saveState()` → `queueCloudSave()` path.

**Verification update (2026-12-07):** 17/17 top-level Node tests and 23/23 isolated Firestore Emulator tests passed, including two new tests for a later settings-language write during confirmation and resolution of an already-pending confirmation. `tests/run-local-quality-gate.ps1` also passed the full local test/syntax/JSON/manifest checks. The production browser harness passed against local Auth and Firestore Emulators: it exercised `dataService.saveAppState()`/`loadAccountForRecovery()`, initial cloud initialization, settings-only language changes with legacy-shaped profile data, the unchanged-account save policy, and same-browser reload recovery with the same Emulator UID. This did not use Google sign-in, hosted Firebase, or a physical device. Legacy-import behavior remains covered by the initial-save-policy unit test, not an actual browser import.

**Conflict recovery and language smoke test:** In the local `?auratest=1` browser fixture, invoked the production conflict handler and confirmed the error shows **Reload latest data**. Dismissing its confirmation kept the page and conflict state; accepting it reloaded the page and cleared the conflict state. After reload, the language selector reported English (`en`). This verifies the UI flow only; it is not a cloud recovery or real-account test. New/unset language preferences default to English, while an existing saved preference (including Turkish) is intentionally preserved; selecting English in the language control changes that account preference.

## Preference-triggered cloud-save regression

Changing language or AI settings calls `saveState()`, which queues the account save. The save path also checks the profile document. The previous baseline compared the raw Firestore profile with a cleaned write payload; older-but-supported profile fields stored as maps/lists can be parsed and re-serialized as strings, making an unchanged profile look edited. That could trigger an unnecessary guarded write to `users/{uid}/profile/main` and surface a revision conflict only after the learner changed a setting.

The profile and settings revision signatures now use the same normalized payload builders as writes, including parsing legacy JSON-shaped fields. Stable JSON key ordering is used for signatures and revision fingerprints. A settings-only edit therefore does not rewrite an unchanged profile, while legitimate profile edits still pass through the Stage 1 transaction guard. The UI also reports that account data is loaded and that changes sync after edits; it does not claim a live server-health check.

This regression was reproduced and verified with synthetic Auth/Firestore Emulator data in a local browser. The affected hosted account was not inspected, and the change has not been deployed.

## Executive result

The local changes address chat deletion, the generic assessment flow, unsafe same-origin code execution, the mobile sign-in decision, the Gemini summary key URL, and attachment limits. The browser-isolated regressions and Node tests pass.

**This is not a production or controlled-student-testing approval.** A deterministic verifier for independent learning evidence does not exist. To avoid false mastery, new model proposals are now treated as assisted evidence; this prevents new mastery/XP awards until a trustworthy app-side verifier is implemented. Hosted Firebase rules, Google sign-in, real-device persistence, and live providers remain unverified; local Emulator ownership isolation did pass.

## Findings and disposition

| Severity | Finding | Disposition |
|---|---|---|
| CRITICAL | Confirmed critical issue | **None confirmed by static review or isolated tests.** This is not a production security certification; live authorization was not exercised. |
| HIGH | Clearing a chat left persisted Firestore messages | **Fixed in client flow; emulator/live verification pending.** The app flushes pending saves, performs owner-checked deletion of message documents, resets session metadata only after deletion, and preserves local conversation state with an explicit error/retry message on failure. |
| HIGH | Assessment was a fixed generic self-report question | **Replaced with a limited source-recall assessment.** It requires course source text and a configured provider, validates the generated question against that source, checks the exact answer deterministically, and does not award mastery or XP. It is not a broad or free-response assessment. |
| HIGH | Model-provided independence could grant mastery | **Risk contained; capability remains blocked.** Model flags are not trusted as verification. New evidence is marked assisted and cannot establish independent mastery or XP. Existing mastery is not migrated or downgraded. A verified evidence design is still required. |
| MEDIUM | Learner JavaScript ran in the application origin | **Fixed and browser-tested.** Code runs in an opaque-origin sandboxed iframe with restrictive CSP; parent storage access and network connections are blocked. |
| MEDIUM | BYOK keys are stored in browser `localStorage` and sent directly to providers; Gemini summary key was in a URL | **Partially fixed.** The summary key is sent in `x-goog-api-key`, not the query string. Browser-held BYOK remains a risk; use only personal, non-privileged keys until a server-side proxy exists. |
| MEDIUM | Popup timeout could overlap redirect sign-in | **Fixed in flow selection.** Mobile platforms use redirect; desktop uses popup with redirect fallback only for popup-blocked errors. Real Firebase/device behavior remains untested. |
| MEDIUM | Multiple attachments could exceed mobile memory budgets | **Partially fixed.** Binary chat files are signature-checked and limited to 20 MB total. Actual uploads/provider limits and device memory were not tested. |
| MEDIUM | Sequential Firestore reads/writes; attachment serialization limits; production response headers; POST retry may duplicate provider work/cost | **Open.** These remain performance, reliability, and deployment-hardening tasks. |
| MEDIUM | TWA Digital Asset Links absent | **Open deployment requirement.** No package/signing fingerprint was invented and no `/.well-known/assetlinks.json` was added. |
| LOW | Incomplete Arabic/French static copy | **Partially open.** New flows are localized, but some existing installation/account text remains untranslated. |
| LOW | Modals lack complete dialog semantics and focus management | **Open.** Requires a dedicated keyboard/screen-reader accessibility pass. |
| LOW | Learning Snapshot storage wording is inaccurate | **Open.** Update the snapshot notice to match cloud-synced progress and browser-local course files/provider keys. |
| LOW | Local-only session-summary fallback was not disclosed | **Fixed.** The UI distinguishes local summaries from AI-generated summaries. |
| LOW | Legacy V3.2 prompt is loaded but unused | **Open.** Confirm compatibility intent before removing or repurposing it. |

## Implementation details

- **Chat deletion:** `app1.js`, `auth/data-service.js`, and `session-message-deletion.mjs` implement a retryable delete path. Workspace, session, and message ownership are checked; deletion proceeds in batches and verifies the collection is empty before resetting session metadata. Failed deletion keeps the conversation available and reports the failure. Busy deletion now gives a localized message.
- **Assessment:** `assessment-utils.mjs` validates the source-grounded multiple-choice item and scores the selected option. The app persists the active item, handles interrupted/completed attempts, asks for the selected response language, and explicitly avoids treating the result as mastery.
- **Learning integrity:** `app1.js` makes the provider’s independence claim advisory. The V3.4 engine’s diagnosis, scheduling, profile, planner, and mastery transition rules were retained; no engine simplification was made. Because no application-owned independence verifier exists, new independent evidence and related mastery rewards remain unavailable.
- **Authentication and account state:** `auth/sign-in-flow.mjs` and `auth/auth-service.js` select redirect on mobile and avoid a timeout race. `auth/auth-bootstrap.js` clears private state and reloads on account changes or invalid private state. These changes have mocked tests only.
- **Save confirmation and startup:** `auth/versioned-document-write.mjs` uses authoritative server confirmation, reconciles a confirmed superseding write to the latest revision, and reports a conflict rather than an ambiguous failure or unsafe retry. `auth/initial-save-policy.mjs`, `auth/auth-bootstrap.js`, and `app1.js` avoid the unchanged-account startup save while retaining new-account, partial-account, confirmed-legacy-import, and later-edit saves.
- **Privacy and execution:** `learning-profile1.js` no longer puts the Gemini summary key in the URL. The code lab sandbox was tested for parent-storage isolation and CSP-blocked network access.
- **Files and PWA:** Chat attachment signatures and aggregate size are validated. `firestore.rules` validates the persisted assessment fields. `sw1.js` is at cache version v23 and precaches the stable-signature module; existing authentication no-store behavior was preserved.
- **Errors and localization:** English, Arabic, and French strings cover the new assessment, attachment, local-summary, and chat-busy states.

## Files changed

**Created**

- `assessment-utils.mjs`
- `session-message-deletion.mjs`
- `auth/sign-in-flow.mjs`
- `auth/initial-save-policy.mjs`
- `auth/versioned-document-write.mjs`
- `auth/stable-json.mjs`
- `tests/assessment-utils.test.mjs`
- `tests/initial-save-policy.test.mjs`
- `tests/session-message-deletion.test.mjs`
- `tests/sign-in-flow.test.mjs`
- `tests/stable-json.test.mjs`
- `tests/emulator/production-save-harness.html`

**Modified**

- `app1.js`
- `auth/auth-service.js`
- `auth/auth-bootstrap.js`
- `auth/data-service.js`
- `auth/versioned-write.mjs`
- `firebase.emulator.json`
- `firestore.rules`
- `learning-profile1.js`
- `ui-translations1.js`
- `sw1.js`
- `tests/audit-tests.js`
- `tests/versioned-write.test.mjs`
- `tests/emulator/firestore.integration.test.mjs`
- `tests/learning-profile.test.mjs`

## Files inspected

Application and learning: `app1.js`, `auralearn-prompt1.js`, `auralearn-v34-engine.js`, `assessment-utils.mjs`, `gemini-interactions.mjs`, `learning-profile1.js`, `ui-translations1.js`, `index.html`, `style1.css`.

Authentication, data, and deployment: `auth/auth-bootstrap.js`, `auth/auth-service.js`, `auth/data-service.js`, `auth/sign-in-flow.mjs`, `auth/recovery-flow.mjs`, `auth/initial-save-policy.mjs`, `auth/versioned-document-write.mjs`, `auth/versioned-write.mjs`, `auth/stable-json.mjs`, `auth/realtime-listeners.mjs`, `auth/realtime-events.mjs`, `auth/realtime-state.mjs`, `auth/realtime-buffer.mjs`, `firebase.js`, `firebase-config.js`, `firestore.rules`, `firestore.indexes.json`, `firebase.json`, `firebase.emulator.json`, `sw1.js`, `manifest1.json`, `twa-manifest.json`, `RELEASE-GUIDE.md`.

Tests and prior report: `tests/audit-app.html`, `tests/audit-isolation.js`, `tests/audit-tests.html`, `tests/audit-tests.js`, `tests/assessment-utils.test.mjs`, `tests/emulator/firestore.integration.test.mjs`, `tests/emulator/production-save-harness.html`, `tests/gemini-interactions.test.mjs`, `tests/initial-save-policy.test.mjs`, `tests/learning-profile-regression.test.mjs`, `tests/learning-profile.test.mjs`, `tests/session-message-deletion.test.mjs`, `tests/sign-in-flow.test.mjs`, and the baseline audit report linked above.

The nine PNG assets were inventoried; manifest icon paths and service-worker asset references were checked for existence, not pixel-content audited. An unexplained root file named `=0` was identified but not modified.

## Security and deployment notes

- Browser-stored BYOK credentials remain accessible to scripts/extensions with access to the application origin. Do not enter privileged or organization-wide keys. A backend proxy with authentication, input validation, rate limiting, and secret management is not included.
- Firebase web configuration is public client configuration, not a service-account key. No service-account credential was found.
- Firestore rules compiled in the local Emulator and synthetic UID tests confirmed own-profile access and cross-UID read/update denial. Broader rule/assessment scenarios and hosted deployment remain unverified; deploy rules only after review and approval.
- No migration for existing student data was identified; older records receive defaults in the app. No production data was accessed or changed.
- No configured lint/type-check/build script was used. The Firebase CLI and Emulator were installed only under `tests/emulator` for isolated test runs; no production Firebase access or deployment occurred.
- No changes were committed.

## Verdict

The isolated local regressions pass, but **real student readiness is not established**. Keep the release limited to isolated/internal testing until the independent-evidence verifier is designed and Firebase Emulator, two-account isolation, persistence/deletion, live-provider, and physical-device tests pass. See [`AURALEARN_V3.4_FINAL_TEST_REPORT.md`](./AURALEARN_V3.4_FINAL_TEST_REPORT.md) and [`AURALEARN_V3.4_REMAINING_TASKS.md`](./AURALEARN_V3.4_REMAINING_TASKS.md).
