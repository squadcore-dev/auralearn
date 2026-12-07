function shouldUseGoogleRedirect({
  userAgent = "",
  mobilePlatform = false,
  platform = "",
  maxTouchPoints = 0
} = {}) {
  return Boolean(mobilePlatform) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
    (platform === "MacIntel" && Number(maxTouchPoints) > 1);
}

async function signInWithPreferredMethod({
  preferRedirect,
  popupSignIn,
  redirectSignIn
}) {
  if (preferRedirect) return redirectSignIn();
  try {
    return await popupSignIn();
  } catch (error) {
    if (error?.code === "auth/popup-blocked") return redirectSignIn();
    throw error;
  }
}

export { shouldUseGoogleRedirect, signInWithPreferredMethod };
