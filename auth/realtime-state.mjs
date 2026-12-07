function uniqueId(value, fallbackIndex) {
  if (typeof value === "string" && value) return `string:${value}`;
  if (typeof value?.id === "string" && value.id) return value.id;
  if (typeof value?.rewardId === "string" && value.rewardId) return value.rewardId;
  if (typeof value?.turnId === "string" && value.turnId) return value.turnId;
  return `fallback:${fallbackIndex}:${JSON.stringify(value)}`;
}

function mergeUnique(current, incoming, maximum = Infinity) {
  const merged = new Map();
  for (const [index, item] of (Array.isArray(current) ? current : []).entries()) {
    merged.set(uniqueId(item, index), item);
  }
  for (const [index, item] of (Array.isArray(incoming) ? incoming : []).entries()) {
    const key = uniqueId(item, index);
    const previous = merged.get(key);
    merged.set(
      key,
      item && typeof item === "object"
        ? { ...(previous && typeof previous === "object" ? previous : {}), ...item }
        : item
    );
  }
  const values = [...merged.values()];
  return Number.isFinite(maximum) ? values.slice(-maximum) : values;
}

function findSubject(state, workspaceId) {
  for (const student of state.students || []) {
    const subject = (student.subjects || []).find((item) => item.id === workspaceId);
    if (subject) return { student, subject };
  }
  return null;
}

function findSession(subject, sessionId) {
  return (subject.sessions || []).find((session) => session.id === sessionId);
}

function syncActiveStudent(state) {
  const active = (state.students || []).find((student) => student.id === state.activeStudentId);
  if (!active) return;
  state.studentName = active.name || "Learner";
  state.studentGrade = active.grade || "";
  state.learningProfile = active.learningProfile || {};
  state.onboarding = active.onboarding || {};
  state.weeklyPlan = active.weeklyPlan || null;
  state.adaptiveLevel = active.adaptiveLevel || "beginner";
  state.activeSubjectId = active.activeSubjectId || active.subjects?.[0]?.id || null;
  state.xp = Number(active.xp) || 0;
  state.xpLog = active.xpLog || [];
  state.evidenceLog = active.evidenceLog || [];
  state.subjects = active.subjects || [];
}

function mergeConcept(local, remote) {
  const mastered = local?.state === "MASTERED" || remote.state === "MASTERED";
  return {
    ...(local || {}),
    ...remote,
    state: mastered ? "MASTERED" : remote.state,
    evidenceLevel: Math.max(Number(local?.evidenceLevel) || 0, Number(remote.evidenceLevel) || 0),
    evidenceCount: Math.max(Number(local?.evidenceCount) || 0, Number(remote.evidenceCount) || 0),
    independentEvidenceCount: Math.max(
      Number(local?.independentEvidenceCount) || 0,
      Number(remote.independentEvidenceCount) || 0
    ),
    evidenceHistory: mergeUnique(local?.evidenceHistory, remote.evidenceHistory)
  };
}

function upsertById(list, item, mergeItem = (_current, next) => next) {
  const current = Array.isArray(list) ? list : [];
  const index = current.findIndex((entry) => entry.id === item.id);
  if (index < 0) return [...current, item];
  const next = [...current];
  next[index] = mergeItem(current[index], item);
  return next;
}

function removeById(list, id) {
  return (Array.isArray(list) ? list : []).filter((item) => item.id !== id);
}

function applyRealtimeChange(state, event) {
  if (event.changeType === "removed" && event.initial) {
    return { applied: true, changed: false, acceptRevision: false };
  }

  if (event.type === "profile") {
    if (event.changeType === "removed") {
      return { applied: true, changed: false, accountProfileDeleted: true };
    }
    const priorStudents = new Map((state.students || []).map((student) => [student.id, student]));
    state.students = event.data.students.map((remote) => {
      const local = priorStudents.get(remote.id);
      return {
        ...remote,
        xp: Math.max(Number(local?.xp) || 0, Number(remote.xp) || 0),
        xpLog: mergeUnique(local?.xpLog, remote.xpLog, 100),
        evidenceLog: mergeUnique(local?.evidenceLog, remote.evidenceLog, 200),
        subjects: local?.subjects || []
      };
    });
    state.activeStudentId = event.data.activeStudentId || state.students[0]?.id || "";
    state.globalLearningContext = event.data.globalLearningContext || {};
    syncActiveStudent(state);
    return { applied: true, changed: true };
  }

  if (event.type === "settings") {
    if (event.changeType === "removed") {
      Object.assign(state, {
        language: "en",
        provider: "demo",
        mode: "DEEP LEARNING",
        aiTask: "tutor",
        contextSharing: { shareLearnerProfile: true, shareWorkspaceContext: true }
      });
    } else {
      Object.assign(state, {
        language: event.data.language || "en",
        provider: event.data.provider || "demo",
        mode: event.data.mode || "DEEP LEARNING",
        aiTask: event.data.aiTask || "tutor",
        contextSharing: event.data.contextSharing || {
          shareLearnerProfile: true,
          shareWorkspaceContext: true
        }
      });
    }
    return { applied: true, changed: true };
  }

  if (event.type === "workspace") {
    if (event.changeType === "removed") {
      for (const student of state.students || []) {
        student.subjects = removeById(student.subjects, event.id);
        if (student.activeSubjectId === event.id) {
          student.activeSubjectId = student.subjects[0]?.id || null;
        }
      }
      syncActiveStudent(state);
      return { applied: true, changed: true, deletedWorkspaceId: event.id };
    }
    let owner = (state.students || []).find((student) => student.id === event.data.studentId);
    if (!owner) return { applied: false, changed: false };
    const remote = event.data;
    owner.subjects = upsertById(owner.subjects, {
      id: remote.id,
      name: remote.name,
      goal: remote.goal,
      systemContext: remote.systemContext,
      level: remote.level,
      color: remote.color,
      totalUnits: Math.max(0, Number(remote.totalUnits) || 0),
      completedUnits: Math.max(0, Number(remote.completedUnits) || 0),
      unitLabel: remote.unitLabel,
      concepts: [],
      notes: [],
      assessment: remote.assessment,
      sourceFileName: remote.sourceFileName,
      activeSessionId: remote.activeSessionId,
      sessions: [],
      messages: [],
      lastSummarizedMessageCount: 0
    }, (local, next) => ({
      ...local,
      ...next,
      totalUnits: Math.max(Number(local.totalUnits) || 0, next.totalUnits),
      completedUnits: Math.max(Number(local.completedUnits) || 0, next.completedUnits),
      concepts: local.concepts || [],
      notes: local.notes || [],
      assessment: {
        ...(local.assessment || {}),
        ...(next.assessment || {}),
        history: mergeUnique(local.assessment?.history, next.assessment?.history, 100)
      },
      sessions: local.sessions || [],
      messages: local.messages || []
    }));
    const subject = owner.subjects.find((item) => item.id === remote.id);
    const activeSession = findSession(subject, subject.activeSessionId) || subject.sessions[0];
    if (activeSession) subject.messages = activeSession.messages;
    syncActiveStudent(state);
    return { applied: true, changed: true };
  }

  const location = findSubject(state, event.workspaceId);
  if (!location) return { applied: false, changed: false };
  const { subject } = location;

  if (event.type === "concept") {
    subject.concepts = event.changeType === "removed"
      ? removeById(subject.concepts, event.id)
      : upsertById(subject.concepts, event.data, mergeConcept);
    subject.concepts.sort((left, right) => (Number(left.position) || 0) - (Number(right.position) || 0));
    return { applied: true, changed: true };
  }

  if (event.type === "note") {
    subject.notes = event.changeType === "removed"
      ? removeById(subject.notes, event.id)
      : upsertById(subject.notes, event.data);
    subject.notes.sort((left, right) => (Number(left.position) || 0) - (Number(right.position) || 0));
    return { applied: true, changed: true };
  }

  if (event.type === "session") {
    if (event.changeType === "removed") {
      subject.sessions = removeById(subject.sessions, event.id);
      if (subject.activeSessionId === event.id) {
        subject.activeSessionId = subject.sessions[0]?.id || null;
      }
    } else {
      subject.sessions = upsertById(subject.sessions, {
        ...event.data,
        messages: [],
        loadedMessagesLength: 0,
        persistedMessagesLength: 0
      }, (local, next) => ({
        ...local,
        ...next,
        messages: local.messages || []
      }));
    }
    subject.sessions.sort((left, right) => String(right.updatedAt || "").localeCompare(String(left.updatedAt || "")));
    if (subject.activeSessionId === event.id || !subject.activeSessionId) {
      const activeSession = findSession(subject, subject.activeSessionId) || subject.sessions[0];
      subject.activeSessionId = activeSession?.id || null;
      if (activeSession) subject.messages = activeSession.messages;
    }
    return {
      applied: true,
      changed: true,
      ...(event.changeType === "removed" ? { deletedSessionId: event.id } : {})
    };
  }

  if (event.type === "message") {
    const session = findSession(subject, event.sessionId);
    if (!session) return { applied: false, changed: false };
    session.messages = event.changeType === "removed"
      ? removeById(session.messages, event.id)
      : upsertById(session.messages, event.data);
    session.messages.sort((left, right) => (Number(left.position) || 0) - (Number(right.position) || 0));
    session.loadedMessagesLength = session.messages.length;
    session.persistedMessagesLength = session.messages.length;
    session.messageCount = Math.max(Number(session.messageCount) || 0, session.messages.length);
    if (subject.activeSessionId === session.id) subject.messages = session.messages;
    return { applied: true, changed: true };
  }

  return { applied: false, changed: false };
}

export { applyRealtimeChange, mergeUnique };
