function isMobileBrowser({
  userAgent = "",
  mobilePlatform = false,
  platform = "",
  maxTouchPoints = 0
} = {}) {
  return Boolean(mobilePlatform) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
    (platform === "MacIntel" && Number(maxTouchPoints) > 1);
}

function isSameAuthOrigin(authDomain, hostname) {
  return typeof authDomain === "string" &&
    typeof hostname === "string" &&
    authDomain.length > 0 &&
    authDomain.toLowerCase() === hostname.toLowerCase();
}

function shouldUseGoogleRedirect({ mobile, authDomain, hostname } = {}) {
  return Boolean(mobile && isSameAuthOrigin(authDomain, hostname));
}

async function signInWithPreferredMethod({
  preferRedirect,
  popupSignIn,
  redirectSignIn,
  allowRedirectFallback = true
}) {
  if (preferRedirect) return redirectSignIn();
  try {
    return await popupSignIn();
  } catch (error) {
    if (error?.code === "auth/popup-blocked" && allowRedirectFallback) {
      return redirectSignIn();
    }
    throw error;
  }
}

export {
  isMobileBrowser,
  isSameAuthOrigin,
  shouldUseGoogleRedirect,
  signInWithPreferredMethod
};
