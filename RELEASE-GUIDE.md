# AuraLearn platform release guide

## Current delivery status

| Platform | Available now | Not available yet |
| --- | --- | --- |
| Android | Install the HTTPS PWA from Chrome | Signed APK, AAB, and verified TWA |
| Windows | Install the HTTPS PWA from Edge or Chrome | EXE/MSI desktop installer |
| iPhone/iPad | Install the HTTPS PWA from Safari using Add to Home Screen | Native iOS App Store application |

Do not publish APK, AAB, EXE, MSI, or App Store download links until those artifacts have been built, signed, and tested.

## Prerequisites for Android TWA

1. Publish the complete site, including `index.html`, `manifest1.json`, `sw1.js`, scripts, styles, and icons, at the configured HTTPS host.
2. Verify that the site returns HTTP 200 and that its manifest and service worker load at the published base path. The GitHub Pages URL is case-sensitive and is currently `https://squadcore-dev.github.io/auralearn/` (lowercase repository name). Upload the complete repository, including the `auth/` directory and `firebase-config.js`, before testing sign-in.
3. Install Node.js, Java 17, Android Studio, and the Android SDK (including platform tools and build tools).
4. Install Bubblewrap (`npm install --global @bubblewrap/cli`) and initialize/build the TWA from the published manifest. Review the generated Android project and test it on a physical Android device.
5. Generate and securely back up a release signing keystore. Never commit it or put its password in this repository.
6. Build both APK and AAB with the same release signing identity. Test installation, app links, offline launch, file selection, and persistence.
7. Obtain the actual SHA-256 signing-certificate fingerprint using `keytool -list -v -keystore <release-keystore> -alias <alias>`. Publish the generated Digital Asset Links JSON at:
   `https://squadcore-dev.github.io/.well-known/assetlinks.json`
   It must include package `com.squadcore.auralearn` and the actual fingerprint. The repository must publish that file at the host root's `.well-known` path; a repository subdirectory alone may result in the wrong URL.
8. Verify the Digital Asset Links endpoint and Android App Links/TWA verification before distribution. Keep release signing credentials backed up securely.

The local `twa-manifest.json` describes the desired package and host, but is not a built Android project and contains no signing certificate or verified Digital Asset Links fingerprint.

## AI provider keys

The current app is a browser-only Bring Your Own Key (BYOK) client. Provider keys are stored in browser `localStorage`, scoped by the signed-in Firebase UID, and sent directly from the browser to the chosen provider. They are not encrypted or protected from scripts running on the app origin. Do not enter organization-wide or otherwise privileged server credentials. For production use with shared credentials, add a server-side proxy with authentication, input validation, rate limiting, and secret management; no such proxy is included in this repository.

## Windows PWA

Use the deployed HTTPS site in Microsoft Edge or Chrome. Open the browser menu and select **Apps → Install AuraLearn** (Edge) or the browser's **Install AuraLearn** action (Chrome). This installs the PWA in its own application window; it is not an EXE/MSI package.

For an EXE/MSI release, create and review a Windows desktop wrapper or signed MSIX package, then test installation, updates, profile storage, file access, and offline behavior. No Windows native package is currently configured in this repository.

## iPhone/iPad PWA

1. Open the deployed HTTPS AuraLearn site in Safari.
2. Tap **Share**.
3. Select **Add to Home Screen**.
4. Tap **Add**.

This is an iOS PWA, not an App Store application. A native iOS release requires macOS with Xcode, an Apple Developer account, signing/provisioning, and App Store review.

## Firebase accounts and private cloud data

The app uses Firebase Authentication (Google provider) and Cloud Firestore. Each account's profile, settings, workspaces, sessions, messages, concepts, and notes are stored below `users/{uid}`. Original course files are stored in browser IndexedDB and are not synced. Chat uploads are parsed in the browser; extracted document text is included in the chat message and synced to that account's Firestore history. Raw chat-upload files are not retained there. Audio/video bytes are sent to Gemini for the request and are not stored in the chat message.

### Firebase project setup

1. Create a Firebase project and register a Web app. Copy its web-app configuration into `firebase-config.js`. These web configuration values are public identifiers, not service-account credentials; never put service-account keys or other secrets in frontend files.
2. In **Authentication → Sign-in method**, enable Google. Add `localhost`, `127.0.0.1`, and the exact production hostname under **Authorized domains**. Do not include URL schemes or paths.
3. Create a Cloud Firestore database in production mode. Deploy this repository's `firestore.rules` and `firestore.indexes.json` with the Firebase CLI or Firebase Console. Do not replace the default-deny catch-all rule with public access.
4. Restrict the Firebase Web API key to the production website referrers (and local development origins if needed). API-key restrictions are defense in depth; Firestore rules and Authentication enforce data access.
5. Serve the app over HTTPS (or localhost during development). The Firebase modules are ES modules and must be served from a web server, not opened as a `file://` page.

To deploy the Firestore definitions from this repository, install Firebase CLI, sign in with an account that has access to the project, then run:

```sh
npm install --global firebase-tools
firebase login
firebase deploy --only firestore:indexes --project auralearn-49bd1
```

AuraLearn uses Google popup sign-in when the app is hosted on a different origin from Firebase Auth; a popup-blocked error is shown instead of falling back to the known cross-origin redirect failure. On a same-origin Firebase Hosting deployment, Android and iOS/iPadOS use redirect sign-in, and desktop uses popup with redirect fallback. The service worker adds `Cross-Origin-Opener-Policy: same-origin-allow-popups` to controlled page navigations for popup sign-in. On a first visit it reloads once after taking control; hosts that support response-header configuration should set the same header directly as well.

**Mobile sign-in still requires a real-device check.** The current web config uses `auralearn-49bd1.firebaseapp.com` as `authDomain`, while this guide documents GitHub Pages as the production host. For this cross-domain setup the app uses popup sign-in to avoid Firebase redirect flows that depend on third-party storage. If mobile popup sign-in is blocked or unsupported by the in-app browser, open AuraLearn in Safari/Chrome and allow pop-ups, or host the app on the matching Firebase Hosting `firebaseapp.com` origin and verify redirect URIs and Authorized domains. Adding a hostname to Authorized domains alone does not resolve third-party-storage restrictions.

### Firebase code layout

- `firebase-config.js` holds the Firebase Web App configuration and is loaded by `index.html`.
- `firebase.js` initializes the Firebase app, Auth, and Firestore once; Auth uses Firebase's default browser persistence.
- `auth/auth-service.js` handles Google sign-in and reports Firebase auth-state changes immediately; `auth/data-service.js` contains per-UID Firestore operations.
- `auth/auth-bootstrap.js` keeps the private app gated until sign-in and data loading succeed.
- `index.html` shows the public landing page before sign-in; the private app script stays unloaded until authentication and account-data loading succeed. The signed-in app header then shows the Google profile.
- `firestore.rules` and `firestore.indexes.json` define backend authorization and query indexes.

### Account isolation checks before launch

1. Sign in with Google account A, create a workspace, a session, a note, and a concept, then reload and verify they persist.
2. Sign out and sign in with account B in a separate browser profile. Confirm account A's data is not shown and that B's new data remains separate after switching accounts.
3. In the Firebase Rules Playground or Emulator, verify that B cannot read or write any path under `users/{uid-of-A}`, including nested sessions and messages. Verify that writes with a mismatched `ownerId` or modified `createdAt` are denied.
4. Test Google sign-in and sign-out on the deployed HTTPS origin and confirm the authorized-domain configuration. Do not claim production readiness until these checks pass against the actual Firebase project.

