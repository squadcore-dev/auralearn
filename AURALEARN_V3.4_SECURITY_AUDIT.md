# AuraLearn V3.4 Security Audit

**Date:** 2026-12-07  
**Scope:** Local source, Firestore rules, isolated Emulator rules tests, service-worker code and PWA configuration. No hosted Firebase project, production response headers, Google account, provider key, or physical device was accessed.

## Executive disposition

No confirmed critical exploit was established from the available local evidence. This review is **not** a production security certification. Local Firestore rules tests pass, including the added anonymous and UID-spoofing cases. Hosted rules/index deployment, actual Google sign-in, response headers, and independent-device account isolation remain unverified.

## Findings

| Severity | Finding | Evidence and action |
|---|---|---|
| CRITICAL | No critical issue confirmed by this local review. | Must not be read as proof of production authorization or deployment safety. |
| HIGH | Cross-device account recovery and same-account isolation have not been verified against a hosted test project or two independent clients. | Use synthetic accounts and a controlled project; test sign-in, recovery, switching, and access isolation before student use. |
| HIGH | A missing hosted composite index was reported to block account restore. | Index configuration exists in `firestore.indexes.json`; deployment and hosted recovery are unverified. Do not deploy without project-owner approval. |
| HIGH | No durable app-owned offline queue or conflict merge is implemented. | App-level unsaved edits can remain only in the open tab after a failed/stale save. Do not replay old full-state snapshots blindly. |
| HIGH | Independent learning evidence is not independently verified by the application. | Model independence claims are treated conservatively; do not enable new mastery/XP from model assertions alone. |
| MEDIUM | BYOK provider keys are stored in browser `localStorage` and sent directly from the browser to providers. | Firebase UID namespacing is not encryption. Same-origin code, extensions, or profile access may read the keys. Use personal, restricted keys only; consider an authenticated proxy. |
| MEDIUM | Firestore revision checks are client-side. | Firestore rules validate UID ownership/fields but do not enforce Stage 1 revision tokens. Older clients could bypass the client transaction guard. Any server-side enforcement needs a compatibility and migration plan. |
| MEDIUM | Production security headers/CSP have not been verified. | No deployed response-header inspection was performed; repository configuration alone cannot establish what the host sends. |
| MEDIUM | TWA Digital Asset Links file and signed Android artifact are absent. | `twa-manifest.json` contains app metadata but no certificate fingerprint. Do not create `assetlinks.json` until real signing data exists. |
| LOW | A privacy notice was not found in the inspected application files. | Before real learner use, document cloud-stored profile/chat/progress data, device-local course files and BYOK keys, and provider data flows. Legal/operator-specific terms need owner review. |

## Firestore ownership and rules

The rules use `request.auth.uid == userId`, validate owner fields on supported records, preserve ownership on updates, and deny unmatched paths by default. Emulator checks passed:

- Authenticated user can read their own profile.
- A different UID cannot read or update that profile.
- Anonymous reads and writes are denied.
- UID-spoofed profile create/update attempts are denied.
- Emulator listener account-switch tests stop the old listener and do not deliver the old account's record to the new UID.

The new direct rules regression exercises profile paths and root-user metadata. It is not a complete adversarial matrix for every nested workspace, concept, note, session, and message operation. Hosted rule behavior is **NOT TESTED**. No rules were deployed or changed in this audit pass.

## Authentication, storage, and credentials

- Cloud ownership uses Firebase Auth UID paths; email is not the ownership key.
- Firebase web configuration is public client configuration. No service-account credential was found in the inspected frontend files.
- Authenticated Firebase session persistence and Google account restoration were not tested against a real Google account.
- Private application state is held in the active page and cleared through account lifecycle handling; browser-local BYOK keys are UID-namespaced. Real account-switch cache isolation was not tested.
- Raw course files/extracted source material are stored in browser IndexedDB and are device-specific.
- Provider calls originate in the browser. No backend proxy, server-side secret storage, or server-side rate limiting exists in this repository.
- Test-mode browser checks block Firebase/provider network requests and are isolated fixtures; they do not prove production request behavior.

## Service worker and PWA

Static inspection of `sw1.js` found that it:

- Caches same-origin successful GET responses and ignores non-GET/cross-origin requests.
- Uses `cache: "no-store"` for same-origin `/auth/` script fetches and avoids storing those responses.
- Returns a visible 503 response when an auth script is unavailable offline; other same-origin requests fall back to cache.
- Calls `skipWaiting()` and `clients.claim()`, then removes older AuraLearn cache versions.

The manifests parse and all referenced `manifest1.json` icons exist. These static checks do not prove install/update behavior, hosted HTTPS, production cache contents, or response headers. `/.well-known/assetlinks.json` is absent; the Android TWA association is therefore not verified.

## Verification

| Check | Result |
|---|---|
| Firestore Emulator integration suite | **PASS — 21/21**, isolated `demo-auralearn-stage1` only |
| Anonymous / cross-UID / UID-spoof profile tests | **PASS — Emulator rules only** |
| Browser security fixture | **PASS — 81/81**; fixture blocks Firebase and provider traffic |
| Google sign-in, hosted rules/indexes, production headers, provider calls | **NOT TESTED** |
| Physical-device / two-device isolation and recovery | **NOT TESTED** |

No production data was read or modified. No rules, indexes, secrets, migrations, or deployments were changed.

## Required actions before release

1. Verify rules and required indexes in an approved non-production Firebase project, with expanded tests over nested collections.
2. Complete real Google sign-in, sign-out, session restoration, account switching, and same-UID two-client recovery tests.
3. Decide and disclose BYOK behavior or add an authenticated server proxy with abuse controls.
4. Implement a durable offline queue and conflict workflow that preserves local drafts and learning integrity.
5. Review privacy disclosures, deployed security headers, service-worker behavior, and the Android Digital Asset Links association.
