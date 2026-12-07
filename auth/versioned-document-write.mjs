function comparablePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return payload;
  return Object.fromEntries(
    Object.entries(payload).filter(([key]) => key !== "createdAt" && key !== "updatedAt")
  );
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function projectToExpectedShape(actual, expected) {
  if (!isPlainObject(expected) || !isPlainObject(actual)) return actual;
  return Object.fromEntries(
    Object.entries(expected).map(([key, value]) => [
      key,
      projectToExpectedShape(actual[key], value)
    ])
  );
}

function createWriteConfirmationError(ref, reason, cause) {
  const error = new Error(
    `Cloud write may have committed, but server confirmation failed for ${ref.path}. ` +
    "Keep this page open and retry safely; the write will be reconciled before another transaction."
  );
  error.code = "sync/write-committed-unconfirmed";
  error.cause = cause || new Error(reason);
  return error;
}

function createVersionedDocumentWriter({
  db,
  runTransaction,
  getDocFromServer,
  transactIfRevisionMatches,
  createRevisionToken,
  signature,
  logger = console
}) {
  const pendingConfirmations = new Map();

  function cacheWrite(cache, cacheKey, snapshot, revision, payloadSignature) {
    cache.documentRevisions.set(cacheKey, revision);
    cache.knownDocuments.add(cacheKey);
    if (payloadSignature !== null) cache.writeSignatures.set(cacheKey, payloadSignature);
    else cache.writeSignatures.delete(cacheKey);
  }

  function report(details, level = "info") {
    const log = logger?.[level];
    if (typeof log !== "function") return;
    log.call(logger, "AuraLearn versioned write:", details);
  }

  async function resolvePending({
    uid,
    ref,
    cacheKey,
    cache,
    operationSignature
  }) {
    const pendingKey = `${uid}:${cacheKey}`;
    const pending = pendingConfirmations.get(pendingKey);
    if (!pending) return false;

    let snapshot;
    try {
      snapshot = await getDocFromServer(ref);
    } catch (error) {
      report({
        path: ref.path,
        transactionOutcome: "previously-committed",
        snapshotExists: null,
        fromCache: null,
        errorCode: error?.code || "unknown"
      }, "warn");
      throw createWriteConfirmationError(ref, "server read unavailable", error);
    }

    report({
      path: ref.path,
      transactionOutcome: "reconciled",
      snapshotExists: snapshot.exists(),
      fromCache: snapshot.metadata?.fromCache ?? null,
      errorCode: null
    });

    const previousPayload = comparablePayload(pending.payload);
    const storedData = snapshot.exists() ? snapshot.data() : null;
    const storedPayload = storedData
      ? projectToExpectedShape(storedData, previousPayload)
      : null;
    if (!storedData || signature(storedPayload) !== signature(previousPayload)) {
      throw createWriteConfirmationError(
        ref,
        "the server document does not match the transaction payload",
        new Error("Cloud state differs from the write awaiting confirmation.")
      );
    }

    const revision = await createRevisionToken(storedData);
    cacheWrite(cache, cacheKey, snapshot, revision, pending.cacheSignature);
    pendingConfirmations.delete(pendingKey);
    return pending.operationSignature === operationSignature;
  }

  async function commit({
    uid,
    ref,
    cacheKey,
    operation = "set",
    expectedRevision,
    expectMissing = false,
    payload,
    confirmationPayload = payload,
    merge = true,
    cache,
    signatureAfterWrite = null
  }) {
    if (!uid || !ref?.path || !cache) {
      throw new Error("A UID, Firestore document reference, and revision cache are required.");
    }

    const operationSignature = signature(comparablePayload(confirmationPayload));
    const hadPendingConfirmation = pendingConfirmations.has(`${uid}:${cacheKey}`);
    const alreadySaved = await resolvePending({
      uid,
      ref,
      cacheKey,
      cache,
      operationSignature
    });
    if (alreadySaved) return { recovered: true };
    const expectedRevisionForWrite = hadPendingConfirmation &&
      !pendingConfirmations.has(`${uid}:${cacheKey}`)
      ? cache.documentRevisions.get(cacheKey)
      : expectedRevision;

    try {
      await transactIfRevisionMatches({
        db,
        ref,
        runTransaction,
        operation,
        expectedRevision: expectedRevisionForWrite,
        expectMissing,
        merge,
        payload
      });
    } catch (error) {
      report({
        path: ref.path,
        transactionOutcome: "failed",
        snapshotExists: null,
        fromCache: null,
        errorCode: error?.code || "unknown"
      }, "warn");
      throw error;
    }

    report({
      path: ref.path,
      transactionOutcome: "committed",
      snapshotExists: null,
      fromCache: null,
      errorCode: null
    });

    let snapshot;
    try {
      snapshot = await getDocFromServer(ref);
    } catch (error) {
      pendingConfirmations.set(`${uid}:${cacheKey}`, {
        payload: confirmationPayload,
        operationSignature,
        cacheSignature: signatureAfterWrite
      });
      report({
        path: ref.path,
        transactionOutcome: "committed",
        snapshotExists: null,
        fromCache: null,
        errorCode: error?.code || "unknown"
      }, "warn");
      throw createWriteConfirmationError(ref, "server read unavailable", error);
    }

    report({
      path: ref.path,
      transactionOutcome: "committed",
      snapshotExists: snapshot.exists(),
      fromCache: snapshot.metadata?.fromCache ?? null,
      errorCode: null
    });

    const comparable = comparablePayload(confirmationPayload);
    const storedData = snapshot.exists() ? snapshot.data() : null;
    const storedPayload = storedData
      ? projectToExpectedShape(storedData, comparable)
      : null;
    if (!storedData || signature(storedPayload) !== signature(comparable)) {
      pendingConfirmations.set(`${uid}:${cacheKey}`, {
        payload: confirmationPayload,
        operationSignature,
        cacheSignature: signatureAfterWrite
      });
      throw createWriteConfirmationError(
        ref,
        "the server document does not match the transaction payload",
        new Error("Cloud state could not be matched to the transaction payload.")
      );
    }

    const revision = await createRevisionToken(storedData);
    cacheWrite(cache, cacheKey, snapshot, revision, signatureAfterWrite);
    return { recovered: false };
  }

  return { commit };
}

export { createVersionedDocumentWriter };
