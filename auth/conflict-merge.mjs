import { stableStringify } from "./stable-json.mjs";

const DELETED = Symbol("deleted");

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function equal(left, right) {
  return stableStringify(left) === stableStringify(right);
}

function recordId(value) {
  if (!isObject(value)) return null;
  for (const key of ["id", "rewardId", "turnId"]) {
    if (typeof value[key] === "string" && value[key]) return `${key}:${value[key]}`;
  }
  return null;
}

function indexRecords(value, allowUnidentifiedMessages = false) {
  if (!Array.isArray(value)) return null;
  const records = new Map();
  const anonymousMessageCounts = new Map();
  for (const item of value) {
    let key = recordId(item);
    if (!key && allowUnidentifiedMessages && isObject(item)) {
      const signature = stableStringify(item);
      const occurrence = anonymousMessageCounts.get(signature) || 0;
      anonymousMessageCounts.set(signature, occurrence + 1);
      key = `message:${signature}:${occurrence}`;
    }
    if (!key || records.has(key)) return null;
    records.set(key, item);
  }
  return records;
}

function mergeArray(base, local, remote, conflicts, path) {
  const allowUnidentifiedMessages = path.endsWith(".messages");
  const baseRecords = indexRecords(base, allowUnidentifiedMessages);
  const localRecords = indexRecords(local, allowUnidentifiedMessages);
  const remoteRecords = indexRecords(remote, allowUnidentifiedMessages);
  if (!baseRecords || !localRecords || !remoteRecords) {
    conflicts.push({ path, local, remote });
    return local;
  }

  const ids = [...new Set([...remoteRecords.keys(), ...localRecords.keys()])];
  const merged = [];
  for (const id of ids) {
    const result = mergeValue(
      baseRecords.has(id) ? baseRecords.get(id) : DELETED,
      localRecords.has(id) ? localRecords.get(id) : DELETED,
      remoteRecords.has(id) ? remoteRecords.get(id) : DELETED,
      conflicts,
      `${path}[${id}]`
    );
    if (result !== DELETED) merged.push(result);
  }
  return merged;
}

function findById(list, id) {
  return (Array.isArray(list) ? list : []).find((item) => item?.id === id);
}

function messageKeys(messages) {
  const occurrences = new Map();
  return (Array.isArray(messages) ? messages : []).map((message) => {
    const identity = recordId(message) || `message:${stableStringify(message)}`;
    const occurrence = occurrences.get(identity) || 0;
    occurrences.set(identity, occurrence + 1);
    return `${identity}:${occurrence}`;
  });
}

function reconcileSessionMessageCounts(baseState, localState, remoteState, mergedState) {
  for (const student of mergedState.students || []) {
    const baseStudent = findById(baseState.students, student.id);
    const localStudent = findById(localState.students, student.id);
    const remoteStudent = findById(remoteState.students, student.id);
    for (const subject of student.subjects || []) {
      const baseSubject = findById(baseStudent?.subjects, subject.id);
      const localSubject = findById(localStudent?.subjects, subject.id);
      const remoteSubject = findById(remoteStudent?.subjects, subject.id);
      for (const session of subject.sessions || []) {
        const baseSession = findById(baseSubject?.sessions, session.id);
        const localSession = findById(localSubject?.sessions, session.id);
        const remoteSession = findById(remoteSubject?.sessions, session.id);
        const baseKeys = new Set(messageKeys(baseSession?.messages));
        const additions = new Set([
          ...messageKeys(localSession?.messages).filter((key) => !baseKeys.has(key)),
          ...messageKeys(remoteSession?.messages).filter((key) => !baseKeys.has(key))
        ]);
        const baseCount = Number(baseSession?.messageCount) || 0;
        const messages = Array.isArray(session.messages) ? session.messages : [];
        session.messageCount = Math.max(
          Number(session.messageCount) || 0,
          Number(localSession?.messageCount) || 0,
          Number(remoteSession?.messageCount) || 0,
          baseCount + additions.size,
          messages.length
        );
        session.loadedMessagesLength = messages.length;
        session.persistedMessagesLength = messages.length;
      }
      const activeSession = (subject.sessions || []).find(
        (session) => session.id === subject.activeSessionId
      );
      if (activeSession) subject.messages = activeSession.messages;
    }
  }
  return mergedState;
}

function mergeValue(base, local, remote, conflicts, path) {
  if (local === DELETED && remote === DELETED) return DELETED;
  const field = path.slice(path.lastIndexOf(".") + 1);
  if (["messageCount", "loadedMessagesLength", "persistedMessagesLength"].includes(field)) {
    return local === DELETED ? remote : local;
  }
  if (equal(local, base)) return remote;
  if (equal(remote, base)) return local;
  if (equal(local, remote)) return local;

  if (local === DELETED) {
    conflicts.push({ path, local: null, remote });
    return remote;
  }
  if (remote === DELETED) {
    conflicts.push({ path, local, remote: null });
    return local;
  }

  if (Array.isArray(local) && Array.isArray(remote)) {
    return mergeArray(Array.isArray(base) ? base : [], local, remote, conflicts, path);
  }

  if (isObject(local) && isObject(remote)) {
    const baseObject = isObject(base) ? base : {};
    const merged = {};
    const keys = new Set([
      ...Object.keys(baseObject),
      ...Object.keys(local),
      ...Object.keys(remote)
    ]);
    for (const key of keys) {
      const value = mergeValue(
        Object.hasOwn(baseObject, key) ? baseObject[key] : DELETED,
        Object.hasOwn(local, key) ? local[key] : DELETED,
        Object.hasOwn(remote, key) ? remote[key] : DELETED,
        conflicts,
        path ? `${path}.${key}` : key
      );
      if (value !== DELETED) merged[key] = value;
    }
    return merged;
  }

  conflicts.push({ path, local, remote });
  return local;
}

function mergeConflictState(base, local, remote) {
  if (!isObject(base) || !isObject(local) || !isObject(remote)) {
    throw new Error("Conflict recovery requires three valid account-state objects.");
  }
  const conflicts = [];
  const mergedState = mergeValue(base, local, remote, conflicts, "");
  const state = reconcileSessionMessageCounts(base, local, remote, mergedState);
  if (!isObject(state)) throw new Error("Conflict recovery produced an invalid account state.");
  return { state, conflicts };
}

export { mergeConflictState };
