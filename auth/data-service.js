import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { auth, db } from "../firebase.js";
import { clearOwnedSessionMessages } from "../session-message-deletion.mjs";
import {
  normalizeRealtimeChange,
  realtimeCacheKey,
  realtimeWriteSignature
} from "./realtime-events.mjs";
import { createRealtimeListenerManager } from "./realtime-listeners.mjs";
import { createVersionedDocumentWriter } from "./versioned-document-write.mjs";
import { createRevisionToken, transactIfRevisionMatches } from "./versioned-write.mjs";
import { stableStringify } from "./stable-json.mjs";

const PAGE_SIZE = 20;
const MAX_MESSAGES_PER_SESSION = 20;
const writeSignatures = new Map();
const knownDocuments = new Set();
const documentRevisions = new Map();
const documentWriteQueues = new Map();
const queuedWriteRevisions = new Map();
const knownSessions = new Set();
const knownMessages = new Set();
const knownConcepts = new Map();
const knownNotes = new Map();
const realtimeListeners = createRealtimeListenerManager({
  getCurrentUid: () => auth.currentUser?.uid || "",
  db,
  doc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  pageSize: PAGE_SIZE,
  messageLimit: MAX_MESSAGES_PER_SESSION
});

function requireUid(uid) {
  const actualUid = auth.currentUser?.uid;
  if (!actualUid || actualUid !== uid) {
    throw new Error("Authentication required: data access is restricted to the signed-in account.");
  }
  return actualUid;
}

function serializeDocumentWrite(cacheKey, write) {
  const previous = documentWriteQueues.get(cacheKey) || Promise.resolve();
  const queued = previous.catch(() => {}).then(write);
  documentWriteQueues.set(cacheKey, queued);
  return queued.finally(() => {
    if (documentWriteQueues.get(cacheKey) === queued) {
      documentWriteQueues.delete(cacheKey);
    }
  });
}

function sameRevision(left, right) {
  if (left === right) return true;
  if (!left || !right || left.fingerprint !== right.fingerprint) return false;
  const leftTime = left.updatedAt ?? null;
  const rightTime = right.updatedAt ?? null;
  if (leftTime === rightTime) return true;
  if (leftTime == null || rightTime == null) return false;
  if (
    typeof leftTime.seconds === "number" &&
    typeof leftTime.nanoseconds === "number" &&
    typeof rightTime.seconds === "number" &&
    typeof rightTime.nanoseconds === "number"
  ) {
    return leftTime.seconds === rightTime.seconds &&
      leftTime.nanoseconds === rightTime.nanoseconds;
  }
  return false;
}

function getQueuedWriteBaseline(cacheKey, revisionAtCall, isNewAtCall) {
  const currentRevision = documentRevisions.get(cacheKey) ?? null;
  const unchangedSinceCall = sameRevision(currentRevision, revisionAtCall);
  const followsQueuedWrite = queuedWriteRevisions.has(cacheKey) &&
    sameRevision(currentRevision, queuedWriteRevisions.get(cacheKey));
  // Only rebase across this queue's writes; keep external changes on the caller's stale baseline.
  const cacheIsSafeToUse = unchangedSinceCall || followsQueuedWrite;
  return {
    expectedRevision: cacheIsSafeToUse ? currentRevision : revisionAtCall,
    expectMissing: cacheIsSafeToUse ? !knownDocuments.has(cacheKey) : isNewAtCall
  };
}

function userDoc(uid, ...parts) {
  return doc(db, "users", requireUid(uid), ...parts);
}

function userCollection(uid, ...parts) {
  return collection(db, "users", requireUid(uid), ...parts);
}

function boundedString(value, maximum, fallback = "") {
  return typeof value === "string" ? value.slice(0, maximum) : fallback;
}

function safeList(value, maximum) {
  return Array.isArray(value) ? value.slice(-maximum) : [];
}

function boundedJson(value, maximum, fieldName) {
  let encoded;
  try {
    encoded = JSON.stringify(value);
  } catch (error) {
    throw new Error(`Could not serialize ${fieldName}: ${error.message}`);
  }
  if (typeof encoded !== "string" || encoded.length > maximum) {
    throw new Error(`${fieldName} exceeds the ${maximum}-character storage limit.`);
  }
  return encoded;
}

function parseStoredJson(value, fieldName, fallback) {
  if (typeof value !== "string") return value ?? fallback;
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error(`Stored ${fieldName} data is invalid: ${error.message}`);
  }
}

function getStableRecordId(prefix, value) {
  const source = String(value || "");
  if (new RegExp(`^${prefix}-[0-9a-f]{8}$`).test(source)) return source;
  let hash = 2166136261;
  for (const character of source) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}-${(hash >>> 0).toString(16)}`;
}

function cleanAssessment(value) {
  const assessment = value && typeof value === "object" ? value : {};
  return {
    status: boundedString(assessment.status, 20, "idle"),
    type: boundedString(assessment.type, 20, "formative"),
    id: boundedString(assessment.id, 120),
    startedAt: boundedString(assessment.startedAt, 40),
    endedAt: boundedString(assessment.endedAt, 40),
    currentQuestion: boundedString(assessment.currentQuestion, 200),
    currentItem: boundedJson(
      assessment.currentItem && typeof assessment.currentItem === "object" ? assessment.currentItem : null,
      6000,
      "active assessment item"
    ),
    selectedOptionId: boundedString(assessment.selectedOptionId, 8),
    interruptedReason: boundedString(assessment.interruptedReason, 120),
    lastResult: boundedString(assessment.lastResult, 40),
    history: boundedJson(safeList(assessment.history, 100).map((item) => ({
      id: boundedString(item?.id, 120),
      type: boundedString(item?.type, 20),
      status: boundedString(item?.status, 20),
      reason: boundedString(item?.reason, 120),
      answer: boundedString(item?.answer, 1000),
      question: boundedString(item?.question, 500),
      topic: boundedString(item?.topic, 120),
      sourceQuote: boundedString(item?.sourceQuote, 400),
      correct: typeof item?.correct === "boolean" ? item.correct : null,
      assisted: typeof item?.assisted === "boolean" ? item.assisted : null,
      completedAt: boundedString(item?.completedAt, 40),
      endedAt: boundedString(item?.endedAt, 40)
    })), 160000, "assessment history")
  };
}

function cleanLearningProfile(value) {
  const profile = value && typeof value === "object" ? value : {};
  return {
    academic_background: boundedString(profile.academic_background, 800),
    cognitive_style: boundedString(profile.cognitive_style, 800),
    explanation_preferences: boundedString(profile.explanation_preferences, 800),
    learning_history: boundedJson(
      safeList(profile.learning_history, 5).map((entry) => boundedString(entry, 280)),
      1500,
      "student learning history"
    )
  };
}

function cleanStudent(student) {
  return {
    id: boundedString(student.id, 120),
    name: boundedString(student.name, 120, "Learner"),
    grade: boundedString(student.grade, 120),
    adaptiveLevel: ["beginner", "developing", "proficient", "advanced"].includes(student.adaptiveLevel)
      ? student.adaptiveLevel : "beginner",
    learningProfile: cleanLearningProfile(student.learningProfile),
    onboarding: boundedJson(student.onboarding && typeof student.onboarding === "object" ? student.onboarding : {}, 12000, "student onboarding"),
    weeklyPlan: boundedJson(student.weeklyPlan && typeof student.weeklyPlan === "object" ? student.weeklyPlan : null, 20000, "student weekly plan"),
    activeSubjectId: boundedString(student.activeSubjectId, 120),
    xp: Math.max(0, Math.min(1000000, Math.floor(Number(student.xp) || 0))),
    xpLog: boundedJson(safeList(student.xpLog, 100), 20000, "student XP history"),
    evidenceLog: boundedJson(safeList(student.evidenceLog, 200), 40000, "student evidence history")
  };
}

function signature(value) {
  return stableStringify(value, {
    omitKeys: ["createdAt", "updatedAt"],
    timestampFormat: "iso"
  });
}

const versionedDocumentWriter = createVersionedDocumentWriter({
  db,
  runTransaction,
  getDocFromServer,
  transactIfRevisionMatches,
  createRevisionToken,
  signature
});

const revisionCache = {
  documentRevisions,
  knownDocuments,
  writeSignatures
};

function setIfChanged(ref, cacheKey, payload, isNewAtCall) {
  const revisionAtCall = documentRevisions.get(cacheKey) ?? null;
  return serializeDocumentWrite(cacheKey, async () => {
    const nextSignature = signature(payload);
    if (writeSignatures.get(cacheKey) === nextSignature) return;
    const { expectedRevision, expectMissing } =
      getQueuedWriteBaseline(cacheKey, revisionAtCall, isNewAtCall);
    if (!expectMissing && !expectedRevision) {
      throw new Error("Cloud data revision is unavailable. Reload the latest data before saving.");
    }
    await versionedDocumentWriter.commit({
      uid: cacheKey.split(":")[1],
      ref,
      cacheKey,
      operation: "set",
      expectMissing,
      expectedRevision,
      merge: true,
      confirmationPayload: payload,
      signatureAfterWrite: nextSignature,
      cache: revisionCache,
      payload: (snapshot) => ({
        ...payload,
        ...(!snapshot.exists() ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp()
      })
    });
    queuedWriteRevisions.set(cacheKey, documentRevisions.get(cacheKey) ?? null);
  });
}

async function rememberDocument(cacheKey, snapshot, refresh = false) {
  if (!snapshot.exists()) {
    knownDocuments.delete(cacheKey);
    documentRevisions.delete(cacheKey);
    return;
  }
  knownDocuments.add(cacheKey);
  if (refresh || !documentRevisions.has(cacheKey)) {
    documentRevisions.set(cacheKey, await createRevisionToken(snapshot.data()));
  }
}

function clearUserSyncCache(uid) {
  const prefixes = [
    `profile:${uid}`,
    `settings:${uid}`,
    `workspace:${uid}:`,
    `concepts:${uid}:`,
    `notes:${uid}:`,
    `session:${uid}:`,
    `message:${uid}:`,
    `user:${uid}`
  ];
  for (const cache of [
    writeSignatures,
    documentRevisions,
    knownDocuments,
    queuedWriteRevisions,
    knownSessions,
    knownMessages
  ]) {
    for (const key of cache.keys()) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) cache.delete(key);
    }
  }
  for (const cache of [knownConcepts, knownNotes]) {
    for (const key of cache.keys()) {
      if (key.startsWith(`${uid}:`)) cache.delete(key);
    }
  }
}

function removeRealtimeCache(uid, event) {
  const key = realtimeCacheKey(uid, event);
  queuedWriteRevisions.delete(key);
  for (const cache of [writeSignatures, documentRevisions, knownDocuments, knownSessions, knownMessages]) {
    cache.delete(key);
  }
  if (event.type === "concept" || event.type === "note") {
    const records = event.type === "concept" ? knownConcepts : knownNotes;
    records.get(`${uid}:${event.workspaceId}`)?.delete(event.id);
  } else if (event.type === "session") {
    const prefix = `message:${uid}:${event.workspaceId}:${event.id}:`;
    for (const cache of [writeSignatures, documentRevisions, knownDocuments, knownMessages]) {
      for (const cachedKey of cache.keys()) {
        if (cachedKey.startsWith(prefix)) cache.delete(cachedKey);
      }
    }
  } else if (event.type === "workspace") {
    const prefixes = [
      `concepts:${uid}:${event.id}:`,
      `notes:${uid}:${event.id}:`,
      `session:${uid}:${event.id}:`,
      `message:${uid}:${event.id}:`
    ];
    for (const cache of [writeSignatures, documentRevisions, knownDocuments, knownSessions, knownMessages]) {
      for (const cachedKey of cache.keys()) {
        if (prefixes.some((prefix) => cachedKey.startsWith(prefix))) cache.delete(cachedKey);
      }
    }
    knownConcepts.delete(`${uid}:${event.id}`);
    knownNotes.delete(`${uid}:${event.id}`);
  }
}

function cacheAcceptedRealtimeChange(uid, event) {
  const key = realtimeCacheKey(uid, event);
  queuedWriteRevisions.delete(key);
  if (event.changeType === "removed") {
    removeRealtimeCache(uid, event);
    return;
  }
  knownDocuments.add(key);
  documentRevisions.set(key, event.revision);
  writeSignatures.set(key, signature(realtimeWriteSignature(event)));
  if (event.type === "session") knownSessions.add(key);
  if (event.type === "message") knownMessages.add(key);
  if (event.type === "concept" || event.type === "note") {
    const records = event.type === "concept" ? knownConcepts : knownNotes;
    const workspaceKey = `${uid}:${event.workspaceId}`;
    if (!records.has(workspaceKey)) records.set(workspaceKey, new Set());
    records.get(workspaceKey).add(event.id);
  }
}

function startRealtimeSync(uid, onChange, onError) {
  requireUid(uid);
  return realtimeListeners.start(uid, async (rawEvent) => {
    if (auth.currentUser?.uid !== uid) return false;
    try {
      const event = normalizeRealtimeChange(rawEvent);
      event.storedData = rawEvent.data;
      event.revision = rawEvent.data ? await createRevisionToken(rawEvent.data) : null;
      if (auth.currentUser?.uid !== uid) return false;
      const accepted = await onChange(event);
      if (auth.currentUser?.uid !== uid) return false;
      if (accepted === true) cacheAcceptedRealtimeChange(uid, event);
      return accepted === true;
    } catch (error) {
      if (typeof onError === "function") {
        onError(error, { uid, key: rawEvent.key, type: rawEvent.type });
      }
      return false;
    }
  }, (error, details) => {
    if (auth.currentUser?.uid === uid && typeof onError === "function") onError(error, details);
  });
}

function stopRealtimeSync(uid) {
  realtimeListeners.stop(uid);
}

function acceptRealtimeChange(uid, event) {
  requireUid(uid);
  if (!event || event.uid !== uid || (!event.revision && event.changeType !== "removed")) {
    throw new Error("Cannot accept a realtime revision for a different or invalid account record.");
  }
  cacheAcceptedRealtimeChange(uid, event);
}

async function getRevisionForWrite(ref, cacheKey) {
  if (documentRevisions.has(cacheKey)) return documentRevisions.get(cacheKey);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists()) return null;
  await rememberDocument(cacheKey, snapshot, true);
  return documentRevisions.get(cacheKey);
}

async function updateIfCurrent(ref, cacheKey, patch) {
  const revisionAtCall = await getRevisionForWrite(ref, cacheKey);
  const knownAtCall = knownDocuments.has(cacheKey);
  return serializeDocumentWrite(cacheKey, async () => {
    const { expectedRevision, expectMissing } =
      getQueuedWriteBaseline(cacheKey, revisionAtCall, !knownAtCall);
    if (expectMissing) throw new Error("Cloud document was not found.");
    await versionedDocumentWriter.commit({
      uid: cacheKey.split(":")[1],
      ref,
      cacheKey,
      operation: "update",
      expectedRevision,
      confirmationPayload: patch,
      signatureAfterWrite: null,
      cache: revisionCache,
      payload: { ...patch, updatedAt: serverTimestamp() }
    });
    queuedWriteRevisions.set(cacheKey, documentRevisions.get(cacheKey) ?? null);
    writeSignatures.delete(cacheKey);
  });
}

async function deleteIfCurrent(ref, cacheKey) {
  const revisionAtCall = await getRevisionForWrite(ref, cacheKey);
  const knownAtCall = knownDocuments.has(cacheKey);
  return serializeDocumentWrite(cacheKey, async () => {
    const { expectedRevision, expectMissing } =
      getQueuedWriteBaseline(cacheKey, revisionAtCall, !knownAtCall);
    if (expectMissing) return false;
    const deleted = await transactIfRevisionMatches({
      db,
      ref,
      runTransaction,
      operation: "delete",
      expectedRevision
    });
    if (deleted) {
      knownDocuments.delete(cacheKey);
      documentRevisions.delete(cacheKey);
      writeSignatures.delete(cacheKey);
      queuedWriteRevisions.set(cacheKey, null);
    }
    return deleted;
  });
}

async function ensureUserRecord(uid, authProfile) {
  requireUid(uid);
  const ref = userDoc(uid);
  const mutableFields = {
    email: boundedString(authProfile.email, 320),
    displayName: boundedString(authProfile.displayName, 120),
    photoURL: boundedString(authProfile.photoURL, 2048),
    lastLoginAt: serverTimestamp()
  };
  await serializeDocumentWrite(`user:${uid}`, () =>
    runTransaction(db, async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists()) transaction.update(ref, mutableFields);
      else transaction.set(ref, {
        uid,
        ...mutableFields,
        createdAt: serverTimestamp()
      });
    })
  );
  knownDocuments.add(`user:${uid}`);
}

async function getUserRecord(uid) {
  const snapshot = await getDoc(userDoc(uid));
  if (snapshot.exists()) knownDocuments.add(`user:${uid}`);
  return snapshot.exists() ? snapshot.data() : null;
}

async function getProfile(uid) {
  const snapshot = await getDoc(userDoc(uid, "profile", "main"));
  if (snapshot.exists()) {
    const key = `profile:${uid}`;
    await rememberDocument(key, snapshot);
    writeSignatures.set(key, signature(profilePayloadFromCloud(uid, snapshot.data())));
  }
  return snapshot.exists() ? snapshot.data() : null;
}

async function deleteProfile(uid) {
  const key = `profile:${uid}`;
  await deleteIfCurrent(userDoc(uid, "profile", "main"), key);
}

function createProfilePayload(uid, profile) {
  return {
    ownerId: uid,
    activeStudentId: boundedString(profile.activeStudentId, 120),
    students: safeList(profile.students, 10).map(cleanStudent),
    globalLearningContext: boundedJson(
      profile.globalLearningContext && typeof profile.globalLearningContext === "object" ? profile.globalLearningContext : {},
      12000,
      "global learning context"
    )
  };
}

function profilePayloadFromCloud(uid, profile) {
  const students = safeList(profile.students, 10).map((student) => ({
    ...student,
    learningProfile: {
      ...(student.learningProfile || {}),
      learning_history: parseStoredJson(
        student.learningProfile?.learning_history,
        "student learning history",
        []
      )
    },
    onboarding: parseStoredJson(student.onboarding, "student onboarding", {}),
    weeklyPlan: parseStoredJson(student.weeklyPlan, "student weekly plan", null),
    xpLog: parseStoredJson(student.xpLog, "student XP history", []),
    evidenceLog: parseStoredJson(student.evidenceLog, "student evidence history", [])
  }));
  return createProfilePayload(uid, {
    ...profile,
    students,
    globalLearningContext: parseStoredJson(
      profile.globalLearningContext,
      "global learning context",
      {}
    )
  });
}

async function saveProfile(uid, profile) {
  const ref = userDoc(uid, "profile", "main");
  const payload = createProfilePayload(uid, profile);
  await setIfChanged(ref, `profile:${uid}`, payload, !knownDocuments.has(`profile:${uid}`));
}

async function getSettings(uid) {
  const snapshot = await getDoc(userDoc(uid, "settings", "main"));
  if (snapshot.exists()) {
    const key = `settings:${uid}`;
    await rememberDocument(key, snapshot);
    writeSignatures.set(key, signature(createSettingsPayload(uid, snapshot.data())));
  }
  return snapshot.exists() ? snapshot.data() : null;
}

async function deleteSettings(uid) {
  const key = `settings:${uid}`;
  await deleteIfCurrent(userDoc(uid, "settings", "main"), key);
}

function createSettingsPayload(uid, settings) {
  return {
    ownerId: uid,
    language: boundedString(settings.language, 12, "en"),
    provider: ["demo", "openai", "gemini", "claude", "copilot", "meta"].includes(settings.provider)
      ? settings.provider : "demo",
    mode: ["DEEP LEARNING", "QUICK REVIEW", "GUIDED PRACTICE", "INDEPENDENT CHALLENGE", "EXAM PREPARATION", "KNOWLEDGE RECOVERY", "REVISION"].includes(settings.mode)
      ? settings.mode : "DEEP LEARNING",
    aiTask: ["tutor", "verify", "plan", "assess"].includes(settings.aiTask) ? settings.aiTask : "tutor",
    contextSharing: {
      shareLearnerProfile: settings.contextSharing?.shareLearnerProfile !== false,
      shareWorkspaceContext: settings.contextSharing?.shareWorkspaceContext !== false
    }
  };
}

async function saveSettings(uid, settings) {
  const ref = userDoc(uid, "settings", "main");
  const payload = createSettingsPayload(uid, settings);
  await setIfChanged(ref, `settings:${uid}`, payload, !knownDocuments.has(`settings:${uid}`));
}

async function listWorkspaces(uid, pageSize = PAGE_SIZE) {
  const count = Math.max(1, Math.min(PAGE_SIZE, Math.floor(pageSize)));
  const q = query(
    userCollection(uid, "workspaces"),
    where("ownerId", "==", uid),
    orderBy("updatedAt", "desc"),
    limit(count)
  );
  const snapshot = await getDocs(q);
  for (const item of snapshot.docs) {
    await rememberDocument(`workspace:${uid}:${item.id}`, item);
  }
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

async function saveWorkspace(uid, workspace) {
  const ref = userDoc(uid, "workspaces", workspace.id);
  const totalUnits = Math.max(0, Math.min(100000, Math.floor(Number(workspace.totalUnits) || 0)));
  const payload = {
    ownerId: uid,
    studentId: boundedString(workspace.studentId, 120),
    title: boundedString(workspace.name, 120, "Untitled workspace"),
    description: boundedString(workspace.goal, 4000),
    systemContext: boundedString(workspace.systemContext, 8000),
    level: boundedString(workspace.level, 120),
    color: /^#[0-9a-f]{6}$/i.test(workspace.color || "") ? workspace.color : "#8b78ff",
    totalUnits,
    completedUnits: Math.max(0, Math.min(totalUnits, Math.floor(Number(workspace.completedUnits) || 0))),
    unitLabel: ["pages", "slides", "lessons"].includes(workspace.unitLabel) ? workspace.unitLabel : "pages",
    assessment: cleanAssessment(workspace.assessment),
    sourceFileName: boundedString(workspace.sourceFileName, 255),
    activeSessionId: boundedString(workspace.activeSessionId, 120)
  };
  await setIfChanged(ref, `workspace:${uid}:${workspace.id}`, payload, !knownDocuments.has(`workspace:${uid}:${workspace.id}`));
}

async function listWorkspaceRecords(uid, workspaceId, recordType) {
  const q = query(
    userCollection(uid, "workspaces", workspaceId, recordType),
    where("ownerId", "==", uid),
    where("workspaceId", "==", workspaceId),
    orderBy("position", "asc"),
    limit(PAGE_SIZE)
  );
  const snapshot = await getDocs(q);
  for (const item of snapshot.docs) {
    await rememberDocument(`${recordType}:${uid}:${workspaceId}:${item.id}`, item);
  }
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

async function saveWorkspaceRecords(uid, workspace) {
  const concepts = Array.isArray(workspace.concepts) ? workspace.concepts : [];
  const notes = Array.isArray(workspace.notes) ? workspace.notes : [];
  if (concepts.length > PAGE_SIZE || notes.length > PAGE_SIZE) {
    throw new Error(`A workspace supports up to ${PAGE_SIZE} saved concepts and ${PAGE_SIZE} notes.`);
  }
  const types = [
    {
      collection: "concepts",
      known: knownConcepts,
      values: concepts.map((item, position) => ({
        id: getStableRecordId("c", item.id || `${item.name}-${position}`),
        position,
        name: boundedString(item.name, 160),
        state: boundedString(item.state, 40),
        evidenceLevel: Math.max(0, Math.min(4, Math.floor(Number(item.evidenceLevel) || 0))),
        evidenceCount: Math.max(0, Math.min(1000, Math.floor(Number(item.evidenceCount) || 0))),
        reviewSchedule: boundedJson(
          item.reviewSchedule && typeof item.reviewSchedule === "object" ? item.reviewSchedule : {},
          1000,
          "concept review schedule"
        )
      }))
    },
    {
      collection: "notes",
      known: knownNotes,
      values: notes.map((item, position) => ({
        id: getStableRecordId("n", item.id || `${item.title}-${position}`),
        position,
        title: boundedString(item.title, 200),
        content: boundedString(item.content, 12000),
        authoritative: Boolean(item.authoritative),
        date: boundedString(item.date, 50)
      }))
    }
  ];

  for (const type of types) {
    const cacheKey = `${uid}:${workspace.id}`;
    if (!type.known.has(cacheKey)) {
      const existing = await listWorkspaceRecords(uid, workspace.id, type.collection);
      type.known.set(cacheKey, new Set(existing.map((record) => record.id)));
    }
    const knownIds = type.known.get(cacheKey);
    const nextIds = new Set();
    for (const value of type.values) {
      const { id, ...fields } = value;
      const key = `${type.collection}:${uid}:${workspace.id}:${id}`;
      const payload = { ownerId: uid, workspaceId: workspace.id, ...fields };
      await setIfChanged(
        userDoc(uid, "workspaces", workspace.id, type.collection, id),
        key,
        payload,
        !knownIds.has(id)
      );
      nextIds.add(id);
    }
    for (const id of knownIds) {
      if (nextIds.has(id)) continue;
      const key = `${type.collection}:${uid}:${workspace.id}:${id}`;
      await deleteIfCurrent(
        userDoc(uid, "workspaces", workspace.id, type.collection, id),
        key
      );
    }
    type.known.set(cacheKey, nextIds);
  }
}

async function getWorkspace(uid, workspaceId) {
  const snapshot = await getDoc(userDoc(uid, "workspaces", workspaceId));
  if (!snapshot.exists()) return null;
  const workspace = { id: snapshot.id, ...snapshot.data() };
  if (workspace.ownerId !== uid) throw new Error("Workspace ownership check failed.");
  await rememberDocument(`workspace:${uid}:${workspaceId}`, snapshot);
  return workspace;
}

async function updateWorkspace(uid, workspaceId, changes) {
  const ref = userDoc(uid, "workspaces", workspaceId);
  const existing = await getDoc(ref);
  if (!existing.exists()) throw new Error("Workspace not found.");
  const key = `workspace:${uid}:${workspaceId}`;
  await rememberDocument(key, existing);
  const allowed = ["title", "description", "systemContext", "level", "color", "totalUnits", "completedUnits", "unitLabel", "assessment", "sourceFileName", "activeSessionId"];
  const patch = Object.fromEntries(Object.entries(changes).filter(([key]) => allowed.includes(key)));
  if (patch.assessment) patch.assessment = cleanAssessment(patch.assessment);
  await updateIfCurrent(ref, key, patch);
}

async function deleteWorkspace(uid, workspaceId) {
  let sessions;
  do {
    sessions = await listSessions(uid, workspaceId, PAGE_SIZE);
    for (const session of sessions) await deleteSession(uid, workspaceId, session.id);
  } while (sessions.length === PAGE_SIZE);
  for (const recordType of ["concepts", "notes"]) {
    let records;
    do {
      records = await listWorkspaceRecords(uid, workspaceId, recordType);
      for (const record of records) {
        const key = `${recordType}:${uid}:${workspaceId}:${record.id}`;
        await deleteIfCurrent(
          userDoc(uid, "workspaces", workspaceId, recordType, record.id),
          key
        );
      }
    } while (records.length === PAGE_SIZE);
  }
  await deleteIfCurrent(
    userDoc(uid, "workspaces", workspaceId),
    `workspace:${uid}:${workspaceId}`
  );
  knownConcepts.delete(`${uid}:${workspaceId}`);
  knownNotes.delete(`${uid}:${workspaceId}`);
}

async function listSessions(uid, workspaceId, pageSize = PAGE_SIZE) {
  const count = Math.max(1, Math.min(PAGE_SIZE, Math.floor(pageSize)));
  const q = query(
    userCollection(uid, "workspaces", workspaceId, "sessions"),
    where("ownerId", "==", uid),
    where("workspaceId", "==", workspaceId),
    orderBy("updatedAt", "desc"),
    limit(count)
  );
  const snapshot = await getDocs(q);
  for (const item of snapshot.docs) {
    await rememberDocument(`session:${uid}:${workspaceId}:${item.id}`, item);
  }
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

async function saveSession(uid, workspaceId, session) {
  const ref = userDoc(uid, "workspaces", workspaceId, "sessions", session.id);
  const payload = {
    ownerId: uid,
    workspaceId,
    name: boundedString(session.name, 120, "Learning session"),
    modelContext: session.modelContext && typeof session.modelContext === "object" ? session.modelContext : {},
    summary: boundedString(session.summary, 4000),
    messageCount: Math.max(0, Math.min(10000000, Math.floor(Number(session.messageCount) || 0)))
  };
  await setIfChanged(ref, `session:${uid}:${workspaceId}:${session.id}`, payload, !knownDocuments.has(`session:${uid}:${workspaceId}:${session.id}`));
}

async function getSession(uid, workspaceId, sessionId) {
  const snapshot = await getDoc(userDoc(uid, "workspaces", workspaceId, "sessions", sessionId));
  if (!snapshot.exists()) return null;
  const session = { id: snapshot.id, ...snapshot.data() };
  if (session.ownerId !== uid || session.workspaceId !== workspaceId) {
    throw new Error("Session ownership check failed.");
  }
  await rememberDocument(`session:${uid}:${workspaceId}:${sessionId}`, snapshot);
  return session;
}

async function listMessages(uid, workspaceId, sessionId, pageSize = MAX_MESSAGES_PER_SESSION) {
  const count = Math.max(1, Math.min(MAX_MESSAGES_PER_SESSION, Math.floor(pageSize)));
  const q = query(
    userCollection(uid, "workspaces", workspaceId, "sessions", sessionId, "messages"),
    where("ownerId", "==", uid),
    where("sessionId", "==", sessionId),
    orderBy("position", "desc"),
    limit(count)
  );
  const snapshot = await getDocs(q);
  const messages = snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).reverse();
  for (const message of messages) {
    const key = `message:${uid}:${workspaceId}:${sessionId}:${message.id}`;
    knownMessages.add(key);
    const snapshotItem = snapshot.docs.find((item) => item.id === message.id);
    if (snapshotItem) await rememberDocument(key, snapshotItem);
    writeSignatures.set(key, signature({
      ownerId: uid,
      sessionId,
      role: message.role,
      text: message.text,
      provider: message.provider || "",
      attachmentContext: message.attachmentContext || "[]",
      position: message.position
    }));
  }
  return messages;
}

async function saveSessionMessages(uid, workspaceId, sessionId, session) {
  const messages = safeList(session.messages, MAX_MESSAGES_PER_SESSION);
  const loadedLength = Math.max(0, Number(session.loadedMessagesLength) || 0);
  const added = Math.max(0, (session.messages || []).length - loadedLength);
  const previousTotal = Math.max(0, Number(session.messageCount) || 0);
  const nextTotal = Math.min(10000000, previousTotal + added);
  const startPosition = Math.max(0, nextTotal - messages.length);
  const collectionRef = userCollection(uid, "workspaces", workspaceId, "sessions", sessionId, "messages");

  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index] || {};
    const position = startPosition + index;
    const messageId = `m${String(position).padStart(10, "0")}`;
    const ref = doc(collectionRef, messageId);
    const key = `message:${uid}:${workspaceId}:${sessionId}:${messageId}`;
    const exists = knownMessages.has(key);
    const payload = {
      ownerId: uid,
      sessionId,
      role: ["user", "ai", "system"].includes(message.role) ? message.role : "ai",
      text: boundedString(message.text || message.content, 12000),
      provider: boundedString(message.provider, 120),
      attachmentContext: JSON.stringify(safeList(message.attachmentContext, 3).map((text) => boundedString(text, 12000))),
      position
    };
    await setIfChanged(ref, key, payload, !exists);
    knownMessages.add(key);
  }
  session.messageCount = nextTotal;
  session.loadedMessagesLength = messages.length;
  session.persistedMessagesLength = messages.length;
}

async function deleteSession(uid, workspaceId, sessionId) {
  while (true) {
    const messages = await listMessages(uid, workspaceId, sessionId, MAX_MESSAGES_PER_SESSION);
    if (!messages.length) break;
    for (const message of messages) {
      const key = `message:${uid}:${workspaceId}:${sessionId}:${message.id}`;
      await deleteIfCurrent(
        userDoc(uid, "workspaces", workspaceId, "sessions", sessionId, "messages", message.id),
        key
      );
      knownMessages.delete(key);
    }
  }
  await deleteIfCurrent(
    userDoc(uid, "workspaces", workspaceId, "sessions", sessionId),
    `session:${uid}:${workspaceId}:${sessionId}`
  );
  knownSessions.delete(`session:${uid}:${workspaceId}:${sessionId}`);
}

async function clearSessionMessages(uid, workspaceId, sessionId) {
  requireUid(uid);
  return clearOwnedSessionMessages({
    uid,
    workspaceId,
    sessionId,
    getWorkspace,
    getSession,
    listMessages,
    deleteMessage: async (ownerId, courseId, learningSessionId, messageId) => {
      const key = `message:${ownerId}:${courseId}:${learningSessionId}:${messageId}`;
      await deleteIfCurrent(userDoc(
        ownerId,
        "workspaces",
        courseId,
        "sessions",
        learningSessionId,
        "messages",
        messageId
      ), key);
      knownMessages.delete(key);
    },
    resetSession: async (ownerId, courseId, learningSessionId) => {
      const key = `session:${ownerId}:${courseId}:${learningSessionId}`;
      await updateIfCurrent(
        userDoc(ownerId, "workspaces", courseId, "sessions", learningSessionId),
        key,
        { messageCount: 0, summary: "" }
      );
      knownSessions.add(key);
    }
  });
}

async function loadAppState(uid, authUser = {}) {
  requireUid(uid);
  clearUserSyncCache(uid);
  const [profile, settings, workspaces] = await Promise.all([
    getProfile(uid),
    getSettings(uid),
    listWorkspaces(uid)
  ]);
  const defaultStudentId = `student-${uid}`;
  const students = Array.isArray(profile?.students) ? profile.students.map((student) => ({
    ...student,
    learningProfile: {
      ...(student.learningProfile || {}),
      learning_history: parseStoredJson(student.learningProfile?.learning_history, "student learning history", [])
    },
    onboarding: parseStoredJson(student.onboarding, "student onboarding", {}),
    weeklyPlan: parseStoredJson(student.weeklyPlan, "student weekly plan", null),
    xpLog: parseStoredJson(student.xpLog, "student XP history", []),
    evidenceLog: parseStoredJson(student.evidenceLog, "student evidence history", []),
    subjects: []
  })) : [{
    id: defaultStudentId,
    name: boundedString(authUser.displayName, 120, "Learner"),
    grade: "",
    adaptiveLevel: "beginner",
    learningProfile: {},
    onboarding: {},
    weeklyPlan: null,
    activeSubjectId: null,
    xp: 0,
    xpLog: [],
    evidenceLog: [],
    subjects: []
  }];
  for (const student of students) {
    student.subjects = [];
  }

  for (const workspace of workspaces) {
    const sessions = await listSessions(uid, workspace.id);
    for (const session of sessions) {
      const messages = await listMessages(uid, workspace.id, session.id);
      session.messages = messages.map(({ id, role, text, provider, attachmentContext }) => {
        let parsedAttachments = [];
        try {
          const value = JSON.parse(attachmentContext || "[]");
          parsedAttachments = Array.isArray(value) ? value.filter((item) => typeof item === "string").slice(0, 3) : [];
        } catch {
          parsedAttachments = [];
        }
        return {
          id,
          role,
          text,
          provider,
          ...(parsedAttachments.length ? { attachmentContext: parsedAttachments } : {})
        };
      });
      session.messageCount = Math.max(Number(session.messageCount) || 0, messages.length);
      session.loadedMessagesLength = session.messages.length;
      knownSessions.add(`session:${uid}:${workspace.id}:${session.id}`);
      writeSignatures.set(`session:${uid}:${workspace.id}:${session.id}`, signature({
        ownerId: uid,
        workspaceId: workspace.id,
        name: session.name,
        modelContext: session.modelContext || {},
        summary: session.summary || "",
        messageCount: session.messageCount
      }));
    }
    const [concepts, notes] = await Promise.all([
      listWorkspaceRecords(uid, workspace.id, "concepts"),
      listWorkspaceRecords(uid, workspace.id, "notes")
    ]);
    knownConcepts.set(`${uid}:${workspace.id}`, new Set(concepts.map((item) => item.id)));
    knownNotes.set(`${uid}:${workspace.id}`, new Set(notes.map((item) => item.id)));
    for (const item of concepts) {
      writeSignatures.set(`concepts:${uid}:${workspace.id}:${item.id}`, signature({
        ownerId: uid,
        workspaceId: workspace.id,
        position: item.position,
        name: item.name,
        state: item.state,
        evidenceLevel: item.evidenceLevel,
        evidenceCount: item.evidenceCount,
        reviewSchedule: item.reviewSchedule || "{}"
      }));
    }
    for (const item of notes) {
      writeSignatures.set(`notes:${uid}:${workspace.id}:${item.id}`, signature({
        ownerId: uid,
        workspaceId: workspace.id,
        position: item.position,
        title: item.title,
        content: item.content,
        authoritative: item.authoritative,
        date: item.date
      }));
    }
    const owner = students.find((student) => student.id === workspace.studentId) || students[0];
    if (owner) {
      const assessmentHistory = parseStoredJson(
        workspace.assessment?.history,
        "assessment history",
        []
      );
      if (!Array.isArray(assessmentHistory)) {
        throw new Error("Stored assessment history is not a list.");
      }
      const subject = {
        id: workspace.id,
        name: workspace.title,
        goal: workspace.description,
        systemContext: workspace.systemContext || "",
        level: workspace.level,
        color: workspace.color,
        totalUnits: workspace.totalUnits,
        completedUnits: workspace.completedUnits,
        unitLabel: workspace.unitLabel,
        concepts: concepts.map(({ id, position, ownerId, workspaceId, updatedAt, createdAt, ...concept }) => ({
          ...concept,
          reviewSchedule: parseStoredJson(concept.reviewSchedule, "concept review schedule", {})
        })),
        notes: notes.map(({ id, position, ownerId, workspaceId, updatedAt, createdAt, ...note }) => ({ id, ...note })),
        assessment: {
          ...(workspace.assessment || {}),
          currentItem: parseStoredJson(workspace.assessment?.currentItem, "active assessment item", null),
          history: assessmentHistory
        },
        sourceFileName: workspace.sourceFileName || "",
        activeSessionId: workspace.activeSessionId || sessions[0]?.id || null,
        sessions
      };
      const activeSession = sessions.find((item) => item.id === subject.activeSessionId) || sessions[0];
      subject.messages = activeSession ? activeSession.messages : [];
      subject.lastSummarizedMessageCount = subject.messages.length;
      owner.subjects.push(subject);
      if (!owner.activeSubjectId) owner.activeSubjectId = subject.id;
      writeSignatures.set(`workspace:${uid}:${workspace.id}`, signature({
        ownerId: uid,
        studentId: owner.id,
        title: subject.name,
        description: subject.goal,
        systemContext: subject.systemContext,
        level: subject.level,
        color: subject.color,
        totalUnits: subject.totalUnits,
        completedUnits: subject.completedUnits,
        unitLabel: subject.unitLabel,
        assessment: cleanAssessment(subject.assessment),
        sourceFileName: subject.sourceFileName,
        activeSessionId: subject.activeSessionId
      }));
    }
  }

  const activeStudent = students.find((student) => student.id === profile?.activeStudentId) || students[0];
  const state = {
    language: settings?.language || "en",
    provider: settings?.provider || "demo",
    mode: settings?.mode || "DEEP LEARNING",
    aiTask: settings?.aiTask || "tutor",
    contextSharing: settings?.contextSharing || { shareLearnerProfile: true, shareWorkspaceContext: true },
    activeStudentId: activeStudent?.id || defaultStudentId,
    globalLearningContext: parseStoredJson(profile?.globalLearningContext, "global learning context", {}),
    students,
    studentName: activeStudent?.name || "Learner",
    studentGrade: activeStudent?.grade || "",
    learningProfile: activeStudent?.learningProfile || {},
    onboarding: activeStudent?.onboarding || {},
    weeklyPlan: activeStudent?.weeklyPlan || null,
    adaptiveLevel: activeStudent?.adaptiveLevel || "beginner",
    activeSubjectId: activeStudent?.activeSubjectId || activeStudent?.subjects[0]?.id || null,
    xp: activeStudent?.xp || 0,
    xpLog: activeStudent?.xpLog || [],
    evidenceLog: activeStudent?.evidenceLog || [],
    subjects: activeStudent?.subjects || []
  };
  state.__hasCloudData = Boolean(profile || settings || workspaces.length);
  state.__needsCloudInitialization = !profile || !settings;
  return state;
}

async function saveAppState(uid, state) {
  requireUid(uid);
  if ((state.students || []).length > 10) {
    throw new Error("This account supports up to 10 learner profiles.");
  }
  const workspaces = (state.students || []).flatMap((student) =>
    (student.subjects || []).map((subject) => ({ ...subject, studentId: student.id }))
  );
  if (workspaces.length > PAGE_SIZE) {
    throw new Error(`This account supports up to ${PAGE_SIZE} workspaces.`);
  }
  for (const workspace of workspaces) {
    if ((workspace.concepts || []).length > PAGE_SIZE || (workspace.notes || []).length > PAGE_SIZE) {
      throw new Error(`A workspace supports up to ${PAGE_SIZE} saved concepts and ${PAGE_SIZE} notes.`);
    }
    if ((workspace.sessions || []).length > PAGE_SIZE) {
      throw new Error(`A workspace supports up to ${PAGE_SIZE} sessions.`);
    }
  }
  const studentProfiles = (state.students || []).map(cleanStudent);
  const initialWrites = await Promise.allSettled([
    saveProfile(uid, {
      activeStudentId: state.activeStudentId,
      students: studentProfiles,
      globalLearningContext: state.globalLearningContext || {}
    }),
    saveSettings(uid, {
      language: state.language,
      provider: state.provider,
      mode: state.mode,
      aiTask: state.aiTask,
      contextSharing: state.contextSharing
    })
  ]);
  const failedInitialWrite = initialWrites.find((result) => result.status === "rejected");
  if (failedInitialWrite) throw failedInitialWrite.reason;

  for (const workspace of workspaces) {
    await saveWorkspace(uid, workspace);
    await saveWorkspaceRecords(uid, workspace);
    const sessions = Array.isArray(workspace.sessions) ? workspace.sessions : [];
    for (const session of sessions) {
      const activeSession = session.id === workspace.activeSessionId;
      if (activeSession) {
        session.messages = (workspace.messages || []).map((message) => ({ ...message }));
      }
      await saveSession(uid, workspace.id, {
        ...session,
        modelContext: {
          provider: state.provider,
          mode: state.mode,
          aiTask: state.aiTask
        }
      });
      await saveSessionMessages(uid, workspace.id, session.id, session);
      await saveSession(uid, workspace.id, {
        ...session,
        modelContext: {
          provider: state.provider,
          mode: state.mode,
          aiTask: state.aiTask
        }
      });
    }
  }
}

const dataService = {
  ensureUserRecord,
  getUserRecord,
  getProfile,
  saveProfile,
  updateProfile: saveProfile,
  deleteProfile,
  getSettings,
  saveSettings,
  updateSettings: saveSettings,
  deleteSettings,
  listWorkspaces,
  getWorkspace,
  saveWorkspace,
  createWorkspace: saveWorkspace,
  updateWorkspace,
  deleteWorkspace,
  listSessions,
  getSession,
  saveSession,
  createSession: saveSession,
  updateSession: saveSession,
  listMessages,
  saveSessionMessages,
  clearSessionMessages,
  deleteSession,
  startRealtimeSync,
  stopRealtimeSync,
  acceptRealtimeChange,
  loadAppState,
  saveAppState,
  PAGE_SIZE
};

export { dataService, ensureUserRecord };
