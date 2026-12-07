function sameTimestamp(current, expected) {
  if (current === expected) return true;
  if (current == null || expected == null) return current == null && expected == null;
  if (current && expected && typeof current.seconds === "number" &&
      typeof current.nanoseconds === "number" &&
      typeof expected.seconds === "number" &&
      typeof expected.nanoseconds === "number") {
    return current.seconds === expected.seconds &&
      current.nanoseconds === expected.nanoseconds;
  }
  return false;
}

async function createRevisionToken(data) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle || typeof TextEncoder !== "function") {
    throw new Error("Secure document revision hashing is unavailable in this browser.");
  }
  const encoded = JSON.stringify(data, (key, value) => {
    if (key === "createdAt" || key === "updatedAt") return undefined;
    if (value && typeof value.toDate === "function" &&
        typeof value.seconds === "number" && typeof value.nanoseconds === "number") {
      return { firestoreTimestamp: [value.seconds, value.nanoseconds] };
    }
    return value;
  });
  if (typeof encoded !== "string") {
    throw new Error("Cloud data could not be serialized for revision checking.");
  }
  const digest = await cryptoApi.subtle.digest("SHA-256", new TextEncoder().encode(encoded));
  const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return {
    updatedAt: data.updatedAt ?? null,
    fingerprint
  };
}

async function sameRevision(data, expected) {
  if (!expected || typeof expected !== "object" || typeof expected.fingerprint !== "string") {
    return false;
  }
  if (!sameTimestamp(data.updatedAt ?? null, expected.updatedAt ?? null)) return false;
  const current = await createRevisionToken(data);
  return current.fingerprint === expected.fingerprint;
}

function createSyncConflictError() {
  const error = new Error(
    "Cloud learning data changed since this page was loaded. Reload the latest data before saving again."
  );
  error.code = "sync/conflict";
  return error;
}

async function transactIfRevisionMatches({
  db,
  ref,
  runTransaction,
  operation,
  expectedRevision,
  expectMissing = false,
  payload,
  merge = true
}) {
  if (typeof runTransaction !== "function") {
    throw new Error("Firestore transaction support is unavailable.");
  }
  if (!["set", "update", "delete"].includes(operation)) {
    throw new Error("Unsupported synchronized document operation.");
  }

  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    const exists = snapshot.exists();
    if (expectMissing ? exists : (
      !exists || !await sameRevision(snapshot.data(), expectedRevision)
    )) {
      throw createSyncConflictError();
    }

    if (operation === "set") {
      const nextPayload = typeof payload === "function" ? payload(snapshot) : payload;
      transaction.set(ref, nextPayload, { merge: exists ? merge : false });
    } else if (operation === "update") {
      const nextPayload = typeof payload === "function" ? payload(snapshot) : payload;
      transaction.update(ref, nextPayload);
    } else {
      transaction.delete(ref);
    }
    return true;
  });
}

export { createRevisionToken, transactIfRevisionMatches };
