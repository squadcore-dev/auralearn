import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp } from "firebase/app";
import {
  Timestamp,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc
} from "firebase/firestore";
import {
  createRevisionToken,
  transactIfRevisionMatches
} from "../../auth/versioned-write.mjs";

const PROJECT_ID = "demo-auralearn-stage1";
const HOST = "127.0.0.1";
const PORT = 8080;
const RULES = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
let environment;

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { host: HOST, port: PORT, rules: RULES }
  });
});

after(async () => {
  await environment?.cleanup();
});

beforeEach(async () => {
  await environment.clearFirestore();
});

function profilePath(uid) {
  return `users/${uid}/profile/main`;
}

function profileData(uid, updatedAt = Timestamp.fromMillis(1700000000000)) {
  return {
    ownerId: uid,
    activeStudentId: `student-${uid}`,
    students: [],
    globalLearningContext: "{}",
    createdAt: Timestamp.fromMillis(1699999999000),
    updatedAt
  };
}

function accountDb(uid, device = "device") {
  return environment.authenticatedContext(uid, { device }).firestore();
}

async function seedProfile(uid, data = profileData(uid)) {
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    await setDoc(doc(firestore, profilePath(uid)), data);
  });
}

async function readRevision(db, uid) {
  const snapshot = await getDoc(doc(db, profilePath(uid)));
  assert.equal(snapshot.exists(), true);
  return createRevisionToken(snapshot.data());
}

function updateProfile(db, uid, expectedRevision, fields) {
  return transactIfRevisionMatches({
    db,
    ref: doc(db, profilePath(uid)),
    runTransaction,
    operation: "update",
    expectedRevision,
    payload: { ...fields, updatedAt: serverTimestamp() }
  });
}

test("matching updatedAt revision permits a profile update", async () => {
  await seedProfile("student-a");
  const db = accountDb("student-a");
  const revision = await readRevision(db, "student-a");

  await updateProfile(db, "student-a", revision, { globalLearningContext: "{\"v\":1}" });

  const saved = await getDoc(doc(db, profilePath("student-a")));
  assert.equal(saved.data().globalLearningContext, "{\"v\":1}");
  assert.ok(saved.data().updatedAt instanceof Timestamp);
  assert.notEqual(saved.data().updatedAt.isEqual(revision.updatedAt), true);
});

test("a stale write is rejected and leaves the cloud winner and local draft intact", async () => {
  await seedProfile("student-a");
  const dbA = accountDb("student-a", "device-a");
  const dbB = accountDb("student-a", "device-b");
  const baseline = await readRevision(dbA, "student-a");
  const localDraft = { globalLearningContext: "{\"draft\":\"keep me\"}" };

  await updateProfile(dbA, "student-a", baseline, {
    globalLearningContext: "{\"cloud\":\"newer\"}"
  });
  await assert.rejects(
    updateProfile(dbB, "student-a", baseline, localDraft),
    (error) => error.code === "sync/conflict"
  );

  const saved = await getDoc(doc(dbA, profilePath("student-a")));
  assert.equal(saved.data().globalLearningContext, "{\"cloud\":\"newer\"}");
  assert.deepEqual(localDraft, { globalLearningContext: "{\"draft\":\"keep me\"}" });
});

test("matching revision permits deletion", async () => {
  await seedProfile("student-a");
  const db = accountDb("student-a");
  const ref = doc(db, profilePath("student-a"));
  const revision = await readRevision(db, "student-a");

  await transactIfRevisionMatches({
    db,
    ref,
    runTransaction,
    operation: "delete",
    expectedRevision: revision
  });

  assert.equal((await getDoc(ref)).exists(), false);
});

test("stale deletion is rejected and does not remove a newer document", async () => {
  await seedProfile("student-a");
  const db = accountDb("student-a");
  const ref = doc(db, profilePath("student-a"));
  const staleRevision = await readRevision(db, "student-a");
  await updateProfile(db, "student-a", staleRevision, {
    globalLearningContext: "{\"kept\":true}"
  });

  await assert.rejects(transactIfRevisionMatches({
    db,
    ref,
    runTransaction,
    operation: "delete",
    expectedRevision: staleRevision
  }), (error) => error.code === "sync/conflict");
  assert.equal((await getDoc(ref)).exists(), true);
  assert.equal((await getDoc(ref)).data().globalLearningContext, "{\"kept\":true}");
});

test("two concurrent writes from one baseline commit once and reject the retried stale writer", async () => {
  await seedProfile("student-a");
  const dbA = accountDb("student-a", "device-a");
  const dbB = accountDb("student-a", "device-b");
  const baseline = await readRevision(dbA, "student-a");
  const results = await Promise.allSettled([
    updateProfile(dbA, "student-a", baseline, { globalLearningContext: "{\"device\":\"a\"}" }),
    updateProfile(dbB, "student-a", baseline, { globalLearningContext: "{\"device\":\"b\"}" })
  ]);

  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  const rejected = results.find((result) => result.status === "rejected");
  assert.equal(rejected.reason.code, "sync/conflict");
  const finalValue = (await getDoc(doc(dbA, profilePath("student-a")))).data().globalLearningContext;
  assert.ok(["{\"device\":\"a\"}", "{\"device\":\"b\"}"].includes(finalValue));
});

test("missing documents reject update/delete and permit create-only writes", async () => {
  const db = accountDb("student-a");
  const ref = doc(db, profilePath("student-a"));
  const absentRevision = await createRevisionToken({
    updatedAt: null,
    ownerId: "student-a",
    activeStudentId: "student-student-a",
    students: [],
    globalLearningContext: "{}"
  });

  await assert.rejects(transactIfRevisionMatches({
    db, ref, runTransaction, operation: "update", expectedRevision: absentRevision,
    payload: { globalLearningContext: "should not create", updatedAt: serverTimestamp() }
  }), (error) => error.code === "sync/conflict");
  await assert.rejects(transactIfRevisionMatches({
    db, ref, runTransaction, operation: "delete", expectedRevision: absentRevision
  }), (error) => error.code === "sync/conflict");

  await transactIfRevisionMatches({
    db,
    ref,
    runTransaction,
    operation: "set",
    expectMissing: true,
    payload: {
      ...profileData("student-a"),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }
  });
  assert.equal((await getDoc(ref)).exists(), true);
});

test("serverTimestamp resolves to a Firestore Timestamp and timestamp nanoseconds matter", async () => {
  const fixedTime = new Timestamp(1800000000, 123456000);
  await seedProfile("student-a", profileData("student-a", fixedTime));
  const db = accountDb("student-a");
  const ref = doc(db, profilePath("student-a"));
  const baseline = await readRevision(db, "student-a");

  const sameSecondsDifferentNanos = new Timestamp(1800000000, 123457000);
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    await updateDoc(doc(firestore, profilePath("student-a")), {
      updatedAt: sameSecondsDifferentNanos
    });
  });
  await assert.rejects(
    updateProfile(db, "student-a", baseline, { globalLearningContext: "{\"stale\":true}" }),
    (error) => error.code === "sync/conflict"
  );

  const latest = await readRevision(db, "student-a");
  await updateProfile(db, "student-a", latest, { globalLearningContext: "{\"serverTime\":true}" });
  const written = (await getDoc(ref)).data().updatedAt;
  assert.ok(written instanceof Timestamp);
  assert.equal(Number.isInteger(written.nanoseconds), true);
  assert.equal(typeof written.toDate().toISOString(), "string");
});

test("identical timestamps with changed document contents still conflict", async () => {
  const fixedTime = Timestamp.fromMillis(1800000000000);
  await seedProfile("student-a", profileData("student-a", fixedTime));
  const db = accountDb("student-a");
  const staleRevision = await readRevision(db, "student-a");

  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    await updateDoc(doc(firestore, profilePath("student-a")), {
      globalLearningContext: "{\"admin\":\"changed-with-same-revision\"}"
    });
  });

  await assert.rejects(
    updateProfile(db, "student-a", staleRevision, { globalLearningContext: "{\"stale\":true}" }),
    (error) => error.code === "sync/conflict"
  );
  assert.equal(
    (await getDoc(doc(db, profilePath("student-a")))).data().globalLearningContext,
    "{\"admin\":\"changed-with-same-revision\"}"
  );
});

test("legacy missing or string updatedAt revisions are updated safely", async () => {
  const missingTimestamp = profileData("student-a");
  delete missingTimestamp.updatedAt;
  await seedProfile("student-a", missingTimestamp);
  const db = accountDb("student-a");
  const initialRevision = await readRevision(db, "student-a");

  await updateProfile(db, "student-a", initialRevision, {
    globalLearningContext: "{\"migrated\":\"missing-timestamp\"}"
  });
  await assert.rejects(
    updateProfile(db, "student-a", initialRevision, {
      globalLearningContext: "{\"stale\":\"missing-timestamp\"}"
    }),
    (error) => error.code === "sync/conflict"
  );

  await seedProfile("student-b", {
    ...profileData("student-b"),
    updatedAt: "legacy-string-revision"
  });
  const legacyDb = accountDb("student-b");
  const legacyRevision = await readRevision(legacyDb, "student-b");
  await updateProfile(legacyDb, "student-b", legacyRevision, {
    globalLearningContext: "{\"migrated\":\"string-timestamp\"}"
  });
  await assert.rejects(
    updateProfile(legacyDb, "student-b", legacyRevision, {
      globalLearningContext: "{\"stale\":\"string-timestamp\"}"
    }),
    (error) => error.code === "sync/conflict"
  );
});

test("transactions fail on an unreachable local endpoint and recover against the emulator", { timeout: 20000 }, async () => {
  await seedProfile("student-a");
  const db = accountDb("student-a");
  const baseline = await readRevision(db, "student-a");

  const portProbe = createServer();
  await new Promise((resolve, reject) => {
    portProbe.once("error", reject);
    portProbe.listen(0, HOST, resolve);
  });
  const unavailablePort = portProbe.address().port;
  await new Promise((resolve, reject) => {
    portProbe.close((error) => error ? reject(error) : resolve());
  });

  const app = initializeApp({
    apiKey: "demo-api-key",
    projectId: PROJECT_ID,
    appId: `demo-unreachable-${Date.now()}`
  }, `unreachable-${Date.now()}`);
  const disconnectedDb = getFirestore(app);
  connectFirestoreEmulator(disconnectedDb, HOST, unavailablePort);
  try {
    await assert.rejects(transactIfRevisionMatches({
      db: disconnectedDb,
      ref: doc(disconnectedDb, profilePath("student-a")),
      runTransaction,
      operation: "update",
      expectedRevision: baseline,
      payload: { globalLearningContext: "{\"offline\":\"not committed\"}", updatedAt: serverTimestamp() }
    }), (error) => error.code === "unavailable");
  } finally {
    await deleteApp(app);
  }

  const saved = await getDoc(doc(db, profilePath("student-a")));
  assert.equal(saved.data().globalLearningContext, "{}");
  const currentRevision = await createRevisionToken(saved.data());
  await updateProfile(db, "student-a", currentRevision, {
    globalLearningContext: "{\"reconnected\":true}"
  });
  assert.equal(
    (await getDoc(doc(db, profilePath("student-a")))).data().globalLearningContext,
    "{\"reconnected\":true}"
  );
});

test("Firestore rules isolate user documents on reads and writes", async () => {
  await seedProfile("student-a");
  const dbA = accountDb("student-a");
  const dbB = accountDb("student-b");
  const profileA = doc(dbA, profilePath("student-a"));

  await assertSucceeds(getDoc(profileA));
  await assertFails(getDoc(doc(dbB, profilePath("student-a"))));

  const revision = await readRevision(dbA, "student-a");
  await assertFails(updateProfile(dbB, "student-a", revision, {
    globalLearningContext: "{\"crossUser\":\"denied\"}"
  }));
  assert.equal(
    (await getDoc(profileA)).data().globalLearningContext,
    "{}"
  );
});
