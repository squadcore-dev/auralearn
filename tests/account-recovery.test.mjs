import assert from "node:assert/strict";
import { loadAccountForRecovery } from "../auth/recovery-flow.mjs";

const user = {
  uid: "uid-student-a",
  email: "student@example.test",
  displayName: "Student",
  photoURL: "https://example.test/avatar.png"
};

{
  const calls = [];
  const cloudState = {
    students: [{ id: "student-a", xp: 240, subjects: [{ id: "algebra" }] }]
  };
  const result = await loadAccountForRecovery(user.uid, user, {
    loadAppState: async (uid, authUser) => {
      calls.push(["load", uid, authUser.uid]);
      return cloudState;
    },
    ensureUserRecord: async (uid, profile) => {
      calls.push(["ensure", uid, profile.email]);
    }
  });

  assert.equal(result, cloudState);
  assert.deepEqual(calls, [
    ["load", "uid-student-a", "uid-student-a"],
    ["ensure", "uid-student-a", "student@example.test"]
  ]);
}

{
  let metadataWrites = 0;
  await assert.rejects(loadAccountForRecovery(user.uid, user, {
    loadAppState: async () => {
      throw Object.assign(new Error("missing index"), { code: "failed-precondition" });
    },
    ensureUserRecord: async () => {
      metadataWrites += 1;
    }
  }), /missing index/);
  assert.equal(metadataWrites, 0);
}

{
  let metadataWrites = 0;
  await assert.rejects(loadAccountForRecovery(user.uid, user, {
    loadAppState: async () => null,
    ensureUserRecord: async () => {
      metadataWrites += 1;
    }
  }), /invalid learner state/);
  assert.equal(metadataWrites, 0);
}

await assert.rejects(loadAccountForRecovery(user.uid, { ...user, uid: "uid-student-b" }, {
  loadAppState: async () => ({}),
  ensureUserRecord: async () => {}
}), /authenticated Firebase UID/);

console.log("Account recovery ordering tests passed.");
