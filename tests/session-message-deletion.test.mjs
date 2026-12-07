import assert from "node:assert/strict";
import { clearOwnedSessionMessages } from "../session-message-deletion.mjs";

function createStore(initialMessages = []) {
  const messages = [...initialMessages];
  const store = {
    messages,
    reset: false,
    getWorkspace: async (uid) => ({ ownerId: uid }),
    getSession: async (uid, workspaceId) => ({ ownerId: uid, workspaceId }),
    listMessages: async () => messages.map((message) => ({ ...message })),
    deleteMessage: async (uid, workspaceId, sessionId, messageId) => {
      const index = messages.findIndex((message) => message.id === messageId);
      if (index >= 0) messages.splice(index, 1);
    },
    resetSession: async () => {
      store.reset = true;
    }
  };
  return store;
}

function operations(store, overrides = {}) {
  return {
    uid: "student-a",
    workspaceId: "course-a",
    sessionId: "session-a",
    getWorkspace: store.getWorkspace,
    getSession: store.getSession,
    listMessages: store.listMessages,
    deleteMessage: store.deleteMessage,
    resetSession: store.resetSession,
    ...overrides
  };
}

const initialMessages = [
  { id: "m1", ownerId: "student-a", sessionId: "session-a" },
  { id: "m2", ownerId: "student-a", sessionId: "session-a" }
];

{
  const store = createStore(initialMessages);
  const result = await clearOwnedSessionMessages(operations(store));
  assert.deepEqual(result, { deletedCount: 2 });
  assert.equal(store.messages.length, 0);
  assert.equal(store.reset, true);
}

{
  const store = createStore(initialMessages);
  await assert.rejects(
    clearOwnedSessionMessages(operations(store, {
      getWorkspace: async () => ({ ownerId: "student-b" })
    })),
    /Workspace ownership check failed/
  );
  assert.equal(store.messages.length, 2);
  assert.equal(store.reset, false);
}

{
  const store = createStore(initialMessages);
  let failedOnce = false;
  const originalDelete = store.deleteMessage;
  store.deleteMessage = async (...args) => {
    if (args[3] === "m2" && !failedOnce) {
      failedOnce = true;
      throw new Error("temporary network failure");
    }
    return originalDelete(...args);
  };
  await assert.rejects(
    clearOwnedSessionMessages(operations(store)),
    /temporary network failure/
  );
  assert.equal(store.reset, false);
  const retryResult = await clearOwnedSessionMessages(operations(store));
  assert.deepEqual(retryResult, { deletedCount: 1 });
  assert.equal(store.messages.length, 0);
  assert.equal(store.reset, true);
}

{
  const store = createStore(initialMessages);
  await assert.rejects(
    clearOwnedSessionMessages(operations(store, {
      listMessages: async () => {
        throw new Error("offline");
      }
    })),
    /offline/
  );
  assert.equal(store.messages.length, 2);
  assert.equal(store.reset, false);
}

{
  const store = createStore([
    ...initialMessages,
    { id: "foreign", ownerId: "student-b", sessionId: "session-a" }
  ]);
  await assert.rejects(
    clearOwnedSessionMessages(operations(store)),
    /Message ownership check failed/
  );
  assert.equal(store.messages.length, 3);
  assert.equal(store.reset, false);
}

console.log("Session message deletion tests passed.");
