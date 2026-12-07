# AuraLearn V3.4 Remaining Tasks

This list reflects the gaps that remain after the local repair and Stages 1–2 Emulator verification. Do not use production student data for validation.

## Required before controlled student testing

1. **Design a trustworthy independent-evidence verifier (HIGH).** Define app-observable assistance/hint state and deterministic eligibility rules. Until verified, new chat responses must not grant independent mastery/XP. Add regressions for assisted answers, repeated evidence, summative attempts, and existing mastered concepts.
2. **Complete Firestore rules and data-flow validation (HIGH).** The current `firestore.rules` compiled in the local Emulator; synthetic UID tests confirmed own-profile access, cross-UID read/update denial, anonymous read/write denial, and UID-spoofed profile create/update denial. Still test broader owner/path mismatches across all nested collections, assessment persistence, profile/progress restoration, chat clear → reload → empty, and partial-delete failure/retry. Deploy rules only after review and approval.
3. **Test Google sign-in on real devices (HIGH).** Use synthetic accounts on Android and iOS. Verify mobile redirect, authorized domains, callback/redirect completion, sign-out, refresh/session restoration, popup fallback on desktop, and expired/error sessions.
4. **Run live provider tests safely (HIGH).** Use non-privileged, limited BYOK keys. Verify each configured provider’s model/access, response parsing, timeout/rate-limit errors, conversation history, attachments, and Arabic/English/French prompts. Never expose or log keys.
5. **Complete cross-device recovery and synchronization (HIGH).** The auth bootstrap loads and validates UID-scoped cloud state before writing root user metadata. Stages 1–2 and the save-confirmation regression suite pass 21 isolated Firestore Emulator tests: transaction preconditions, stale-write/delete rejection, same-baseline concurrency, timestamp/legacy values, rules isolation (including anonymous and UID-spoof denial), realtime delivery/order, listener cleanup, UID-switch denial, reconnection, authoritative post-write confirmation, and uncertain-commit reconciliation. A local browser harness also exercised production `dataService.saveAppState()`/`loadAccountForRecovery()` through the Auth and Firestore Emulators, including a same-browser refresh and recovery. No hosted-project or genuine two-device test has been done. Next, implement Stage 3's durable UID-scoped offline queue only after operations are safe to replay; then design Stage 4 conflict reconciliation/merging. Do not retry stale writes blindly, and ensure simultaneous message appends cannot collide. Test separate browser/device profiles for recovery, reinstall, actual Google account switching/isolation, offline edits/restart, and two-way updates; complete at least one genuine same-account two-device end-to-end test before calling sync ready.

## Required before production

6. **Choose the key architecture (HIGH).** Browser BYOK remains stored in `localStorage` and sent directly to providers. Keep this explicit and restricted to personal, non-privileged keys, or implement an authenticated server proxy with validation, rate limiting, and managed secrets before offering shared credentials.
7. **Deploy and verify browser security headers (MEDIUM).** Inspect the actual HTTPS response and configure a suitable CSP and complementary headers at the host/CDN. The code-runner iframe CSP is not a substitute for application response headers.
8. **Verify PWA/offline behavior (MEDIUM).** Test service-worker install, update from v21, old-cache cleanup, offline launch, and that auth/private Firestore data is not cached or exposed. Repeat on supported mobile browsers.
9. **Complete TWA setup only with real signing data (MEDIUM).** Build/sign the Android package, obtain its actual certificate SHA-256 fingerprint, publish the matching `/.well-known/assetlinks.json` at the host root, and verify association. Do not invent package or signing values.
10. **Test chat attachment boundaries (MEDIUM).** Exercise real PDF/DOCX/PPTX/TXT/MD/MP3/MP4 selection, invalid signatures, the 20 MB aggregate cap, extracted-text serialization near Firestore rule limits, provider rejection paths, and low-memory phones.
11. **Run accessibility and performance checks (MEDIUM/LOW).** Check dialogs for semantics and focus management, keyboard/screen-reader operation, contrast, RTL/LTR flows, startup latency, Firestore request volume, and large media memory use.

## Known residual limitations

- No application-owned verifier currently grants new independent mastery; this is intentional protection against model-asserted independence, but it limits progression.
- Assessment is one validated source-recall multiple-choice item, not free-response, adaptive testing, or proof of mastery.
- Firestore workspace/session operations remain sequential and may become slow as accounts grow.
- Cross-device data uses UID-scoped cloud documents. Stage 1 adds a client-side per-document Firestore transaction precondition using exact `updatedAt` plus a content fingerprint, so updated clients reject stale writes instead of replacing the current cloud document. Stage 2 adds listeners for the profile/settings and currently loaded workspace/session/message records, with local dirty-edit deferral and safe snapshot application. There is still no server-rule enforcement for older cached clients, no merge of rejected edits, no durable app-owned offline outbox, and no genuine same-account device E2E verification. Listener coverage is capped at the current recovery limits (20 workspaces/sessions/messages). Multi-document saves can partially commit before a later document conflicts.
- Post-write confirmation now uses Firestore `getDocFromServer()` after the existing guarded transaction. An uncertain confirmation preserves the prior revision and attempted payload in memory for reconciliation; browser reload recovery was tested only with a local Emulator Auth identity. Hosted Google-authenticated reloads remain untested.
- A Firestore composite-index deployment is required for the current queries. The user's reported index error blocks confirmation of initial cloud restoration until indexes are deployed to the configured Firebase project.
- Recovery now reads cloud state before writing root account metadata. This prevents an account metadata write when initial recovery fails, but does not restore data when the required index is unavailable.
- A stale-write conflict is surfaced in the sync status and its retry button is hidden; unsynced local edits remain only in the open tab. Preserve them before reloading. The conflict UX is not a merge/recovery workflow.
- Course file blobs/extracted course text and BYOK keys are device-local; they do not follow the account to a new device. Chat restore is limited to the latest 20 messages per session.
- Some visible static installation/account text remains untranslated. Dialog focus semantics require a separate accessibility pass.
- Original course files and BYOK credentials remain browser-local. The repository has no provider backend/proxy.
- `/.well-known/assetlinks.json`, a signed Android package, and production security-header configuration are absent.
- The Firestore Emulator and local browser harness used a demo project ID; no production Firebase access/deployment occurred. Emulator identities were synthetic/anonymous, not actual Google sign-in or independent devices. Physical devices, hosted test-project access, and live provider accounts were not used.
- Cross-device scenarios A–F are documented in [`AURALEARN_V3.4_FINAL_TEST_REPORT.md`](./AURALEARN_V3.4_FINAL_TEST_REPORT.md); none has genuine two-device PASS evidence.

## Deployment and compatibility notes

- Deploy the updated Firestore rules before relying on the new persisted assessment fields. Emulator compilation and compatibility with the deployed project remain unverified.
- No explicit migration for existing records was identified; the app supplies defaults for absent assessment fields. Back up data before any production rules or app rollout.
- No database migration was identified. Assessment behavior is intentionally more restrictive: it requires source material and a configured AI provider and does not award mastery. Deploy compatible Firestore rules before using the persisted assessment fields.
- The previous [`AURALEARN_V3.4_FULL_AUDIT_REPORT.md`](./AURALEARN_V3.4_FULL_AUDIT_REPORT.md) remains the pre-repair baseline; use the repair and final-test reports for current status.
