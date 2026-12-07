# AuraLearn V3.4 — Complete Software Audit & QA Investigation

## Audit scope and limits

This was a read-only audit of the current workspace. No application source, configuration, test, or database-rule file was changed. This report is the only requested deliverable created by this audit.

The audit covered the discovered project inventory, application entry/loading flow, AI adapters, learning state and prompts, authentication and Firestore code/rules, browser storage, PWA configuration, service worker, UI/localization, and available tests. Static conclusions are distinguished from tests. Firebase credentials, provider keys, an Emulator Suite, and production access were not available, so no live sign-in, provider request, Firestore isolation, cloud persistence, or deployed PWA behavior is claimed.

## A. Executive summary

The application has a coherent static architecture: the private app is gated behind Firebase authentication; data paths are rooted under `users/{uid}`; Firestore rules check the authenticated UID and deny unmatched paths; provider keys are disclosed as browser-held BYOK; and focused regression tests cover important learning-profile and Gemini request/response behavior.

Three high-priority defects/gaps prevent controlled student testing:

1. **Deleting a chat does not delete its Firestore message documents.** The current UI clears only in-memory messages, while the persistence path does not delete documents omitted from the new list. Previously saved messages can return after refresh.
2. **The “Generate assessment question” feature is a fixed, generic self-report quiz.** It is not about the active course; choosing the obvious “correct” self-description marks the assessment correct.
3. **Mastery evidence relies on a model-generated `independentEvidence` boolean.** The application checks distinct text and a count, but cannot independently establish whether an answer followed hints or otherwise qualifies as independent evidence.

Additional risks include same-origin execution of learner-entered JavaScript, browser-local API keys, an API key in a Gemini summary URL, a popup timeout race, and sequential Firestore reads/writes. These are code-review findings or risks, not live exploits or measured production failures.

**Final verdict: READY FOR LIMITED INTERNAL TESTING only**, using synthetic data and non-privileged BYOK credentials. **Not ready for controlled student testing or production review** until the high-priority learning-integrity and chat-deletion findings are resolved and real Firebase/provider checks pass.

## B. Architecture overview

### Entry points and module relationships

- [`index.html`](./index.html#L1) provides the public sign-in page and private application markup. It loads the Firebase web configuration, CSS, the prompt/engine/profile/translation scripts, then injects [`auth/auth-bootstrap.js`](./auth/auth-bootstrap.js#L1).
- The bootstrap dynamically imports [`auth/auth-service.js`](./auth/auth-service.js#L1) and [`auth/data-service.js`](./auth/data-service.js#L1). After sign-in and cloud-state loading, it injects [`app1.js`](./app1.js#L1).
- [`auralearn-v34-engine.js`](./auralearn-v34-engine.js#L1) provides normalization, scheduling, evidence transitions, XP, and snapshot functions. [`learning-profile1.js`](./learning-profile1.js#L1) provides profile normalization and task-specific prompts, using the engine helpers in Node or browser-global mode.
- [`gemini-interactions.mjs`](./gemini-interactions.mjs#L1) is dynamically imported by `app1.js` for Gemini request construction and response parsing.
- [`firebase.js`](./firebase.js#L1) initializes Firebase Auth and Firestore using [`firebase-config.js`](./firebase-config.js#L1). The web configuration includes public Firebase app identifiers; no service-account credential was found.
- [`sw1.js`](./sw1.js#L1) caches same-origin application assets. [`manifest1.json`](./manifest1.json#L1) describes the PWA. [`twa-manifest.json`](./twa-manifest.json#L1) describes intended TWA metadata.
- [`auralearn-prompt1.js`](./auralearn-prompt1.js#L1) contains an older V3.2 prompt string. It is loaded by the page and cached by the service worker, but no application code references its exported/global symbol; the active V3.4 prompt is built through `learning-profile1.js`.

### Data and request flows

- Authentication: Google popup attempt → redirect fallback on popup-blocked/timeout → Firebase auth-state observer → `ensureUserRecord` and `loadAppState` → private app script loads.
- Cloud persistence: application `saveState()` queues Firestore writes after a debounce. `data-service.js` writes profile/settings, workspaces, concepts, notes, sessions, and messages beneath the signed-in UID path.
- Original course files: browser IndexedDB keyed by owner/student and course. Extracted course/document text may be included in AI request context; chat attachment text is also stored with the corresponding Firestore message. Raw chat upload bytes are not part of that message. Audio/video bytes are sent in the Gemini request.
- AI: provider calls originate directly in the browser. The app builds system context and conversation history, then calls the configured provider using the user’s BYOK key. There is no backend proxy, server-side secret store, or server-side rate limiting in the repository.
- Learning: prompts request progress proposals; `app1.js` parses proposals, records evidence, calls `transitionConceptState`, applies XP, and saves. The proposal’s independence assessment originates from the AI response, rather than a separate deterministic evidence verifier.

### Repository inventory

Files discovered recursively:

- Application: `app1.js`, `auralearn-prompt1.js`, `auralearn-v34-engine.js`, `gemini-interactions.mjs`, `learning-profile1.js`, `ui-translations1.js`, `index.html`, `style1.css`.
- Authentication/data: `auth/auth-bootstrap.js`, `auth/auth-service.js`, `auth/data-service.js`, `firebase.js`, `firebase-config.js`, `firestore.rules`, `firestore.indexes.json`, `firebase.json`.
- PWA/release: `sw1.js`, `manifest1.json`, `twa-manifest.json`, `RELEASE-GUIDE.md`.
- Tests: `tests/audit-app.html`, `tests/audit-isolation.js`, `tests/audit-tests.html`, `tests/audit-tests.js`, `tests/gemini-interactions.test.mjs`, `tests/learning-profile.test.mjs`, `tests/learning-profile-regression.test.mjs`.
- Images: `auralearn-app-icon-180.png`, `auralearn-app-icon-192.png`, `auralearn-app-icon-500.png`, `auralearn-app-icon-512.png`, `auralearn-logo.png`, `AuraLearn-logo1.png`, `auralearn-logo-1801.png`, `auralearn-logo-1921.png`, `auralearn-logo-5121.png`.
- An unreferenced top-level file named `=0` contains `-1` (10 bytes). Its purpose is unknown; it was not changed.

No `package.json`, lockfile, TypeScript project, or configured lint/build script was found. Firebase CLI was unavailable. The project is a static browser application with direct CDN imports for Firebase and browser-side document parsers.

## C. Findings

### Critical

No critical finding was confirmed by this read-only audit. Live backend authorization was not exercised, so this is not a certification of production security.

### High

#### HIGH-01 — “Delete chat permanently” leaves Firestore messages intact

- **Affected:** [`app1.js`](./app1.js#L1589), [`auth/data-service.js`](./auth/data-service.js#L477), [`auth/data-service.js`](./auth/data-service.js#L742).
- **Evidence:** The UI empties `subj.messages` and queues a save. The save path copies the empty list into the active session and calls `saveSessionMessages`. That function only writes entries present in the new list; it does not delete previously stored message documents when the list shrinks or becomes empty. The explicit `deleteSession` function does delete documents, but the “Delete chat permanently” handler does not call it.
- **Impact:** A user can receive a success-shaped empty chat while private chat history remains in Firestore and can reappear when that session is loaded after refresh. This is a privacy and data-integrity defect.
- **Reproduction:** In an authenticated account, send a chat message and wait for cloud sync to finish; choose **Delete chat permanently** and confirm; wait for sync, then refresh and reopen the same session. Existing persisted messages are expected to be loaded because their documents were not removed.
- **Verification status:** Confirmed by tracing the client and persistence code. Not executed against live Firestore or an emulator.
- **Recommended fix:** Implement a bounded, ownership-checked delete/reconciliation path for messages when a chat is cleared; only show completion after deletion succeeds. Add a Firestore-emulator regression test that clears, reloads, and verifies the message collection is empty.

#### HIGH-02 — Assessment UI is a fixed self-report, not a subject assessment

- **Affected:** [`app1.js`](./app1.js#L1672), [`app1.js`](./app1.js#L1702), [`ui-translations1.js`](./ui-translations1.js#L127), [`index.html`](./index.html#L358).
- **Evidence:** The “Generate assessment question” handler renders the fixed question “Which action demonstrates independent understanding of a new concept?” with fixed choices. The first choice is always marked correct. Clicking it records a completed/correct assessment without evaluating an answer about the selected subject or learning objective.
- **Impact:** Assessment status and correctness are not evidence of subject mastery. This conflicts with the advertised assessment capability and can mislead students about their learning.
- **Reproduction:** In the test-mode browser, open Practice → Generate an assessment question → choose the first option. The page reported “Formative assessment completed: correct.” The displayed question and answer choices were generic and unchanged for the test subject.
- **Verification status:** Reproduced in a local browser using the test fixture; no cloud writes or external AI calls were enabled.
- **Recommended fix:** Replace the fixed self-report with an objective-specific assessment flow. For AI-generated questions, validate that the question concerns the active subject/objectives and evaluate the learner’s submitted answer; keep summative integrity and progress-update tests separate.

#### HIGH-03 — Mastery can be awarded from model-asserted independent evidence

- **Affected:** [`app1.js`](./app1.js#L1056), [`app1.js`](./app1.js#L1099), [`app1.js`](./app1.js#L1123), [`auralearn-v34-engine.js`](./auralearn-v34-engine.js#L245).
- **Evidence:** The progress-marker parser converts the AI-provided `independentEvidence` field to a boolean. `applyProgressProposal` uses that value to count unique user-text signatures as independent evidence. The engine can accept a `MASTERED` proposal when there are at least two such signatures and evidence level is at least 3. No application-level check determines whether those answers followed prior hints, copied a worked answer, or were otherwise assisted.
- **Impact:** The engine’s numeric threshold is useful, but the quality classification feeding it is controlled by a probabilistic provider. A provider can overstate independence and cause incorrect mastery state and XP.
- **Verification status:** Confirmed from code flow; no live provider behavior was asserted.
- **Recommended fix:** Keep provider output advisory. Track relevant assistance/hints and assessment context in application-owned state; require deterministic eligibility checks before counting independent evidence or awarding mastery/XP. Add regressions where a correct response after a hint is not counted as independent.

### Medium

#### MEDIUM-01 — Code lab runs arbitrary JavaScript in the application page

- **Affected:** [`app1.js`](./app1.js#L1796), [`index.html`](./index.html#L350).
- **Evidence:** JavaScript entered in the code editor is executed with `new Function(src)()` in the main page context. This is not a sandboxed iframe or worker. The application stores BYOK credentials in same-origin `localStorage`.
- **Impact:** A learner who runs an untrusted snippet grants it the page’s origin privileges. It can access same-origin browser storage and application globals, including locally stored provider keys, and make requests available to the page. This is an opt-in execution boundary, not a claim that arbitrary code runs automatically.
- **Safe verification:** In a test-only page, run a harmless expression that checks whether same-origin storage/global APIs are available; do not print or transmit stored values.
- **Recommended fix:** Execute code in a dedicated sandboxed environment with an opaque origin and restrictive capabilities, or remove execution and retain inspect/download only. Add a regression ensuring parent-origin storage is inaccessible.

#### MEDIUM-02 — BYOK keys are browser-accessible; one Gemini summary path puts a key in the URL

- **Affected:** [`app1.js`](./app1.js#L66), [`app1.js`](./app1.js#L84), [`app1.js`](./app1.js#L2823), [`learning-profile1.js`](./learning-profile1.js#L434), [`index.html`](./index.html#L508).
- **Evidence:** Provider keys are stored in browser `localStorage`, scoped by the Firebase UID, and sent directly from the browser to provider endpoints. The session-summary request includes the Gemini key as a `?key=` query parameter; the primary Gemini Interactions request uses the `x-goog-api-key` header.
- **Impact:** UID scoping prevents accidental cross-account key selection in ordinary flow but is not encryption or protection from same-origin scripts, extensions, browser-profile access, or local debugging. URL credentials are more likely to appear in request logs and diagnostics than header credentials.
- **Status:** The UI and release guide disclose the browser-only BYOK limitation. No service-account/private backend credential was found. The Firebase web API key is public app configuration, not a service-account key; its console restrictions were not verifiable.
- **Recommended fix:** Move shared/privileged credentials to an authenticated server-side proxy with secret management, input validation, and rate limiting. For BYOK, use provider-supported key headers consistently, give a clear endpoint/recipient disclosure, and avoid organization-wide credentials.

#### MEDIUM-03 — Popup timeout does not cancel the pending sign-in popup before redirect fallback

- **Affected:** [`auth/auth-service.js`](./auth/auth-service.js#L14).
- **Evidence:** `Promise.race` rejects after 30 seconds, then the code starts `signInWithRedirect`; the outstanding `signInWithPopup` operation is not cancelled.
- **Impact:** If the popup operation later completes, popup and redirect sign-in can overlap and leave the user with ambiguous navigation/auth state. This path is especially relevant to the reported mobile sign-in issue, but no real device sign-in was attempted.
- **Verification status:** Static race identified; not reproduced with a real Firebase account or mobile browser.
- **Recommended fix:** Use Firebase’s supported platform-appropriate flow and ensure the popup result is settled/handled before starting redirect fallback. Add a mocked timeout/late-resolution test and real Android/iOS device checks.

#### MEDIUM-04 — Firestore startup reads and persistence are sequential at the workspace/session level

- **Affected:** [`auth/data-service.js`](./auth/data-service.js#L561), [`auth/data-service.js`](./auth/data-service.js#L564), [`auth/data-service.js`](./auth/data-service.js#L711), [`auth/data-service.js`](./auth/data-service.js#L735).
- **Evidence:** `loadAppState` awaits workspace session queries and then awaits each session’s message query in nested loops. Saving similarly awaits workspace records and sessions in loops. Configured limits permit up to 20 workspaces and 20 sessions per workspace; the upper-bound data shape can trigger hundreds of serial requests before the private app finishes loading.
- **Impact:** Potential long sign-in/startup latency and slow saves as accounts grow. No latency or throughput score was measured.
- **Recommended fix:** Measure with representative emulator fixtures, then use bounded concurrency/batched writes while preserving Firestore limits, ordered message semantics, and explicit error reporting.

#### MEDIUM-05 — Multiple maximum-sized media uploads can create large browser memory spikes

- **Affected:** [`app1.js`](./app1.js#L1369), [`app1.js`](./app1.js#L1386), [`app1.js`](./app1.js#L1487), [`app1.js`](./app1.js#L2155).
- **Evidence:** Up to three attachments are accepted, each up to 20 MiB. Media bytes are read into a `Uint8Array`, copied into a binary string, base64-encoded, then serialized into the provider request. There is no aggregate media-size cap.
- **Impact:** A 60 MiB raw selection can consume substantially more memory during encoding and JSON construction, particularly on mobile devices, and may exceed provider request limits or freeze/crash the tab. This is a resource risk, not a measured crash.
- **Recommended fix:** Apply a total-byte budget before reading; use provider-supported file upload/reference flows for larger media; report size limits before submission. Test worst-case mobile memory and provider limits.

#### MEDIUM-06 — Chat attachment-context serialization can exceed its Firestore rule limit

- **Affected:** [`auth/data-service.js`](./auth/data-service.js#L499), [`firestore.rules`](./firestore.rules#L268), [`app1.js`](./app1.js#L1381).
- **Evidence:** Client code JSON-stringifies up to three separately bounded context strings but does not check the serialized total. The rule accepts the string form only up to 36,100 characters. JSON escaping can expand control characters/newlines, so a near-limit extracted context may be denied despite each source string meeting the client bound.
- **Impact:** Cloud message sync can fail for edge-case attachments. The normal error path reports failed cloud save, but no boundary case was executed.
- **Recommended fix:** Bound the serialized attachment payload to the rule limit before writing (or store structured bounded data with a matching rule); add tests using newline/control-heavy inputs and assert save succeeds or a clear validation error is shown before sync.

#### MEDIUM-07 — Production security headers/CSP are not configured in the repository

- **Affected:** [`index.html`](./index.html#L1), [`firebase.json`](./firebase.json#L1), [`app1.js`](./app1.js#L1796).
- **Evidence:** The production page has no CSP meta policy and `firebase.json` contains Firestore rules/index configuration only, not Hosting headers. CSP appears only in the isolated audit fixture, where `unsafe-eval` is explicitly permitted for tests.
- **Impact:** The deployment’s actual HTTP security headers are unknown, and the same-origin code runner complicates a restrictive CSP. This finding is a hardening/configuration gap; it does not prove that the deployed host sends no headers.
- **Recommended fix:** Inspect deployed response headers. Configure CSP and complementary headers at the hosting/CDN layer; design code execution so it does not require `unsafe-eval` in the main application origin.

#### MEDIUM-08 — TWA Digital Asset Links configuration is absent

- **Affected:** [`twa-manifest.json`](./twa-manifest.json#L1), [`RELEASE-GUIDE.md`](./RELEASE-GUIDE.md#L1).
- **Evidence:** No `/.well-known/assetlinks.json` file exists in the workspace. The TWA manifest is metadata only; no signing fingerprint or built/signed Android project is present.
- **Impact:** Android TWA verification and release cannot be considered ready. The repository’s release guide correctly identifies the real signing fingerprint and host-root publication as prerequisites.
- **Recommended fix:** Do not invent signing data. After creating the actual signed Android artifact, generate Digital Asset Links from the real package/signing certificate, publish it at the host root, and verify association on the deployed HTTPS origin.

### Low

#### LOW-01 — Arabic/French translations cover core UI but not all visible content

- **Affected:** [`ui-translations1.js`](./ui-translations1.js#L1), [`index.html`](./index.html#L260), [`index.html`](./index.html#L287).
- **Evidence:** Core navigation/dashboard translations switch correctly. Platform installation copy, account actions, and other static markup remain English. In browser checks, Arabic showed RTL and translated dashboard labels, but the installation section remained English; French also retained that English section.
- **Impact:** Mixed-language screens reduce usability and make the stated multilingual experience incomplete.
- **Verification:** Browser toggle to Arabic and French at 390px.
- **Recommended fix:** Audit every visible string by screen, add translation keys for static markup, and test RTL/LTR flows in English, Arabic, and French.

#### LOW-02 — Modals lack dialog semantics and focus management

- **Affected:** [`index.html`](./index.html#L397), [`index.html`](./index.html#L425), [`index.html`](./index.html#L455), [`index.html`](./index.html#L504), [`index.html`](./index.html#L549).
- **Evidence:** Modal containers are generic `div` elements without `role="dialog"` or `aria-modal`; modal-opening code does not move focus into the dialog or trap/restore focus. Escape closes modals, but does not provide complete keyboard/screen-reader dialog behavior.
- **Impact:** Keyboard and assistive-technology users may lose context or navigate behind an open modal.
- **Recommended fix:** Add accessible dialog names/semantics, focus initial control, trap focus while open, and restore focus to the opener. Validate with keyboard and a screen reader.

#### LOW-03 — Learning Snapshot contains an inaccurate storage statement

- **Affected:** [`auralearn-v34-engine.js`](./auralearn-v34-engine.js#L412), [`app1.js`](./app1.js#L329).
- **Evidence:** Snapshot text says progress and schedules are stored in local browser storage with optional Firestore sync. In the normal non-test app, `saveState()` queues cloud sync; local app-state storage is used by test mode. Course files and provider keys are browser-local.
- **Impact:** Users may misunderstand where progress is stored and how account persistence works.
- **Recommended fix:** Generate the notice from the actual persistence mode and clearly distinguish cloud-synced learning data from local course files/provider keys.

#### LOW-04 — Session-summary provider failures silently fall back to a local summary

- **Affected:** [`learning-profile1.js`](./learning-profile1.js#L441), [`learning-profile1.js`](./learning-profile1.js#L455), [`app1.js`](./app1.js#L1523).
- **Evidence:** Non-OK responses, empty output, and exceptions return the local fallback without surfacing the provider failure to the user. The fallback itself is safe and bounded, but the user is not told that the AI summary was not generated.
- **Impact:** Summary quality can silently degrade; users may assume a model-generated summary was saved.
- **Recommended fix:** Preserve the local fallback, but expose a non-blocking status indicating whether the summary was local or provider-generated.

#### LOW-05 — Legacy V3.2 prompt is loaded but unused

- **Affected:** [`auralearn-prompt1.js`](./auralearn-prompt1.js#L1), [`index.html`](./index.html#L560), [`sw1.js`](./sw1.js#L6).
- **Evidence:** The file defines an older prompt and is loaded/pre-cached, but no application code references it; active task instructions are built in `learning-profile1.js`.
- **Impact:** Extra download/cache entry and risk of engineers editing a prompt that is not used.
- **Recommended fix:** Confirm intended compatibility before removing or repurposing it; document the single active prompt path.

## D. AI integration audit

- The Gemini Interactions request uses `POST https://generativelanguage.googleapis.com/v1beta/interactions`, the `x-goog-api-key` header, `model`, `system_instruction`, `input`, and `store: false`.
- Multi-turn input is represented as an `input` array of `user_input` / `model_output` steps. A single text-only user input is sent as a string, which is also supported. No unsupported `step_list`, `turn_list`, or `input_format` field is constructed.
- The response parser handles `output_text`, model-output steps and text parts, plus the legacy `outputs` shape. Empty/malformed output and non-completed status become explicit errors.
- The request shape was checked against Google’s current [Interactions API reference](https://aistudio.google.com/api-reference/interactions-api) and [Interactions overview](https://aistudio.google.com/docs/interactions-overview). The project’s unit tests validate constructed payloads and representative response fixtures.
- **Not tested:** Live Gemini response, current account/model availability, real audio/video request, provider-side rate limits, or CORS/key restrictions.
- Other provider adapters are present for OpenAI, Claude, Copilot/Azure, and Groq/OpenRouter-style endpoints. Their model IDs, account entitlements, browser CORS behavior, and live response handling were not tested.
- Retry logic retries one 429/5xx response after a fixed delay without checking `Retry-After`. For POST requests this can duplicate a provider operation/cost; live retry behavior was not tested.

## E. Authentication, Firestore, and data security

- **Static positive evidence:** `requireUid` requires the current Firebase user UID to equal the requested UID; document/collection helpers place data under `users/{uid}`. Firestore rules call `signedInAs(userId)` for account paths and enforce owner fields on nested records. A catch-all rule denies reads/writes. Queries include owner filters.
- **Not verified:** Rules were not compiled or run in the Firebase Emulator Suite; no two-account attack/authorization test was performed; production rules deployment was not checked.
- Google sign-in, sign-out, session restoration, popup/redirect behavior, expired sessions, and Firebase failure handling were not exercised against a real project or device.
- Browser app data is loaded after authentication. Course files are stored in IndexedDB under owner-oriented keys. Chat text and extracted chat-document context are stored in Firestore; original course files are not. This matches the release guide’s distinction, subject to the chat deletion defect above.
- The web Firebase config is frontend configuration and is not a service-account key. Firebase API-key restrictions and authorized-domain configuration remain deployment checks.
- No server-side provider proxy, request authentication layer, rate limiting, or server secret store exists. The BYOK limitation is disclosed in the UI and release guide.

## F. PWA, compatibility, accessibility, and performance

- `manifest1.json`, `twa-manifest.json`, `firebase.json`, and Firestore indexes parse as JSON. All 3 manifest icons and 21 manifest/service-worker asset references checked in this audit exist.
- The PWA start URL/scope are relative to the application. The service worker uses network-first behavior for same-origin GETs, does not cache `/auth/` paths, deletes old AuraLearn cache versions, and includes the Gemini helper in its precache list.
- Offline startup/update behavior was **NOT TESTED**. The private app depends on Firebase modules loaded from Google’s CDN and remains auth-gated if those imports cannot initialize; the service worker does not make Firebase/Auth available offline.
- TWA verification is **NOT READY** without a signed artifact and root-host Digital Asset Links file. No signing fingerprint was available or invented.
- Local browser check at 390×844: document width did not exceed the viewport; Arabic switched the document to RTL; French switched to LTR. This is a narrow viewport smoke check, not a full device/browser matrix.
- Browser error check for the test-mode app showed no page errors during the language smoke check. No deployed browser console/network audit was performed.
- No automated accessibility tool or contrast measurement was available. Focus styling and reduced-motion CSS exist, but modal semantics/focus flow remain incomplete.
- Performance scores were **NOT MEASURED**. Sequential cloud reads/writes and large media encoding are code-review risks only.

## G. Test results

### Automated/local tests executed

| Test | Result | Evidence / limits |
|---|---|---|
| `node --test tests\gemini-interactions.test.mjs tests\learning-profile.test.mjs tests\learning-profile-regression.test.mjs` | **PASS** — 3 test files, 0 failures | Gemini request/response cases and learning/profile/engine regressions. Mock/unit scope; no live API. |
| `node --check` over all discovered `.js`/`.mjs` files | **PASS** — 17 files | Syntax only; not lint/type checking. |
| Browser `tests/audit-tests.html` | **PASS** — 71 reported checks | The 35 selected checks ran twice, followed by a repeat-run assertion. Isolation blocks production localStorage, Firebase/Firestore network, and external AI providers. |
| Browser test-mode startup | **PASS** | Local HTTP server; test fixture loaded and dashboard rendered. Does not verify normal auth startup. |
| Browser responsive/localization smoke | **PASS / PARTIAL** | 390×844; no horizontal overflow; Arabic RTL and French LTR observed. Several static sections remain English. |
| Browser assessment flow | **FAIL** | Fixed generic question and first choice marked correct; details in HIGH-02. |
| JSON and PWA asset check | **PASS** | Four JSON configuration files parsed; 3 icons and 21 listed asset references exist. |

### Coverage matrix

| Feature | Scenario | Result | Evidence / limitation |
|---|---|---|---|
| Application startup | Test-mode page loads | **PASS** | Real browser, local server, isolated fixture. |
| Google login | Google account sign-in | **NOT TESTED** | No user credentials or live authorization. |
| Mobile Google login | Popup/redirect on phone | **NOT TESTED** | No real Android/iOS device or Firebase account. |
| Sign-out | Firebase sign-out and private-state clearing | **NOT TESTED** | Static handler reviewed only. |
| Session restoration | Refresh and Firebase auth restoration | **NOT TESTED** | Requires live Firebase. |
| Auth failures/expired sessions | Firebase error paths | **NOT TESTED** | No emulator/live account. |
| Firestore ownership | Two accounts read/write isolation | **NOT TESTED** | Rules and UID paths reviewed; not emulator-tested. |
| Firestore save/restore | Profile, progress, and chat persistence | **NOT TESTED** | No cloud credentials; static code path reviewed. |
| Chat deletion | Clear saved chat then refresh | **FAIL — static code-path** | HIGH-01; existing message documents are not reconciled/deleted. |
| Gemini parsing | Steps/model_output/content/output_text/legacy shapes | **PASS** | Unit fixtures; no live response. |
| Gemini request | Correct input steps/history/system instruction | **PASS** | Unit tests and current official API contract review. |
| Gemini attachments | Request-builder audio/video shape | **PASS (mocked)** | Unit construction only; live provider not tested. |
| Other providers | OpenAI/Claude/Copilot/Meta calls | **NOT TESTED** | No provider keys/account validation. |
| Greeting behavior | English/Arabic greeting without topic routing | **PASS** | Browser regression tests. |
| Learning profile | Normalize, history, planner, task routing | **PASS** | Node test suites. |
| Learning engine | Evidence thresholds, XP, spaced intervals | **PASS (unit-level)** | Does not prove model classification reliability. |
| Mastery independence | Assisted answers cannot count | **PARTIAL / HIGH RISK** | Prompt asks for it, but application trusts provider boolean. |
| Assessment | Subject-specific question and evaluated answer | **FAIL** | Browser reproduced generic self-report quiz. |
| Learning Snapshot | Helper output generation | **PASS (unit coverage)** | Snapshot UI/copy flow not independently tested here. |
| File extraction | PDF/DOCX/PPTX and upload UI | **PARTIAL** | Static parser review; no parser corpus/browser upload test this audit. |
| Audio/video | Real Gemini multimodal request | **NOT TESTED** | Mock builder only; no provider credentials. |
| Arabic/English/French UI | Direction and visible translations | **PARTIAL** | Switch and direction pass; static English copy remains. |
| Mobile responsiveness | Narrow viewport overflow | **PASS (limited)** | 390×844 local browser only; not a device/browser matrix. |
| PWA installation/update | HTTPS install and SW update lifecycle | **NOT TESTED** | Local test mode skips service-worker registration. |
| Offline behavior | Offline startup and private data safety | **NOT TESTED** | Requires an actual controlled SW/offline run. |
| TWA | Android verified association | **NOT READY** | No assetlinks file, signed build, or fingerprint. |
| Accessibility | Keyboard/screen-reader/contrast | **PARTIAL** | Static inspection only; no axe/screen reader/contrast tooling. |
| Performance | Startup/API/memory timings | **NOT MEASURED** | No performance profile collected. |
| Dependency audit/build/lint | Package audit and production build | **NOT TESTED** | No package manifest or configured scripts; Firebase CLI unavailable. |

## H. Advertised feature verification

| Advertised feature | Actual implementation | Verification | Gap |
|---|---|---|---|
| Adaptive tutor | Provider task prompts include diagnosis/adaptation instructions; app records provider proposals | Static + unit tests | Quality depends on provider; no live learning study |
| Cognitive diagnosis / knowledge gaps | Prompt-directed reasoning and proposed concept states | Static only | Not a deterministic diagnosis engine |
| Mastery / independent understanding | Two distinct user-text signatures and evidence-level threshold | Unit tests | Independence is still asserted by the model (HIGH-03) |
| Assessment | Fixed three-choice self-report question | Local browser reproduced | Not a subject-specific assessment (HIGH-02) |
| Learning Profile | Profile normalization, history cap, summaries, preference prompts | Node tests pass | Cloud persistence not live-tested |
| Learning Snapshot | Engine generates structured snapshot | Unit/helper coverage | Storage notice is inaccurate (LOW-03) |
| Smart Weekly Planner | Capacity and allocation calculation, proposal status | Node tests pass | No calendar integration or guaranteed reminders; disclosure exists |
| Spaced repetition | Review interval/date calculations | Node tests pass | Scheduling only; no guaranteed push notification |
| Chat continuity | Firestore session/message storage under account UID | Static review | Clear-chat does not delete old persisted messages (HIGH-01) |
| Multi-provider AI | Browser adapters for five providers plus demo | Static review | All live provider calls NOT TESTED |
| File support | Browser text extraction and Gemini audio/video request construction | Static review/unit builder | Full parser/provider/device validation NOT TESTED |
| Account-private data | UID-scoped paths and default-deny rules | Static review | Emulator/two-account proof NOT TESTED |
| PWA | Manifest, icons, network-first service worker | Static validation | Offline/update/install behavior NOT TESTED |
| Android TWA | Metadata exists | Static review | Digital Asset Links/signing/build missing |
| Multilingual UI | Core labels translated for language choices | Browser partial | Several visible screen areas stay English |

## I. Recommended fix roadmap

### Phase 1 — Critical blockers (high-priority functional/integrity issues)

1. **HIGH — Make chat deletion delete persisted message records.** Files: `app1.js`, `auth/data-service.js`, `firestore.rules`, tests. Implement an ownership-checked deletion/reconciliation path; show success only after cloud delete; add emulator test for delete → reload → empty.
2. **HIGH — Replace the generic self-report assessment.** Files: `app1.js`, `ui-translations1.js`, browser/unit tests. Generate or define objective-specific questions, collect actual learner answers, and verify results without turning self-confidence into correctness.
3. **HIGH — Make mastery independent-evidence eligibility application-owned.** Files: `app1.js`, `auralearn-v34-engine.js`, `learning-profile1.js`, tests. Keep model-generated proposals advisory; record assistance/assessment context and deterministically enforce independent evidence/XP rules.

### Phase 2 — Core functionality

1. Test Gemini and each configured provider against authorized accounts, including malformed responses, HTTP errors, timeouts, 429/5xx, provider switching, and history.
2. Test PDF, DOCX, PPTX, text, MP3, and MP4 inputs with a representative corpus and explicit malformed/large-file boundaries.
3. Add behavior-level regression tests for repeated errors, hints followed by correct answers, subject changes, interrupted assessments, and refresh/session restoration.

### Phase 3 — Security and data integrity

1. **MEDIUM — Isolate code-lab execution.** File: `app1.js` and CSP/deployment config. Use a sandboxed origin/iframe or remove execution; verify the parent’s localStorage and globals are inaccessible.
2. **MEDIUM — Reduce BYOK exposure.** Files: `app1.js`, `learning-profile1.js`, `index.html`, `RELEASE-GUIDE.md`. Prefer an authenticated backend for shared credentials; move Gemini summary key to a request header; provide explicit BYOK recipient/storage warnings.
3. **MEDIUM — Run Firestore Emulator Suite authorization tests.** Files: `firestore.rules`, `auth/data-service.js`, tests. Prove account B cannot read/write account A paths and validate owner/path/immutable fields.
4. Inspect real deployment headers and configure CSP and complementary security headers at the hosting/CDN layer.

### Phase 4 — Performance and reliability

1. **MEDIUM — Measure then bound Firestore read/write concurrency.** File: `auth/data-service.js`. Use representative maximum-size fixtures and preserve ordering/error semantics.
2. **MEDIUM — Add aggregate attachment limits.** File: `app1.js`. Reject excessive combined media bytes before allocation/base64 conversion; validate browser memory and provider limits on phones.
3. Align Firestore `attachmentContext` limits with client serialization and test newline/control-character expansion.
4. Revisit retry policy for POST requests; respect provider `Retry-After` where appropriate and avoid duplicate paid operations.

### Phase 5 — UX and accessibility

1. **LOW — Complete Arabic/French localization** for all visible static markup and verify RTL/LTR at mobile and desktop sizes.
2. **LOW — Implement accessible dialogs** with semantics, initial focus, focus containment, restoration, and keyboard/screen-reader tests.
3. Correct the Learning Snapshot storage disclosure and indicate local-vs-provider summary generation.

### Phase 6 — Production readiness

1. Run Google sign-in, sign-out, refresh/session restoration, failure handling, and two-account isolation tests against the configured Firebase project and on physical Android/iOS devices.
2. Test PWA install, update, offline startup, SW cache behavior, and private-data handling on deployed HTTPS.
3. If TWA is intended, build/sign the Android app and publish verified Digital Asset Links using the actual certificate fingerprint; do not use placeholder signing values.
4. Review Firebase API-key restrictions, authorized domains, deployed rules/indexes, and provider account/model availability.
5. Add a reproducible build/lint/dependency-audit setup if the project is to be maintained as a production application.

## J. Final verdict

**READY FOR LIMITED INTERNAL TESTING.**

Evidence: all three Node test suites passed; all 17 JavaScript modules passed syntax checks; the browser audit suite reported 71 passing checks in its isolated test environment; local browser startup, narrow viewport, and Arabic/French direction switching worked.

Limitations: the assessment flow failed direct browser verification; chat deletion is defective by static persistence-path analysis; mastery independence relies on provider assertions; and real Firebase, Firestore isolation, Google sign-in, live AI providers, service-worker offline/update behavior, and TWA verification were not tested.

Use synthetic accounts/data and non-privileged BYOK values for internal testing. Do not begin controlled student testing until HIGH-01 through HIGH-03 are addressed and backend/security checks pass. No database schema migration was identified by this audit; no application files were modified.
