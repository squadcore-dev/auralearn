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
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) return actual;
    return expected.map((value, index) => projectToExpectedShape(actual[index], value));
  }
  if (!isPlainObject(expected) || !isPlainObject(actual)) return actual;
  return Object.fromEntries(
    Object.entries(expected).map(([key, value]) => [
      key,
      projectToExpectedShape(actual[key], value)
    ])
  );
}

function valueType(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function findMismatchDetails(actual, expected, signature, prefix = "") {
  if (Array.isArray(actual) && Array.isArray(expected)) {
    if (actual.length !== expected.length) {
      return [{ path: prefix || "$", expectedType: "array", storedType: "array" }];
    }
    return expected.flatMap((value, index) =>
      findMismatchDetails(actual[index], value, signature, `${prefix}[${index}]`)
    );
  }
  if (isPlainObject(actual) && isPlainObject(expected)) {
    return Object.entries(expected).flatMap(([key, value]) =>
      findMismatchDetails(actual[key], value, signature, prefix ? `${prefix}.${key}` : key)
    );
  }
  return signature(actual) === signature(expected)
    ? []
    : [{
        path: prefix || "$",
        expectedType: valueType(expected),
        storedType: valueType(actual)
      }];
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

function createPostCommitConflictError(ref) {
  const error = new Error(
    `Cloud data changed immediately after the write to ${ref.path}. ` +
    "Reload the latest data before saving again."
  );
  error.code = "sync/conflict";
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

  async function cacheServerState(cache, cacheKey, snapshot, expectedPayload) {
    if (!snapshot.exists()) {
      cache.documentRevisions.delete(cacheKey);
      cache.knownDocuments.delete(cacheKey);
      cache.writeSignatures.delete(cacheKey);
      return;
    }
    const storedData = snapshot.data();
    const storedPayload = projectToExpectedShape(
      storedData,
      comparablePayload(expectedPayload)
    );
    const revision = await createRevisionToken(storedData);
    cacheWrite(cache, cacheKey, snapshot, revision, signature(storedPayload));
  }

  async function confirmAlreadyCurrent({
    ref,
    cacheKey,
    cache,
    confirmationPayload,
    signatureAfterWrite
  }) {
    let snapshot;
    try {
      snapshot = await getDocFromServer(ref);
    } catch (error) {
      report({
        path: ref.path,
        transactionOutcome: "conflict-unverified",
        snapshotExists: null,
        fromCache: null,
        errorCode: error?.code || "unknown"
      }, "warn");
      return false;
    }

    if (snapshot.metadata?.fromCache === true) {
      report({
        path: ref.path,
        transactionOutcome: "conflict-unverified",
        snapshotExists: snapshot.exists(),
        fromCache: true,
        errorCode: "sync/non-authoritative-confirmation"
      }, "warn");
      return false;
    }

    const comparable = comparablePayload(confirmationPayload);
    const storedData = snapshot.exists() ? snapshot.data() : null;
    const storedPayload = storedData
      ? projectToExpectedShape(storedData, comparable)
      : null;
    if (!storedData || signature(storedPayload) !== signature(comparable)) {
      const mismatchDetails = storedData
        ? findMismatchDetails(storedPayload, comparable, signature)
        : [];
      report({
        path: ref.path,
        transactionOutcome: "revision-conflict",
        snapshotExists: snapshot.exists(),
        fromCache: snapshot.metadata?.fromCache ?? null,
        errorCode: "sync/conflict",
        mismatchFields: storedData
          ? mismatchDetails.map(({ path }) => path)
          : Object.keys(comparable),
        mismatchDetails
      }, "warn");
      return false;
    }

    const revision = await createRevisionToken(storedData);
    cacheWrite(
      cache,
      cacheKey,
      snapshot,
      revision,
      signatureAfterWrite === null ? null : signature(storedPayload)
    );
    report({
      path: ref.path,
      transactionOutcome: "already-current-after-conflict",
      snapshotExists: true,
      fromCache: snapshot.metadata?.fromCache ?? null,
      errorCode: null
    });
    return true;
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

    if (snapshot.metadata?.fromCache === true) {
      report({
        path: ref.path,
        transactionOutcome: "previously-committed",
        snapshotExists: snapshot.exists(),
        fromCache: true,
        errorCode: "sync/non-authoritative-confirmation"
      }, "warn");
      throw createWriteConfirmationError(
        ref,
        "server confirmation returned a cached snapshot",
        new Error("A cached snapshot cannot confirm a committed cloud write.")
      );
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
      const mismatchDetails = storedData
        ? findMismatchDetails(storedPayload, previousPayload, signature)
        : [];
      report({
        path: ref.path,
        transactionOutcome: "reconciled-conflict",
        snapshotExists: snapshot.exists(),
        fromCache: snapshot.metadata?.fromCache ?? null,
        errorCode: "sync/conflict",
        mismatchFields: storedData
          ? mismatchDetails.map(({ path }) => path)
          : Object.keys(previousPayload),
        mismatchDetails
      }, "warn");
      try {
        await cacheServerState(cache, cacheKey, snapshot, previousPayload);
      } catch (error) {
        throw createWriteConfirmationError(ref, "the latest server revision could not be cached", error);
      }
      pendingConfirmations.delete(pendingKey);
      throw createPostCommitConflictError(ref);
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
      if (error?.code === "sync/conflict" && await confirmAlreadyCurrent({
        ref,
        cacheKey,
        cache,
        confirmationPayload,
        signatureAfterWrite
      })) {
        return { recovered: true };
      }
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

    if (snapshot.metadata?.fromCache === true) {
      pendingConfirmations.set(`${uid}:${cacheKey}`, {
        payload: confirmationPayload,
        operationSignature,
        cacheSignature: signatureAfterWrite
      });
      report({
        path: ref.path,
        transactionOutcome: "committed",
        snapshotExists: snapshot.exists(),
        fromCache: true,
        errorCode: "sync/non-authoritative-confirmation"
      }, "warn");
      throw createWriteConfirmationError(
        ref,
        "server confirmation returned a cached snapshot",
        new Error("A cached snapshot cannot confirm a committed cloud write.")
      );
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
      const mismatchDetails = storedData
        ? findMismatchDetails(storedPayload, comparable, signature)
        : [];
      report({
        path: ref.path,
        transactionOutcome: "committed-but-superseded",
        snapshotExists: snapshot.exists(),
        fromCache: snapshot.metadata?.fromCache ?? null,
        errorCode: "sync/conflict",
        mismatchFields: storedData
          ? mismatchDetails.map(({ path }) => path)
          : Object.keys(comparable),
        mismatchDetails
      }, "warn");
      try {
        await cacheServerState(cache, cacheKey, snapshot, confirmationPayload);
      } catch (error) {
        pendingConfirmations.set(`${uid}:${cacheKey}`, {
          payload: confirmationPayload,
          operationSignature,
          cacheSignature: signatureAfterWrite
        });
        throw createWriteConfirmationError(ref, "the latest server revision could not be cached", error);
      }
      throw createPostCommitConflictError(ref);
    }

    const revision = await createRevisionToken(storedData);
    cacheWrite(cache, cacheKey, snapshot, revision, signatureAfterWrite);
    return { recovered: false };
  }

  return { commit };
}

export { createVersionedDocumentWriter };
