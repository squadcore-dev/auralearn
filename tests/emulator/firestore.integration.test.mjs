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
  collection,
  connectFirestoreEmulator,
  disableNetwork,
  doc,
  enableNetwork,
  getDoc,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  terminate,
  updateDoc,
  where
} from "firebase/firestore";
import {
  createRevisionToken,
  transactIfRevisionMatches
} from "../../auth/versioned-write.mjs";
import { createRealtimeListenerManager } from "../../auth/realtime-listeners.mjs";

const PROJECT_ID = "demo-auralearn-stage1";
const HOST = "127.0.0.1";
const PORT = 8080;
const RULES = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
let environment;
const clientDatabases = new Set();

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { host: HOST, port: PORT, rules: RULES }
  });
});

after(async () => {
  try {
    await Promise.all([...clientDatabases].map((database) => terminate(database._delegate)));
  } finally {
    await environment?.cleanup();
  }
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
  const database = environment.authenticatedContext(uid, { device }).firestore();
  clientDatabases.add(database);
  return database;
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

function createListenerManager(db, getCurrentUid) {
  return createRealtimeListenerManager({
    getCurrentUid,
    db,
    doc,
    collection,
    query,
    where,
    orderBy,
    limit,
    onSnapshot,
    pageSize: 20,
    messageLimit: 20
  });
}

function waitFor(predicate, message, timeout = 7000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (predicate()) {
        resolve();
      } else if (Date.now() - started >= timeout) {
        reject(new Error(`Timed out waiting for ${message}.`));
      } else {
        setTimeout(check, 25);
      }
    };
    check();
  });
}

async function seedRealtimeWorkspace(uid, workspaceId = "workspace-a") {
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    const workspaceRef = doc(firestore, "users", uid, "workspaces", workspaceId);
    await setDoc(workspaceRef, {
      ownerId: uid,
      studentId: `student-${uid}`,
      title: "Algebra",
      updatedAt: Timestamp.fromMillis(1700000000000)
    });
    await setDoc(doc(workspaceRef, "sessions", "session-a"), {
      ownerId: uid,
      workspaceId,
      updatedAt: Timestamp.fromMillis(1700000000000),
      messageCount: 0
    });
    await setDoc(doc(workspaceRef, "concepts", "concept-a"), {
      ownerId: uid,
      workspaceId,
      position: 0,
      updatedAt: Timestamp.fromMillis(1700000000000)
    });
    await setDoc(doc(workspaceRef, "notes", "note-a"), {
      ownerId: uid,
      workspaceId,
      position: 0,
      updatedAt: Timestamp.fromMillis(1700000000000)
    });
    await setDoc(doc(workspaceRef, "sessions", "session-a", "messages", "message-a"), {
      ownerId: uid,
      sessionId: "session-a",
      position: 0,
      text: "hello",
      updatedAt: Timestamp.fromMillis(1700000000000)
    });
  });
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

test("realtime snapshots carry cloud updates and duplicate starts do not duplicate listeners", async () => {
  await seedProfile("student-a");
  await seedRealtimeWorkspace("student-a");
  const listenerDb = accountDb("student-a", "listener");
  const writerDb = accountDb("student-a", "writer");
  const uid = "student-a";
  const events = [];
  const errors = [];
  const deliveries = [];
  const manager = createListenerManager(listenerDb, () => uid);
  const stop = manager.start(uid, async (event) => {
    events.push(event);
    if (event.type === "profile" && event.data?.globalLearningContext === "{\"order\":1}") {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (event.type === "profile") deliveries.push(event.data?.globalLearningContext);
    return true;
  }, (error, details) => errors.push({ error, details }));

  await waitFor(
    () => events.some((event) => event.type === "message" && event.id === "message-a"),
    "initial message snapshot"
  );
  const listenerCount = manager.listenerCount(uid);
  assert.ok(listenerCount >= 7);
  assert.equal(manager.start(uid, () => assert.fail("duplicate listener callback ran")), stop);
  assert.equal(manager.listenerCount(uid), listenerCount);

  await updateDoc(doc(writerDb, profilePath(uid)), {
    globalLearningContext: "{\"from\":\"second-client\"}",
    updatedAt: serverTimestamp()
  });
  await waitFor(
    () => events.some((event) =>
      event.type === "profile" &&
      event.changeType === "upsert" &&
      event.data.globalLearningContext === "{\"from\":\"second-client\"}"
    ),
    "profile update from a second client"
  );
  await updateDoc(doc(writerDb, profilePath(uid)), {
    globalLearningContext: "{\"order\":1}",
    updatedAt: serverTimestamp()
  });
  await updateDoc(doc(writerDb, profilePath(uid)), {
    globalLearningContext: "{\"order\":2}",
    updatedAt: serverTimestamp()
  });
  await waitFor(
    () => deliveries.includes("{\"order\":2}"),
    "ordered delivery of consecutive profile revisions"
  );
  assert.deepEqual(
    deliveries.filter((value) => value === "{\"order\":1}" || value === "{\"order\":2}"),
    ["{\"order\":1}", "{\"order\":2}"]
  );
  assert.equal(errors.length, 0);

  stop();
  assert.equal(manager.listenerCount(uid), 0);
  const eventCountAfterStop = events.length;
  await updateDoc(doc(writerDb, profilePath(uid)), {
    globalLearningContext: "{\"after\":\"sign-out\"}",
    updatedAt: serverTimestamp()
  });
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(events.length, eventCountAfterStop);
});

test("account switching stops old UID listeners and reports permission denial without data leakage", async () => {
  await seedProfile("student-a");
  await seedProfile("student-b");
  const signedInAsA = accountDb("student-a");
  let currentUid = "student-a";
  const events = [];
  const errors = [];
  const manager = createListenerManager(signedInAsA, () => currentUid);

  manager.start("student-a", (event) => {
    events.push(event);
    return true;
  }, (error, details) => errors.push({ error, details }));
  await waitFor(
    () => events.some((event) => event.uid === "student-a" && event.type === "profile"),
    "UID A profile snapshot"
  );

  currentUid = "student-b";
  manager.start("student-b", (event) => {
    events.push(event);
    return true;
  }, (error, details) => errors.push({ error, details }));
  await waitFor(
    () => errors.some((entry) =>
      entry.details.uid === "student-b" && entry.error.code === "permission-denied"
    ),
    "permission-denied listener error for the switched UID"
  );

  assert.equal(manager.listenerCount("student-a"), 0);
  assert.equal(events.some((event) => event.uid === "student-b"), false);
  assert.equal(events.some((event) => event.data?.ownerId === "student-a" && event.uid === "student-b"), false);
  manager.stop("student-b");
});

test("realtime listeners recover after Firestore network interruption", { timeout: 20000 }, async () => {
  await seedProfile("student-a");
  const listenerDb = accountDb("student-a", "listener");
  const writerDb = accountDb("student-a", "writer");
  const events = [];
  const manager = createListenerManager(listenerDb, () => "student-a");
  const stop = manager.start("student-a", (event) => {
    events.push(event);
    return true;
  });

  try {
    await waitFor(() => events.some((event) => event.type === "profile"), "initial profile snapshot");
    await disableNetwork(listenerDb);
    await updateDoc(doc(writerDb, profilePath("student-a")), {
      globalLearningContext: "{\"after\":\"reconnect\"}",
      updatedAt: serverTimestamp()
    });
    await enableNetwork(listenerDb);
    await waitFor(
      () => events.some((event) =>
        event.type === "profile" &&
        event.data?.globalLearningContext === "{\"after\":\"reconnect\"}"
      ),
      "profile snapshot after reconnect"
    );
  } finally {
    await enableNetwork(listenerDb);
    stop();
  }
});
