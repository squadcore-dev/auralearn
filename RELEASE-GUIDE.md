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
2. Verify that the site returns HTTP 200 and that its manifest and service worker load at the published base path. The current checked URL, `https://squadcore-dev.github.io/AuraLearn/`, returned HTTP 404 during this audit; fix the GitHub Pages deployment or provide the correct production URL before building.
3. Install Node.js, Java 17, Android Studio, and the Android SDK (including platform tools and build tools).
4. Install Bubblewrap (`npm install --global @bubblewrap/cli`) and initialize/build the TWA from the published manifest. Review the generated Android project and test it on a physical Android device.
5. Generate and securely back up a release signing keystore. Never commit it or put its password in this repository.
6. Build both APK and AAB with the same release signing identity. Test installation, app links, offline launch, file selection, and persistence.
7. Obtain the actual SHA-256 signing-certificate fingerprint using `keytool -list -v -keystore <release-keystore> -alias <alias>`. Publish the generated Digital Asset Links JSON at:
   `https://squadcore-dev.github.io/.well-known/assetlinks.json`
   It must include package `com.squadcore.auralearn` and the actual fingerprint. The repository must publish that file at the host root's `.well-known` path; a repository subdirectory alone may result in the wrong URL.
8. Verify the Digital Asset Links endpoint and Android App Links/TWA verification before distribution. Keep release signing credentials backed up securely.

The local `twa-manifest.json` describes the desired package and host, but is not a built Android project and contains no signing certificate or verified Digital Asset Links fingerprint.

## Windows PWA

Use the deployed HTTPS site in Microsoft Edge or Chrome. Open the browser menu and select **Apps → Install AuraLearn** (Edge) or the browser's **Install AuraLearn** action (Chrome). This installs the PWA in its own application window; it is not an EXE/MSI package.

For an EXE/MSI release, create and review a Windows desktop wrapper or signed MSIX package, then test installation, updates, profile storage, file access, and offline behavior. No Windows native package is currently configured in this repository.

## iPhone/iPad PWA

1. Open the deployed HTTPS AuraLearn site in Safari.
2. Tap **Share**.
3. Select **Add to Home Screen**.
4. Tap **Add**.

This is an iOS PWA, not an App Store application. A native iOS release requires macOS with Xcode, an Apple Developer account, signing/provisioning, and App Store review.

## Shared account and progress limitation

AuraLearn currently has no authentication service or shared backend. Student profiles, conversations, XP, mastery, assessments, settings, and course data are stored locally in the browser (with course files in IndexedDB). Installing on another platform or device does not synchronize those records. Do not promise cross-device accounts or data sync until a secure backend and migration plan are implemented.

