import assert from "node:assert/strict";
import { test } from "node:test";
import { createRealtimeChangeBuffer } from "../auth/realtime-buffer.mjs";
import { applyRealtimeChange } from "../auth/realtime-state.mjs";

function createState() {
  const activeSession = {
    id: "session-a",
    messages: [{ id: "message-a", position: 0, text: "existing" }],
    loadedMessagesLength: 1,
    persistedMessagesLength: 1,
    messageCount: 1
  };
  const subject = {
    id: "workspace-a",
    activeSessionId: "session-a",
    activeSubjectId: "workspace-a",
    concepts: [{
      id: "concept-a",
      state: "MASTERED",
      evidenceLevel: 4,
      evidenceCount: 3,
      independentEvidenceCount: 2,
      evidenceHistory: [{ id: "evidence-a", result: "independent" }]
    }],
    notes: [],
    sessions: [activeSession],
    messages: activeSession.messages,
    assessment: {
      history: [{ id: "assessment-a", correct: true }]
    }
  };
  const student = {
    id: "student-a",
    name: "Learner",
    xp: 40,
    xpLog: [{ id: "award-a", amount: 40 }],
    evidenceLog: [{ id: "evidence-a", result: "independent" }],
    subjects: [subject],
    activeSubjectId: "workspace-a"
  };
  return {
    students: [student],
    activeStudentId: "student-a",
    subjects: student.subjects,
    activeSubjectId: "workspace-a",
    xp: 40,
    xpLog: student.xpLog,
    evidenceLog: student.evidenceLog
  };
}

test("realtime buffer retains snapshots while local edits are pending", () => {
  const buffer = createRealtimeChangeBuffer();
  const state = createState();
  state.students[0].subjects[0].concepts[0].name = "unsaved local edit";
  const remoteChange = {
    key: "concept:workspace-a::concept-a",
    type: "concept",
    workspaceId: "workspace-a",
    id: "concept-a",
    changeType: "upsert",
    data: {
      id: "concept-a",
      name: "newer cloud value",
      state: "MASTERED",
      evidenceLevel: 4,
      evidenceCount: 3,
      independentEvidenceCount: 2,
      evidenceHistory: [{ id: "evidence-a", result: "independent" }]
    }
  };
  let localEditsPending = true;

  buffer.enqueue(remoteChange);
  const blockedBatch = buffer.takeIf(() => !localEditsPending);
  assert.deepEqual(blockedBatch, []);
  assert.equal(buffer.size, 1);
  assert.equal(state.students[0].subjects[0].concepts[0].name, "unsaved local edit");

  localEditsPending = false;
  assert.deepEqual(buffer.takeIf(() => !localEditsPending), [remoteChange]);
  assert.equal(buffer.size, 0);
});

test("realtime buffer coalesces records and does not replace newer pending changes", () => {
  const buffer = createRealtimeChangeBuffer();
  const older = { key: "profile:::main", revision: "older" };
  const newer = { key: "profile:::main", revision: "newer" };

  buffer.enqueue(older);
  buffer.enqueue(newer);
  assert.deepEqual(buffer.takeIf(() => true), [newer]);

  buffer.requeue([older]);
  buffer.enqueue(newer);
  buffer.requeue([older]);
  assert.deepEqual(buffer.takeIf(() => true), [newer]);
});

test("snapshots preserve mastered state, XP, evidence, and unique assessment history", () => {
  const state = createState();
  const student = state.students[0];
  const subject = student.subjects[0];
  const result = applyRealtimeChange(state, {
    type: "concept",
    changeType: "upsert",
    workspaceId: "workspace-a",
    id: "concept-a",
    data: {
      id: "concept-a",
      name: "Remote concept name",
      state: "PRACTICING",
      evidenceLevel: 2,
      evidenceCount: 1,
      independentEvidenceCount: 0,
      evidenceHistory: [
        { id: "evidence-a", result: "independent" },
        { id: "evidence-b", result: "practice" }
      ]
    }
  });

  assert.equal(result.applied, true);
  assert.equal(subject.concepts[0].state, "MASTERED");
  assert.equal(subject.concepts[0].evidenceLevel, 4);
  assert.equal(subject.concepts[0].evidenceCount, 3);
  assert.equal(subject.concepts[0].independentEvidenceCount, 2);
  assert.deepEqual(subject.concepts[0].evidenceHistory.map((entry) => entry.id), [
    "evidence-a",
    "evidence-b"
  ]);

  applyRealtimeChange(state, {
    type: "profile",
    changeType: "upsert",
    data: {
      activeStudentId: "student-a",
      globalLearningContext: {},
      students: [{
        ...student,
        xp: 10,
        xpLog: [{ id: "award-a", amount: 40 }],
        evidenceLog: [
          { id: "evidence-a", result: "independent" },
          { id: "evidence-b", result: "practice" }
        ]
      }]
    }
  });

  assert.equal(state.students[0].xp, 40);
  assert.equal(state.students[0].xpLog.length, 1);
  assert.equal(state.students[0].evidenceLog.length, 2);
  assert.equal(state.xp, 40);

  const updatedWorkspace = {
    ...subject,
    assessment: {
      history: [
        { id: "assessment-a", correct: true },
        { id: "assessment-b", correct: false }
      ]
    }
  };
  applyRealtimeChange(state, {
    type: "workspace",
    changeType: "upsert",
    id: "workspace-a",
    data: { ...updatedWorkspace, studentId: "student-a" }
  });
  assert.deepEqual(
    state.students[0].subjects[0].assessment.history.map((entry) => entry.id),
    ["assessment-a", "assessment-b"]
  );
});

test("duplicate message snapshots do not duplicate records or award XP", () => {
  const state = createState();
  const event = {
    type: "message",
    changeType: "upsert",
    workspaceId: "workspace-a",
    sessionId: "session-a",
    id: "message-b",
    data: { id: "message-b", position: 1, text: "remote answer" }
  };

  applyRealtimeChange(state, event);
  applyRealtimeChange(state, event);

  const session = state.students[0].subjects[0].sessions[0];
  assert.equal(session.messages.length, 2);
  assert.equal(session.messages.filter((message) => message.id === "message-b").length, 1);
  assert.equal(state.students[0].xp, 40);
});

test("deleted workspaces are not recreated by later child snapshots", () => {
  const state = createState();
  const deleted = applyRealtimeChange(state, {
    type: "workspace",
    changeType: "removed",
    id: "workspace-a"
  });
  const lateChild = applyRealtimeChange(state, {
    type: "concept",
    changeType: "upsert",
    workspaceId: "workspace-a",
    id: "concept-a",
    data: { id: "concept-a", name: "stale snapshot", state: "DEVELOPING" }
  });

  assert.equal(deleted.deletedWorkspaceId, "workspace-a");
  assert.equal(lateChild.applied, false);
  assert.equal(state.students[0].subjects.length, 0);
});

test("initially absent documents do not advance or clear revision baselines", () => {
  const result = applyRealtimeChange(createState(), {
    type: "profile",
    changeType: "removed",
    initial: true,
    id: "main",
    data: null
  });

  assert.equal(result.applied, true);
  assert.equal(result.changed, false);
  assert.equal(result.acceptRevision, false);
});
