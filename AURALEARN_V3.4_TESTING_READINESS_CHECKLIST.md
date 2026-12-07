# AuraLearn V3.4 Testing Readiness Checklist

**Date:** 2026-12-07  
**Verdict:** **Local automated test gate passes. Real student / production readiness is not established.**

## Automated local verification

- [x] Node regression suite: **15/15 passed**.
- [x] Firestore Emulator suite: **21/21 passed** using isolated project `demo-auralearn-stage1`; no production Firebase access.
- [x] Firestore rules deny anonymous profile reads/writes, cross-UID access, and UID-spoofed profile create/update attempts.
- [x] Emulator covers revision-checked writes/deletes, stale and concurrent writes, timestamps, listener delivery/cleanup/reconnection, post-write server confirmation, and UID revision isolation.
- [x] Isolated browser audit fixture: **81/81 passed**; it blocks production storage, Firebase/Firestore traffic, and external AI providers.
- [x] Local quality gate: **PASS** for Node tests, Emulator tests, syntax on 36 JS/MJS files, JSON parsing, and manifest icon existence.
- [x] Existing browser harness previously exercised production `saveAppState()` and `loadAccountForRecovery()` against local Auth/Firestore Emulators, including a same-browser refresh and recovery.
- [x] Gate is fail-fast by implementation: nonzero test-command exits and failed validation checks terminate with a nonzero result. The normal passing path was executed end to end.

Run the local gate on Windows:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\run-local-quality-gate.ps1
```

The gate is a local engineering check only. It does not certify hosted Firebase, Google auth, providers, devices, or production deployment.

## Cross-device scenarios

| Scenario | Status | Evidence / next action |
|---|---|---|
| A — New phone recovery | **BLOCKED** | No two-phone or independent browser-profile run. A missing composite-index error was previously reported; validate index deployment and same-UID recovery on an approved test project. |
| B — Two-way synchronization | **BLOCKED — genuine app E2E NOT TESTED** | Separate same-UID Emulator clients demonstrated listener delivery, and Node tests cover state application. No two independent authenticated app clients were used. |
| C — Reinstallation | **NOT TESTED** | Same-browser refresh/recovery harness passed; no app-data clear, reinstall, or second device was exercised. |
| D — Offline changes and recovery | **NOT TESTED** | Firestore listener reconnection passed in Emulator. There is no durable app-owned offline operation queue or restart replay. |
| E — Account isolation | **PASS — limited Emulator rules/listener scope** | Synthetic UIDs verified own-profile access, cross-UID denial, anonymous denial, UID-spoof denial, and old-listener cleanup. Real Firebase account switching and browser cache isolation remain untested. |
| F — Simultaneous updates | **PASS — transaction primitive only** | Two SDK clients using one baseline produce one committed update and one stale conflict. No merge is implemented; no full app/device contention test. |
| G — Legacy local-to-cloud migration | **NOT TESTED end to end** | Confirmation policy has unit coverage; actual confirmed import of a legacy payload through browser and cloud was not executed. |
| H — Failure and retry | **PARTIAL / BLOCKED** | Emulator unavailable-endpoint transaction failure and later recovery passed. Hosted missing-index, expired auth, real permission denial UX, app closure, partial multi-document save and retry are untested. |

**Strict result:** Cross-device synchronization is not complete. Emulator PASS results are not a substitute for at least one same-account, independent-device end-to-end recovery and two-way update test.

## Feature-level coverage and remaining checks

- [x] Gemini Interactions response/request parsing, conversation history and attachment payload construction — unit fixtures only.
- [x] Greeting behavior does not select a subject — isolated browser test.
- [x] Learning engine/profile/planner regression suite — local Node tests.
- [x] Realtime state deduplication and mastery/XP preservation — Node tests.
- [ ] Live Gemini, OpenAI, Claude, Copilot/Azure, or Groq/OpenRouter calls, timeouts, rate limits, cost, and provider-specific attachment limits.
- [ ] Real file-picker uploads and low-memory mobile behavior.
- [ ] Google sign-in, sign-out, refresh persistence, expired sessions, and device-specific redirect behavior.
- [ ] Hosted rules/index deployment and chat clear → reload → empty verification.
- [ ] Production service-worker install/update/offline behavior and deployed HTTPS security headers.
- [ ] Android TWA association. `/.well-known/assetlinks.json` is absent; use actual signing details only.
- [ ] Keyboard/screen-reader accessibility, dialog focus management, performance and real mobile layout.
- [ ] Learner-facing privacy notice and provider/data-retention disclosures reviewed by the app owner.
- [ ] Deterministic independent-evidence verification before enabling new independent mastery/XP.
- [ ] Durable offline operations and conflict resolution before promising offline recovery.

## Release decision

**Allowed:** local development and synthetic-data testing within the listed boundaries.  
**Not allowed based on current evidence:** production release, controlled student pilot, or claims of verified cross-device recovery.

See [the final test report](./AURALEARN_V3.4_FINAL_TEST_REPORT.md), [the final engineering report](./AURALEARN_V3.4_FINAL_ENGINEERING_REPORT.md), [the security audit](./AURALEARN_V3.4_SECURITY_AUDIT.md), and [the remaining tasks](./AURALEARN_V3.4_REMAINING_TASKS.md).
