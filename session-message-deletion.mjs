async function clearOwnedSessionMessages({
  uid,
  workspaceId,
  sessionId,
  getWorkspace,
  getSession,
  listMessages,
  deleteMessage,
  resetSession
}) {
  if (!uid || !workspaceId || !sessionId) {
    throw new Error("A signed-in owner, workspace, and session are required.");
  }

  const workspace = await getWorkspace(uid, workspaceId);
  if (!workspace || workspace.ownerId !== uid) {
    throw new Error("Workspace ownership check failed.");
  }
  const session = await getSession(uid, workspaceId, sessionId);
  if (
    !session ||
    session.ownerId !== uid ||
    session.workspaceId !== workspaceId
  ) {
    throw new Error("Session ownership check failed.");
  }

  let deletedCount = 0;
  let previousBatch = "";
  while (true) {
    const messages = await listMessages(uid, workspaceId, sessionId);
    if (!Array.isArray(messages)) {
      throw new Error("Could not verify the session messages before deletion.");
    }
    if (!messages.length) break;

    const batch = messages.map((message) => {
      if (
        !message ||
        typeof message.id !== "string" ||
        !message.id ||
        message.ownerId !== uid ||
        message.sessionId !== sessionId
      ) {
        throw new Error("Message ownership check failed; no messages in this batch were deleted.");
      }
      return message.id;
    });
    const batchSignature = JSON.stringify(batch);
    if (batchSignature === previousBatch) {
      throw new Error("Message deletion made no progress. Retry when the connection is stable.");
    }
    previousBatch = batchSignature;

    for (const messageId of batch) {
      await deleteMessage(uid, workspaceId, sessionId, messageId);
      deletedCount += 1;
    }
  }

  await resetSession(uid, workspaceId, sessionId);
  return { deletedCount };
}

export { clearOwnedSessionMessages };
