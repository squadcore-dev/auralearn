function parseJson(value, fallback, fieldName) {
  if (typeof value !== "string") return value ?? fallback;
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error(`Realtime ${fieldName} data is invalid: ${error.message}`);
  }
}

function boundedString(value, maximum, fallback = "") {
  return typeof value === "string" ? value.slice(0, maximum) : fallback;
}

function normalizeRealtimeChange(event) {
  const { uid, type, data } = event;
  if (event.changeType === "removed") return { ...event, data: null };
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Realtime snapshot contained an invalid cloud record.");
  }
  if (data.ownerId !== uid) throw new Error("Realtime snapshot ownership check failed.");

  if (type === "profile") {
    if (
      !Array.isArray(data.students) ||
      data.students.some((student) =>
        !student ||
        typeof student !== "object" ||
        Array.isArray(student) ||
        typeof student.id !== "string" ||
        !student.id
      )
    ) {
      throw new Error("Realtime learner profile is invalid.");
    }
    return {
      ...event,
      data: {
        activeStudentId: boundedString(data.activeStudentId, 120),
        globalLearningContext: parseJson(data.globalLearningContext, {}, "global learning context"),
        students: data.students.map((student) => ({
          ...student,
          learningProfile: {
            ...(student.learningProfile || {}),
            learning_history: parseJson(
              student.learningProfile?.learning_history,
              [],
              "student learning history"
            )
          },
          onboarding: parseJson(student.onboarding, {}, "student onboarding"),
          weeklyPlan: parseJson(student.weeklyPlan, null, "student weekly plan"),
          xpLog: parseJson(student.xpLog, [], "student XP history"),
          evidenceLog: parseJson(student.evidenceLog, [], "student evidence history")
        }))
      }
    };
  }
  if (type === "settings") return { ...event, data };
  if (type === "workspace") {
    const history = parseJson(data.assessment?.history, [], "assessment history");
    if (!Array.isArray(history)) throw new Error("Realtime assessment history is invalid.");
    return {
      ...event,
      data: {
        id: event.id,
        studentId: boundedString(data.studentId, 120),
        name: data.title,
        goal: data.description,
        systemContext: data.systemContext || "",
        level: data.level,
        color: data.color,
        totalUnits: data.totalUnits,
        completedUnits: data.completedUnits,
        unitLabel: data.unitLabel,
        assessment: {
          ...(data.assessment || {}),
          currentItem: parseJson(data.assessment?.currentItem, null, "active assessment item"),
          history
        },
        sourceFileName: data.sourceFileName || "",
        activeSessionId: data.activeSessionId || null
      }
    };
  }
  if (type === "concept") {
    if (data.workspaceId !== event.workspaceId) throw new Error("Realtime concept workspace mismatch.");
    return {
      ...event,
      data: {
        id: event.id,
        position: data.position,
        name: data.name,
        state: data.state,
        evidenceLevel: data.evidenceLevel,
        evidenceCount: data.evidenceCount,
        independentEvidenceCount: data.independentEvidenceCount,
        evidenceHistory: data.evidenceHistory,
        reviewSchedule: parseJson(data.reviewSchedule, {}, "concept review schedule")
      }
    };
  }
  if (type === "note") {
    if (data.workspaceId !== event.workspaceId) throw new Error("Realtime note workspace mismatch.");
    return {
      ...event,
      data: {
        id: event.id,
        position: data.position,
        title: data.title,
        content: data.content,
        authoritative: data.authoritative,
        date: data.date
      }
    };
  }
  if (type === "session") {
    if (data.workspaceId !== event.workspaceId) throw new Error("Realtime session workspace mismatch.");
    return {
      ...event,
      data: {
        id: event.id,
        name: data.name,
        modelContext: data.modelContext || {},
        summary: data.summary || "",
        messageCount: data.messageCount,
        updatedAt: data.updatedAt && typeof data.updatedAt.toDate === "function"
          ? data.updatedAt.toDate().toISOString()
          : data.updatedAt || ""
      }
    };
  }
  if (type === "message") {
    if (data.sessionId !== event.sessionId) throw new Error("Realtime message session mismatch.");
    const attachments = parseJson(data.attachmentContext, [], "message attachment context");
    return {
      ...event,
      data: {
        id: event.id,
        role: data.role,
        text: data.text,
        provider: data.provider || "",
        attachmentContext: Array.isArray(attachments)
          ? attachments.filter((item) => typeof item === "string").slice(0, 3)
          : [],
        position: data.position
      }
    };
  }
  throw new Error(`Unsupported realtime record type: ${type}`);
}

function realtimeCacheKey(uid, event) {
  if (event.type === "profile") return `profile:${uid}`;
  if (event.type === "settings") return `settings:${uid}`;
  if (event.type === "workspace") return `workspace:${uid}:${event.id}`;
  if (event.type === "concept" || event.type === "note") {
    const type = event.type === "concept" ? "concepts" : "notes";
    return `${type}:${uid}:${event.workspaceId}:${event.id}`;
  }
  if (event.type === "session") return `session:${uid}:${event.workspaceId}:${event.id}`;
  if (event.type === "message") {
    return `message:${uid}:${event.workspaceId}:${event.sessionId}:${event.id}`;
  }
  throw new Error(`Unsupported realtime record type: ${event.type}`);
}

function realtimeWriteSignature(event) {
  const data = event.storedData;
  if (event.type === "concept") {
    return {
      ownerId: data.ownerId,
      workspaceId: data.workspaceId,
      position: data.position,
      name: data.name,
      state: data.state,
      evidenceLevel: data.evidenceLevel,
      evidenceCount: data.evidenceCount,
      reviewSchedule: data.reviewSchedule || "{}"
    };
  }
  if (event.type === "note") {
    return {
      ownerId: data.ownerId,
      workspaceId: data.workspaceId,
      position: data.position,
      title: data.title,
      content: data.content,
      authoritative: data.authoritative,
      date: data.date
    };
  }
  if (event.type === "message") {
    return {
      ownerId: data.ownerId,
      sessionId: data.sessionId,
      role: data.role,
      text: data.text,
      provider: data.provider || "",
      attachmentContext: data.attachmentContext || "[]",
      position: data.position
    };
  }
  return data;
}

export { normalizeRealtimeChange, realtimeCacheKey, realtimeWriteSignature };
