import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { auth } from "../firebase.js";
import { ensureUserRecord } from "./data-service.js";

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

function isRedirectPreferred() {
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    /(^|\.)github\.io$/i.test(window.location.hostname);
}

async function signInWithGoogle() {
  if (isRedirectPreferred()) {
    await signInWithRedirect(auth, googleProvider);
    return;
  }
  try {
    let timeoutId;
    const popupTimeout = new Promise((_, reject) => {
      timeoutId = window.setTimeout(() => {
        const error = new Error("Google sign-in did not respond.");
        error.code = "auth/popup-timeout";
        reject(error);
      }, 30000);
    });

    try {
      await Promise.race([
        signInWithPopup(auth, googleProvider),
        popupTimeout
      ]);
    } finally {
      window.clearTimeout(timeoutId);
    }
  } catch (error) {
    if (error.code === "auth/popup-blocked" || error.code === "auth/popup-timeout") {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    throw error;
  }
}

async function signOut() {
  await firebaseSignOut(auth);
}

async function subscribeToAuth(callback) {
  const unsubscribe = onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback(null, null);
      return;
    }
    try {
      await ensureUserRecord(user.uid, {
        email: user.email || "",
        displayName: user.displayName || "",
        photoURL: user.photoURL || ""
      });
      callback(user, null);
    } catch (error) {
      callback(null, error);
    }
  }, (error) => callback(null, error));
  void getRedirectResult(auth).catch((error) => callback(null, error));
  return unsubscribe;
}

export { signInWithGoogle, signOut, subscribeToAuth };
