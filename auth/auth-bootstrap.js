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
  let recoveryApi = null;
  let conflictMergeApi = null;
  let conflictDraftApi = null;
  let hasLoadedApp = false;
  let wasAuthenticated = false;
  let loadedAuthUid = null;
  let requiresAppReload = false;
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
    if (typeof window.auralearnSyncUnifiedProfile === "function") {
      window.auralearnSyncUnifiedProfile();
    }
  }

  function startRealtimeSync(uid) {
    if (!dataApi || typeof dataApi.startRealtimeSync !== "function") return;
    Promise.resolve(window.auralearnRealtimeReady).then(() => {
      if (loadedAuthUid !== uid) return;
      if (typeof window.auralearnApplyCloudChange !== "function") {
        throw new Error("Realtime state integration is unavailable.");
      }
      dataApi.startRealtimeSync(uid, window.auralearnApplyCloudChange, (error, details) => {
        console.error("AuraLearn realtime synchronization failed:", error, details);
        const message = error?.code === "permission-denied"
          ? "Live sync was denied by Firestore. Your current local state was preserved."
          : `Live sync paused: ${error?.message || "Firestore listener failed."}`;
        if (typeof window.auralearnRealtimeError === "function") {
          window.auralearnRealtimeError(error, message);
        } else {
          setStatus(message, true, true);
        }
      });
    }).catch((error) => {
      console.error("AuraLearn realtime synchronization could not start:", error);
      if (typeof window.auralearnRealtimeError === "function") {
        window.auralearnRealtimeError(error, `Live sync could not start: ${error.message}`);
      } else {
        setStatus(`Live sync could not start: ${error.message}`, true, true);
      }
    });
  }

  function loadAppScript(uid = "") {
    if (hasLoadedApp) {
      if (uid) startRealtimeSync(uid);
      return;
    }
    hasLoadedApp = true;
    const script = document.createElement("script");
    script.src = "./app1.js";
    script.onload = () => {
      if (uid) startRealtimeSync(uid);
    };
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
    document.body.classList.remove("mobile-app-active");
    document.documentElement.classList.remove("mobile-app-active");
  }

  function clearPrivateSession() {
    if (dataApi?.stopRealtimeSync) dataApi.stopRealtimeSync(loadedAuthUid || undefined);
    hidePrivateApp();
    if (loadedAuthUid) requiresAppReload = true;
    delete window.AURALEARN_INITIAL_STATE;
    delete window.AURALEARN_INITIAL_CLOUD_DATA;
    delete window.AURALEARN_INITIAL_SAVE_REQUIRED;
    delete window.AURALEARN_IMPORT_LEGACY;
    delete window.AURALEARN_CLOUD_BASELINE_STATE;
    delete window.AURALEARN_RECOVERY_CONFLICTS;
    delete window.AURALEARN_CONFLICT_RECOVERY;
    delete window.AURALEARN_CONFLICT_RECOVERY_ERROR;
    delete window.auralearnAuth;
    delete window.auralearnData;
    delete window.auralearnApplyCloudChange;
    delete window.auralearnRealtimeError;
    delete window.auralearnRealtimeReady;
  }

  async function start() {
    if (testMode) {
      if (gate) gate.hidden = true;
      if (app) app.hidden = false;
      document.body.classList.add("mobile-app-active");
      document.documentElement.classList.add("mobile-app-active");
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
      const [authModule, dataModule, recoveryModule, conflictMergeModule, conflictDraftModule] = await Promise.all([
        import("./auth-service.js"),
        import("./data-service.js"),
        import("./recovery-flow.mjs"),
        import("./conflict-merge.mjs"),
        import("./conflict-draft.mjs")
      ]);
      authApi = authModule;
      dataApi = dataModule.dataService;
      recoveryApi = recoveryModule;
      conflictMergeApi = conflictMergeModule;
      conflictDraftApi = conflictDraftModule;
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
      clearPrivateSession();
      setStatus(authErrorMessage(error), true);
      if (retryButton) retryButton.hidden = false;
      return;
    }
    if (!user) {
      clearPrivateSession();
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

    if (requiresAppReload) {
      window.location.reload();
      return;
    }

    if (loadedAuthUid === user.uid) {
      startRealtimeSync(user.uid);
      return;
    }

    if (loadedAuthUid && loadedAuthUid !== user.uid) {
      clearPrivateSession();
      window.location.reload();
      return;
    }

    wasAuthenticated = true;
    if (signInButton) signInButton.hidden = true;
    if (retryButton) retryButton.hidden = true;
    setStatus("Loading your private learning data…", false, true);
    try {
      let initialState = await recoveryApi.loadAccountForRecovery(user.uid, user, dataApi);
      const hasCloudData = initialState.__hasCloudData === true;
      const needsCloudInitialization = initialState.__needsCloudInitialization === true;
      delete initialState.__hasCloudData;
      delete initialState.__needsCloudInitialization;
      let cloudBaselineState = JSON.parse(JSON.stringify(initialState));
      let hasPendingConflictDraft = false;
      try {
        const recoveryRecord = await conflictDraftApi.getConflictRecovery(user.uid);
        window.AURALEARN_CONFLICT_RECOVERY = recoveryRecord || null;
        if (recoveryRecord?.pending) {
          const pending = recoveryRecord.pending;
          if (pending.uid !== user.uid || !pending.base || !pending.local) {
            throw new Error("The saved conflict draft does not match the signed-in account.");
          }
          const recovered = conflictMergeApi.mergeConflictState(
            pending.base,
            pending.local,
            initialState
          );
          initialState = recovered.state;
          window.AURALEARN_RECOVERY_CONFLICTS = recovered.conflicts;
          hasPendingConflictDraft = true;
        }
      } catch (recoveryError) {
        console.error("AuraLearn could not read its saved conflict draft:", recoveryError);
        window.AURALEARN_CONFLICT_RECOVERY_ERROR = recoveryError.message;
        setStatus(
          `Your cloud account loaded, but a saved local recovery draft could not be checked: ${recoveryError.message}`,
          true,
          true
        );
      }
      window.AURALEARN_CLOUD_BASELINE_STATE = cloudBaselineState;
      window.AURALEARN_INITIAL_STATE = initialState;
      window.AURALEARN_INITIAL_CLOUD_DATA = hasCloudData;
      window.AURALEARN_INITIAL_SAVE_REQUIRED =
        !hasCloudData || needsCloudInitialization || hasPendingConflictDraft;
      if (!hasCloudData && !hasPendingConflictDraft) {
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
            window.AURALEARN_INITIAL_SAVE_REQUIRED = true;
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
      loadedAuthUid = user.uid;
      const accountLabel = document.getElementById("authAccountLabel");
      if (accountLabel) accountLabel.textContent = user.email || user.displayName || "Google account";
      showAccountProfile(user);
      if (app) app.hidden = false;
      if (gate) gate.hidden = true;
      document.body.classList.add("mobile-app-active");
      document.documentElement.classList.add("mobile-app-active");
      loadAppScript(user.uid);
    } catch (loadError) {
      clearPrivateSession();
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
