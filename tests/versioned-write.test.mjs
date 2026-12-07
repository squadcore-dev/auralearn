import assert from "node:assert/strict";
import {
  createRevisionToken,
  transactIfRevisionMatches
} from "../auth/versioned-write.mjs";

function createTransactionStore(initial = {}) {
  const documents = new Map(Object.entries(initial).map(([key, value]) => [
    key,
    structuredClone(value)
  ]));
  let queue = Promise.resolve();

  async function runTransaction(_db, callback) {
    const previous = queue;
    let release;
    queue = new Promise((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      const writes = [];
      const transaction = {
        get: async (ref) => {
          const value = documents.get(ref.key);
          return {
            exists: () => value !== undefined,
            data: () => value && structuredClone(value)
          };
        },
        set: (ref, value, options = {}) => writes.push({
          type: "set", ref, value: structuredClone(value), merge: options.merge === true
        }),
        update: (ref, value) => writes.push({
          type: "update", ref, value: structuredClone(value)
        }),
        delete: (ref) => writes.push({ type: "delete", ref })
      };
      const result = await callback(transaction);
      for (const write of writes) {
        if (write.type === "delete") {
          documents.delete(write.ref.key);
        } else if (write.type === "update" || write.merge) {
          documents.set(write.ref.key, {
            ...(documents.get(write.ref.key) || {}),
            ...write.value
          });
        } else {
          documents.set(write.ref.key, write.value);
        }
      }
      return result;
    } finally {
      release();
    }
  }

  return { documents, runTransaction };
}

const ref = { key: "users/uid-a/profile/main" };

{
  const store = createTransactionStore({
    [ref.key]: { updatedAt: "revision-1", xp: 10 }
  });
  const expectedRevision = await createRevisionToken(store.documents.get(ref.key));
  const result = await transactIfRevisionMatches({
    db: {},
    ref,
    runTransaction: store.runTransaction,
    operation: "set",
    expectedRevision,
    payload: { updatedAt: "revision-2", xp: 20 }
  });

  assert.equal(result, true);
  assert.deepEqual(store.documents.get(ref.key), {
    updatedAt: "revision-2",
    xp: 20
  });
}

{
  const store = createTransactionStore({
    [ref.key]: { updatedAt: "revision-1", xp: 10 }
  });
  const expectedRevision = await createRevisionToken(store.documents.get(ref.key));
  const write = (xp) => transactIfRevisionMatches({
    db: {},
    ref,
    runTransaction: store.runTransaction,
    operation: "set",
    expectedRevision,
    payload: { updatedAt: `revision-${xp}`, xp }
  });
  const results = await Promise.allSettled([write(20), write(30)]);

  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  const rejected = results.find((result) => result.status === "rejected");
  assert.equal(rejected.reason.code, "sync/conflict");
  assert.match(rejected.reason.message, /changed on another device/);
  assert.ok([20, 30].includes(store.documents.get(ref.key).xp));
}

{
  const store = createTransactionStore({
    [ref.key]: { updatedAt: "same-timestamp", globalLearningContext: "before" }
  });
  const expectedRevision = await createRevisionToken(store.documents.get(ref.key));
  store.documents.set(ref.key, {
    updatedAt: "same-timestamp",
    globalLearningContext: "newer"
  });

  await assert.rejects(transactIfRevisionMatches({
    db: {},
    ref,
    runTransaction: store.runTransaction,
    operation: "update",
    expectedRevision,
    payload: { updatedAt: "same-timestamp", globalLearningContext: "stale" }
  }), (error) => error.code === "sync/conflict");
  assert.equal(store.documents.get(ref.key).globalLearningContext, "newer");
}

{
  const secondRef = { key: "users/uid-a/workspaces/course-a" };
  const store = createTransactionStore({
    [ref.key]: { updatedAt: "profile-revision-1", xp: 10 },
    [secondRef.key]: { updatedAt: "workspace-revision-1", completedUnits: 1 }
  });
  const profileRevision = await createRevisionToken(store.documents.get(ref.key));
  const workspaceRevision = await createRevisionToken(store.documents.get(secondRef.key));
  await Promise.all([
    transactIfRevisionMatches({
      db: {},
      ref,
      runTransaction: store.runTransaction,
      operation: "update",
      expectedRevision: profileRevision,
      payload: { updatedAt: "profile-revision-2", xp: 20 }
    }),
    transactIfRevisionMatches({
      db: {},
      ref: secondRef,
      runTransaction: store.runTransaction,
      operation: "update",
      expectedRevision: workspaceRevision,
      payload: { updatedAt: "workspace-revision-2", completedUnits: 2 }
    })
  ]);
  assert.equal(store.documents.get(ref.key).xp, 20);
  assert.equal(store.documents.get(secondRef.key).completedUnits, 2);
}

{
  const store = createTransactionStore();
  await transactIfRevisionMatches({
    db: {},
    ref,
    runTransaction: store.runTransaction,
    operation: "set",
    expectMissing: true,
    payload: { updatedAt: "revision-1", xp: 0 }
  });
  await assert.rejects(transactIfRevisionMatches({
    db: {},
    ref,
    runTransaction: store.runTransaction,
    operation: "set",
    expectMissing: true,
    payload: { updatedAt: "stale-create", xp: 99 }
  }), (error) => error.code === "sync/conflict");
  assert.equal(store.documents.get(ref.key).xp, 0);
}

{
  const store = createTransactionStore({
    [ref.key]: { updatedAt: "revision-2", xp: 30 }
  });
  const staleRevision = await createRevisionToken({
    updatedAt: "revision-1",
    xp: 10
  });
  await assert.rejects(transactIfRevisionMatches({
    db: {},
    ref,
    runTransaction: store.runTransaction,
    operation: "delete",
    expectedRevision: staleRevision
  }), (error) => error.code === "sync/conflict");
  assert.equal(store.documents.get(ref.key).xp, 30);
}

console.log("Versioned Firestore write tests passed.");
