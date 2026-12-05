function prefersRedirectSignIn(userAgent) {
  return /iPhone|iPad|iPod|Android/i.test(userAgent);
}

export { prefersRedirectSignIn };
