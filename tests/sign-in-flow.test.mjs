import assert from "node:assert/strict";
import {
  shouldUseGoogleRedirect,
  signInWithPreferredMethod
} from "../auth/sign-in-flow.mjs";

assert.equal(shouldUseGoogleRedirect({ userAgent: "Mozilla/5.0 (Linux; Android 15)" }), true);
assert.equal(shouldUseGoogleRedirect({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS)" }), true);
assert.equal(shouldUseGoogleRedirect({ platform: "MacIntel", maxTouchPoints: 5 }), true);
assert.equal(shouldUseGoogleRedirect({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }), false);
assert.equal(shouldUseGoogleRedirect({ mobilePlatform: true }), true);

{
  const calls = [];
  await signInWithPreferredMethod({
    preferRedirect: true,
    popupSignIn: async () => calls.push("popup"),
    redirectSignIn: async () => calls.push("redirect")
  });
  assert.deepEqual(calls, ["redirect"]);
}

{
  const calls = [];
  await signInWithPreferredMethod({
    preferRedirect: false,
    popupSignIn: async () => {
      calls.push("popup");
      throw Object.assign(new Error("blocked"), { code: "auth/popup-blocked" });
    },
    redirectSignIn: async () => calls.push("redirect")
  });
  assert.deepEqual(calls, ["popup", "redirect"]);
}

{
  const popupError = Object.assign(new Error("popup closed"), { code: "auth/popup-closed-by-user" });
  await assert.rejects(signInWithPreferredMethod({
    preferRedirect: false,
    popupSignIn: async () => { throw popupError; },
    redirectSignIn: async () => assert.fail("Unexpected redirect fallback.")
  }), (error) => error === popupError);
}

console.log("Google sign-in flow tests passed.");
