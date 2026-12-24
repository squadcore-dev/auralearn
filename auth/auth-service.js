import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { auth } from "../firebase.js";
import {
  isMobileBrowser,
  isSameAuthOrigin,
  shouldUseGoogleRedirect,
  signInWithPreferredMethod
} from "./sign-in-flow.mjs";

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

async function signInWithGoogle() {
  const isMobile = isMobileBrowser({
    userAgent: navigator.userAgent,
    mobilePlatform: navigator.userAgentData?.mobile,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints
  });
  const authDomain = window.AURALEARN_FIREBASE_CONFIG?.authDomain || "";
  const sameAuthOrigin = isSameAuthOrigin(authDomain, window.location.hostname);
  try {
    await signInWithPreferredMethod({
      preferRedirect: shouldUseGoogleRedirect({
        mobile: isMobile,
        authDomain,
        hostname: window.location.hostname
      }),
      allowRedirectFallback: sameAuthOrigin,
      popupSignIn: () => signInWithPopup(auth, googleProvider),
      redirectSignIn: () => signInWithRedirect(auth, googleProvider)
    });
  } catch (error) {
    console.error("AuraLearn Google sign-in failed:", error);
    throw error;
  }
}

async function signOut() {
  await firebaseSignOut(auth);
}

async function subscribeToAuth(callback) {
  const unsubscribe = onAuthStateChanged(
    auth,
    (user) => callback(user, null),
    (error) => callback(null, error)
  );
  try {
    const redirectResult = await getRedirectResult(auth);
    if (redirectResult?.user) {
      console.info("AuraLearn Google redirect sign-in completed.");
    }
  } catch (error) {
    unsubscribe();
    console.error("AuraLearn could not complete Google redirect sign-in:", error);
    throw error;
  }
  return unsubscribe;
}

export { signInWithGoogle, signOut, subscribeToAuth };
