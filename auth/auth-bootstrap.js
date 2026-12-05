(function () {
  const testMode = new URLSearchParams(window.location.search).get("auratest") === "1";
  const gate = document.getElementById("authGate");
  const app = document.querySelector(".app-layout");
  const signInButton = document.getElementById("googleSignInBtn");
  const retryButton = document.getElementById("authRetryBtn");
  const status = document.getElementById("authStatus");
  const accountChip = document.getElementById("authAccountChip");
  const accountInitial = document.getElementById("authAccountInitial");
  const accountName = document.getElementById("authAccountName");
  const accountPhoto = document.getElementById("authAccountPhoto");
  let authApi = null;
  let dataApi = null;
  let hasLoadedApp = false;
  let wasAuthenticated = false;
  let authStateUnsubscribe = null;
  let authRetryInFlight = false;

  function setStatus(message, isError, isVisible = false) {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = isError ? "error" : "info";
    status.hidden = !isError && !isVisible;
  }

  function authErrorMessage(error) {
    if (error?.code === "auth/unauthorized-domain") {
      return `Firebase does not authorize "${window.location.hostname}". Add this hostname under Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    if (error?.code === "auth/operation-not-allowed") {
      return "Google sign-in is disabled for this Firebase project. Enable the Google provider under Firebase Console → Authentication → Sign-in method.";
    }
    if (error?.code === "auth/popup-closed-by-user") {
      return "The Google sign-in window closed before sign-in finished. Keep it open until AuraLearn returns.";
    }
    if (error?.code === "auth/popup-blocked") {
      return "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.";
    }
    if (error?.code === "auth/popup-timeout") {
      return "Google sign-in did not respond in time. Check your connection or pop-up blocker, then try again.";
    }
    if (error?.code === "auth/network-request-failed") {
      return "Google sign-in could not reach Firebase. Check your connection and try again.";
    }
    return error?.message || "Google sign-in failed.";
  }

  function dataLoadErrorMessage(error) {
    if (error?.code === "failed-precondition" && /index/i.test(error.message || "")) {
      return "Firestore needs a composite index. Deploy firestore.indexes.json for this Firebase project, then choose Try again.";
    }
    if (error?.code === "permission-denied") {
      return "Firestore denied access. Confirm the latest firestore.rules are deployed to this Firebase project, then choose Try again.";
    }
    return error?.message || "Could not load your private data.";
  }

  function showAccountProfile(user) {
    const label = user.displayName || user.email || "My profile";
    if (accountName) accountName.textContent = label;
    if (accountInitial) accountInitial.textContent = label.trim().charAt(0).toUpperCase() || "A";
    if (accountPhoto) {
      const photoURL = typeof user.photoURL === "string" ? user.photoURL : "";
      let isSecurePhoto = false;
      try {
        isSecurePhoto = new URL(photoURL).protocol === "https:";
      } catch {
        isSecurePhoto = false;
      }
      if (isSecurePhoto) {
        accountPhoto.src = photoURL;
        accountPhoto.hidden = false;
        if (accountInitial) accountInitial.hidden = true;
        accountPhoto.onerror = () => {
          accountPhoto.hidden = true;
          if (accountInitial) accountInitial.hidden = false;
        };
      }
    }
    if (accountChip) accountChip.hidden = false;
  }

  function loadAppScript() {
    if (hasLoadedApp) return;
    hasLoadedApp = true;
    const script = document.createElement("script");
    script.src = "./app1.js";
    script.onerror = () => {
      hasLoadedApp = false;
      setStatus("The application could not be loaded. Check the deployment files and retry.", true);
      if (retryButton) retryButton.hidden = false;
    };
    document.body.appendChild(script);
  }

  function hidePrivateApp() {
    if (app) app.hidden = true;
    if (gate) gate.hidden = false;
  }

  async function start() {
    if (testMode) {
      if (gate) gate.hidden = true;
      if (app) app.hidden = false;
      loadAppScript();
      return;
    }

    const config = window.AURALEARN_FIREBASE_CONFIG || {};
    const configured = config.apiKey && !config.apiKey.startsWith("YOUR_") &&
      config.projectId && !config.projectId.startsWith("YOUR_") &&
      config.appId && !config.appId.startsWith("YOUR_");
    if (!configured) {
      setStatus("Authentication is not configured. Add this app’s Firebase web config to firebase-config.js; private app data remains locked.", true);
      return;
    }
    if (window.location.protocol === "file:") {
      setStatus("Google sign-in cannot run from a file:// address. Serve the app from localhost or HTTPS, and authorize that hostname in Firebase.", true);
      return;
    }

    setStatus("Connecting securely…", false, true);
    try {
      const [authModule, dataModule] = await Promise.all([
        import("./auth-service.js"),
        import("./data-service.js")
      ]);
      authApi = authModule;
      dataApi = dataModule.dataService;
      if (signInButton) {
        signInButton.hidden = false;
        signInButton.disabled = false;
        signInButton.addEventListener("click", async () => {
          signInButton.disabled = true;
          setStatus("Opening Google sign-in…", false, true);
          try {
            await authApi.signInWithGoogle();
          } catch (error) {
            console.error("AuraLearn sign-in button handler failed:", error);
            setStatus(authErrorMessage(error), true);
            signInButton.disabled = false;
          }
        });
      }

      const retryAuth = async () => {
        if (authRetryInFlight) return;
        authRetryInFlight = true;
        if (retryButton) retryButton.hidden = true;
        setStatus("Checking your sign-in…", false, true);
        if (authStateUnsubscribe) {
          authStateUnsubscribe();
          authStateUnsubscribe = null;
        }
        try {
          authStateUnsubscribe = await authApi.subscribeToAuth(handleAuthState);
        } catch (error) {
          console.error("AuraLearn could not start auth-state monitoring:", error);
          setStatus(authErrorMessage(error), true);
          if (retryButton) retryButton.hidden = false;
        } finally {
          authRetryInFlight = false;
        }
      };
      if (retryButton) retryButton.addEventListener("click", retryAuth);
      void retryAuth();
    } catch (error) {
      console.error("AuraLearn secure services could not start:", error);
      setStatus(`Secure services could not start: ${error.message}`, true);
      if (retryButton) retryButton.hidden = false;
    }
  }

  async function handleAuthState(user, error) {
    if (error) {
      hidePrivateApp();
      setStatus(authErrorMessage(error), true);
      if (retryButton) retryButton.hidden = false;
      return;
    }
    if (!user) {
      hidePrivateApp();
      if (wasAuthenticated) {
        window.location.reload();
        return;
      }
      setStatus("Sign in with Google to open your private learning space.");
      if (signInButton) {
        signInButton.hidden = false;
        signInButton.disabled = false;
      }
      return;
    }

    wasAuthenticated = true;
    if (signInButton) signInButton.hidden = true;
    if (retryButton) retryButton.hidden = true;
    setStatus("Loading your private learning data…", false, true);
    try {
      await dataApi.ensureUserRecord(user.uid, {
        email: user.email || "",
        displayName: user.displayName || "",
        photoURL: user.photoURL || ""
      });
      const initialState = await dataApi.loadAppState(user.uid, user);
      const hasCloudData = initialState.__hasCloudData === true;
      delete initialState.__hasCloudData;
      window.AURALEARN_INITIAL_STATE = initialState;
      if (!hasCloudData) {
        const legacyKey = "auralearn_v34_state";
        const migratedUidKey = "auralearn_v34_legacy_owner_uid";
        const legacyRaw = window.localStorage.getItem(legacyKey);
        const previousOwnerUid = window.localStorage.getItem(migratedUidKey);
        if (legacyRaw && previousOwnerUid && previousOwnerUid !== user.uid) {
          setStatus("Browser-only learning data belongs to a different account and was not imported.", true);
        } else if (legacyRaw && !previousOwnerUid && window.confirm(
          "This browser has older local AuraLearn data. Import it into this signed-in Google account? Only continue if this data belongs to you and this is not a shared device."
        )) {
          try {
            const legacyState = JSON.parse(legacyRaw);
            if (!legacyState || typeof legacyState !== "object" || Array.isArray(legacyState)) {
              throw new Error("The old local learning data is not a valid AuraLearn record.");
            }
            window.AURALEARN_IMPORT_LEGACY = true;
            window.AURALEARN_INITIAL_STATE = legacyState;
          } catch (error) {
            setStatus(`The old local data could not be imported: ${error.message}`, true);
          }
        } else {
          window.AURALEARN_INITIAL_STATE = initialState;
        }
      } else {
        window.AURALEARN_INITIAL_STATE = initialState;
      }
      window.auralearnAuth = {
        signInWithGoogle: authApi.signInWithGoogle,
        signOut: authApi.signOut,
        uid: user.uid,
        email: user.email || "",
        displayName: user.displayName || ""
      };
      window.auralearnData = dataApi;
      const accountLabel = document.getElementById("authAccountLabel");
      if (accountLabel) accountLabel.textContent = user.email || user.displayName || "Google account";
      showAccountProfile(user);
      if (app) app.hidden = false;
      if (gate) gate.hidden = true;
      loadAppScript();
    } catch (loadError) {
      hidePrivateApp();
      setStatus(dataLoadErrorMessage(loadError), true);
      if (retryButton) retryButton.hidden = false;
    }
  }

  const signOutButton = document.getElementById("authSignOutBtn");
  if (signOutButton) {
    signOutButton.addEventListener("click", async () => {
      signOutButton.disabled = true;
      try {
        if (window.flushCloudSave) await window.flushCloudSave();
        if (authApi) await authApi.signOut();
      } catch (error) {
        setStatus(`Sign-out failed: ${error.message}`, true);
        signOutButton.disabled = false;
      }
    });
  }

  void start();
})();
