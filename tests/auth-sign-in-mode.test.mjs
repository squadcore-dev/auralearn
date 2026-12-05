import assert from "node:assert/strict";
import { prefersRedirectSignIn } from "../auth/sign-in-mode.mjs";

assert.equal(prefersRedirectSignIn("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), false);
assert.equal(prefersRedirectSignIn("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), true);
assert.equal(prefersRedirectSignIn("Mozilla/5.0 (Linux; Android 14)"), true);

console.log("Auth sign-in mode tests passed.");
