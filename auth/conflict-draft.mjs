const DATABASE_NAME = "auralearn-conflict-recovery";
const STORE_NAME = "drafts";

function openDatabase(indexedDB = globalThis.indexedDB) {
  if (!indexedDB || typeof indexedDB.open !== "function") {
    return Promise.reject(new Error("Browser conflict recovery storage is unavailable."));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "uid" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open conflict recovery storage."));
    request.onblocked = () => reject(new Error("Conflict recovery storage is blocked by another tab."));
  });
}

async function updateRecord(uid, update) {
  if (typeof uid !== "string" || !uid) {
    throw new Error("Conflict recovery storage requires an authenticated account UID.");
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    let result;
    const request = store.get(uid);
    request.onsuccess = () => {
      try {
        const current = request.result || { uid, pending: null, archive: null };
        result = update(current);
        store.put({ ...current, ...result, uid });
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    request.onerror = () => reject(request.error || new Error("Could not read conflict recovery data."));
    transaction.oncomplete = () => {
      database.close();
      resolve(result);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not save conflict recovery data."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Conflict recovery storage transaction was aborted."));
    };
  });
}

async function getConflictRecovery(uid) {
  if (typeof uid !== "string" || !uid) {
    throw new Error("Conflict recovery storage requires an authenticated account UID.");
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(uid);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("Could not read conflict recovery data."));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not read conflict recovery data."));
    };
  });
}

function savePendingConflictDraft(uid, pending) {
  return updateRecord(uid, () => ({ pending }));
}

function saveConflictArchive(uid, archive) {
  return updateRecord(uid, () => ({ archive }));
}

function clearPendingConflictDraft(uid) {
  return updateRecord(uid, () => ({ pending: null }));
}

export {
  clearPendingConflictDraft,
  getConflictRecovery,
  saveConflictArchive,
  savePendingConflictDraft
};
