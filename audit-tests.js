const results = document.getElementById("results");

let activeBatch = null;

async function test(name, run) {
  const item = document.createElement("li");
  const record = { name, passed: false };
  if (activeBatch) item.dataset.batchId = activeBatch.id;
  try {
    const result = await run();
    if (!result) throw new Error("Assertion failed");
    record.passed = true;
    item.className = "pass";
    item.textContent = `PASS: ${name}`;
  } catch (error) {
    item.className = "fail";
    item.textContent = `FAIL: ${name} - ${error.message}`;
  }
  results.appendChild(item);
  if (activeBatch) activeBatch.results.push(record);
  return record.passed;
}

async function runBatch(app, batchId) {
  const batch = { id: batchId, results: [] };
  const previousBatch = activeBatch;
  activeBatch = batch;
  try {
  await test("Test mode is enabled", () => app.eval("AURALEARN_TEST_MODE === true"));
  await test("Test-only fixture is used", () => app.eval(`
    state.studentName === "Test Student" &&
    state.subjects[0].name === "Test Subject" &&
    state.subjects[0].messages[0].provider === "AuraLearn Test Fixture" &&
    state.subjects[0].messages[0].text.includes("fictional test data")
  `));
  await test("Application storage is an isolated in-memory fixture", () => app.eval(`
    (() => {
      const marker = "__audit_storage_probe__";
      try {
        appStorage.setItem(marker, "fixture-only");
        const isolated = appStorage !== undefined &&
          appStorage.getItem(marker) === "fixture-only";
        appStorage.removeItem(marker);
        return isolated;
      } catch (_) {
        return false;
      }
    })()
  `));
  await test("Production localStorage is blocked before application scripts run", () => app.eval(`
    __AURALEARN_AUDIT_ISOLATION__.localStorageBlocked === true &&
    __AURALEARN_AUDIT_ISOLATION__.localStorageAccessAttempts === 0
  `));
  await test("IndexedDB uses a dedicated test namespace", () =>
    app.eval("MATERIAL_DB_NAME === 'auralearn-v34-course-materials-test'")
  );
  await test("IndexedDB isolation permits only test-database cleanup", () => app.eval(`
    __AURALEARN_AUDIT_ISOLATION__.indexedDbAccesses.every((access) =>
      ["open", "delete"].includes(access.operation) &&
      access.name === "auralearn-v34-course-materials-test"
    )
  `));
  await test("Firebase and Firestore network access is blocked in the test document", () => app.eval(`
    (() => {
      const policy = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
      const content = policy && policy.content || "";
      return content.includes("connect-src 'none'") &&
        content.includes("script-src 'self'") &&
        __AURALEARN_AUDIT_ISOLATION__.networkAttempts.length === 0 &&
        __AURALEARN_AUDIT_ISOLATION__.policyViolations.length === 0 &&
        typeof window.firebaseApp === "undefined" &&
        typeof window.auralearnData === "undefined";
    })()
  `));
  await test("Cloud saving is inert in test mode", () => app.eval(`
    (() => {
      const oldData = window.auralearnData;
      const oldAuth = window.auralearnAuth;
      let writes = 0;
      window.auralearnData = { saveStudentData: () => { writes += 1; } };
      window.auralearnAuth = { uid: "audit-fixture-user" };
      try {
        const result = window.auralearnQueueCloudSave();
        return result === undefined && writes === 0;
      } finally {
        if (oldData === undefined) delete window.auralearnData;
        else window.auralearnData = oldData;
        if (oldAuth === undefined) delete window.auralearnAuth;
        else window.auralearnAuth = oldAuth;
      }
    })()
  `));
  await test("External AI providers are blocked in test mode", async () => app.eval(`
    (async () => {
      const previousProvider = state.provider;
      state.provider = "openai";
      try {
        await callAI("fictional audit prompt");
        return false;
      } catch (error) {
        return error.message === "External AI providers are disabled in AuraLearn test mode." &&
          __AURALEARN_AUDIT_ISOLATION__.networkAttempts.length === 0;
      } finally {
        state.provider = previousProvider;
      }
    })()
  `));
  await test("Chat attachment state is initialized", () =>
    app.eval("typeof chatAttachments !== 'undefined'")
  );
  await test("Course cards expose session and course actions", () => app.eval(`
    (() => {
      const menu = document.querySelector("[data-course-menu]");
      if (!menu) return false;
      menu.click();
      const panel = document.querySelector("[data-course-menu-panel]");
      return panel && !panel.hidden &&
        typeof startNewSession === "function" &&
        typeof deleteCourse === "function" &&
        typeof shareCourse === "function";
    })()
  `));
  await test("Mobile sidebar closes from its close button and dashboard links", () => app.eval(`
    (() => {
      const sidebar = document.getElementById("sidebar");
      const toggle = document.getElementById("toggleSidebarBtn");
      const closed = () =>
        !sidebar.classList.contains("open") &&
        sidebar.getAttribute("aria-hidden") === "true" &&
        toggle.getAttribute("aria-expanded") === "false" &&
        !document.querySelector(".sidebar-backdrop").classList.contains("open");
      toggle.click();
      document.getElementById("closeSidebarBtn").click();
      const closeButtonWorks = closed();
      toggle.click();
      document.querySelector(".sidebar-backdrop").click();
      const backdropWorks = closed();
      toggle.click();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      const escapeWorks = closed();
      toggle.click();
      document.querySelector('[data-view="overview"]').click();
      const overviewCloses = closed();
      toggle.click();
      document.querySelector('[data-view="progress"]').click();
      return closeButtonWorks && backdropWorks && escapeWorks && overviewCloses && closed();
    })()
  `));
  await test("Mobile sidebar closes before opening profile and settings", () => app.eval(`
    (() => {
      const sidebar = document.getElementById("sidebar");
      const toggle = document.getElementById("toggleSidebarBtn");
      const isClosed = () => !sidebar.classList.contains("open");
      toggle.click();
      document.getElementById("manageStudentsBtn").click();
      const profileCloses = isClosed() && document.getElementById("studentModal").classList.contains("open");
      document.getElementById("closeStudentModalBtn").click();
      toggle.click();
      document.getElementById("openApiSettingsBtn").click();
      const settingsCloses = isClosed() && document.getElementById("apiSettingsModal").classList.contains("open");
      document.getElementById("closeApiModalBtn").click();
      return profileCloses && settingsCloses;
    })()
  `));
  await test("Progress marker parser rejects malformed JSON", () =>
    app.extractProgressProposal("<AURA_PROGRESS>{bad}</AURA_PROGRESS>").invalid
  );
  await test("Progress marker parser accepts a valid proposal", () => {
    const parsed = app.extractProgressProposal(
      "Work shown.<AURA_PROGRESS>{\"concept\":\"binary search\",\"state\":\"MASTERED\",\"evidenceLevel\":3,\"independentEvidence\":true,\"evidence\":\"explained the midpoint step\",\"reason\":\"distinct independent work\",\"adaptiveLevel\":\"proficient\"}</AURA_PROGRESS>"
    );
    return !parsed.invalid && parsed.proposal.state === "MASTERED";
  });
  await test("Repeated evidence is rejected", () => app.eval(`
    (() => {
      const subj = getActiveSubject();
      subj.evidenceLog = [];
      const proposal = () => ({
        concept: "audit evidence",
        state: "MASTERED",
        evidenceLevel: 3,
        independentEvidence: true,
        evidence: "same answer",
        reason: "same evidence",
        adaptiveLevel: "proficient"
      });
      const first = applyProgressProposal(subj, proposal(), "audit-turn-1", "I used the same midpoint answer.", null);
      const duplicate = applyProgressProposal(subj, proposal(), "audit-turn-2", "I used the same midpoint answer.", null);
      return first && !duplicate;
    })()
  `));
  await test("Distinct independent evidence is required for mastery", () => app.eval(`
    (() => {
      const subj = getActiveSubject();
      state.evidenceLog = [];
      subj.concepts = subj.concepts.filter((c) => c.name !== "audit mastery");
      const first = applyProgressProposal(subj, {
        concept: "audit mastery", state: "MASTERED", evidenceLevel: 3,
        independentEvidence: true, evidence: "first", reason: "first", adaptiveLevel: "proficient"
      }, "audit-master-1", "I divided the sorted array in half.", null);
      const second = applyProgressProposal(subj, {
        concept: "audit mastery", state: "MASTERED", evidenceLevel: 4,
        independentEvidence: true, evidence: "second", reason: "second", adaptiveLevel: "advanced"
      }, "audit-master-2", "I applied binary search to a new list.", null);
      const concept = subj.concepts.find((c) => c.name === "audit mastery");
      return first && second && concept && concept.state === "MASTERED";
    })()
  `));
  await test("Summative attempts cannot be independent evidence", () => app.eval(`
    (() => {
      const subj = getActiveSubject();
      const result = applyProgressProposal(subj, {
        concept: "summative lock", state: "MASTERED", evidenceLevel: 4,
        independentEvidence: true, evidence: "summative answer", reason: "test", adaptiveLevel: "advanced"
      }, "audit-summative-1", "I answered the summative question.", {status:"active", type:"summative"});
      const record = state.evidenceLog[state.evidenceLog.length - 1];
      return result && record && record.independent === false;
    })()
  `));
  await test("Stored XP cannot be negative", () => app.eval(`
    (() => { state.xp = -50; normalizeStoredState(); return state.xp >= 0; })()
  `));
  await test("Seed learning profile is subject-neutral and caps learning_history at 5", () => app.eval(`
    (() => {
      const seed = createSeedLearningProfile();
      let updated = seed;
      for (let i = 1; i <= 7; i += 1) {
        updated = appendLearningHistoryEntry(updated, "Session takeaway " + i);
      }
      return (
        typeof seed.academic_background === "string" &&
        !/Computer Engineering|engineer|coding|hardware|electronics/i.test(seed.academic_background) &&
        typeof seed.cognitive_style === "string" &&
        typeof seed.explanation_preferences === "string" &&
        updated.learning_history.length === 5 &&
        updated.learning_history[0] === "Session takeaway 3" &&
        updated.learning_history[4] === "Session takeaway 7"
      );
    })()
  `));
  await test("Dynamic Gemini system_instruction routes tutor, verify, plan, assess, and summarize concisely", async () => {
    const ok = await app.eval(`
      (async () => {
        state.learningProfile = createSeedLearningProfile();
        const tutorPrompt = await buildSystemPrompt("tutor");
        const verifyPrompt = await buildSystemPrompt("verify");
        const planPrompt = await buildSystemPrompt("plan");
        const assessPrompt = await buildSystemPrompt("assess");
        const summarizeConfig = buildTaskConfig({ taskType: "summarize" });
        const payload = buildGeminiGenerateContentPayload({
          systemInstructionText: tutorPrompt,
          contents: [{ role: "user", parts: [{ text: "Explain pointers" }] }]
        });
        const injected = payload?.systemInstruction?.parts?.[0]?.text || "";
        return (
          injected.includes("LEARNER PROFILE:") &&
          injected.includes("Learner interested in building") &&
          injected.includes("Friendly and direct") &&
          injected.includes("History (") &&
          verifyPrompt.includes("Reasoning and Logic Reviewer") &&
          !verifyPrompt.includes("LEARNER PROFILE:") &&
          planPrompt.includes("Smart Weekly Planner") &&
          assessPrompt.includes("Assessment & Objective Evaluator") &&
          summarizeConfig.generationConfig.maxOutputTokens === 120
        );
      })()
    `);
    return ok;
  });
  await test("v3.4 Knowledge transitions prevent single-mistake mastery downgrade and compute spaced schedule", () => app.eval(`
    (() => {
      const slip = transitionConceptState({
        currentState: "MASTERED",
        currentEvidenceLevel: 4,
        independentCount: 2,
        proposedState: "DEVELOPING",
        proposedEvidenceLevel: 1,
        isolatedMistake: true
      });
      const plan = buildWeeklyPlanProposal({ onboarding: { weeklyCommittedHours: 30, sleepHoursPerDay: 8 } });
      const snap = buildLearningSnapshot({ studentName: state.studentName, subject: getActiveSubject(), profile: state.learningProfile });
      return (
        slip.state === "MASTERED" &&
        slip.reviewFlag === true &&
        plan.status === "proposal" &&
        plan.pushNotificationsGuaranteed === false &&
        snap.includes("AURALEARN V3.4 LEARNING SNAPSHOT")
      );
    })()
  `));
  await test("End-of-session memory updater summarizes and appends without exceeding 5 entries", async () => {
    const ok = await app.eval(`
      (async () => {
        const subj = getActiveSubject();
        state.learningProfile = createEmptyLearningProfile();
        activeStudent.learningProfile = state.learningProfile;
        subj.messages.push({ role: "user", text: "Explain MOSFET gate threshold voltage with an engineering analogy." });
        subj.messages.push({ role: "ai", provider: "Gemini", text: "Think of Vgs(th) like a spring-loaded valve." });
        const summary = await concludeStudySession({ subject: subj, student: activeStudent, reason: "audit", quiet: true });
        return (
          typeof summary === "string" &&
          summary.length > 0 &&
          activeStudent.learningProfile.learning_history.length === 1 &&
          activeStudent.learningProfile.learning_history[0] === summary
        );
      })()
    `);
    return ok;
  });
  await test("Session limit is checked before summarizing the active session", () => app.eval(`
    (async () => {
      const subject = getActiveSubject();
      const original = {
        sessions: subject.sessions,
        messages: subject.messages,
        lastSummarizedMessageCount: subject.lastSummarizedMessageCount,
        studentProfile: activeStudent.learningProfile,
        stateProfile: state.learningProfile,
        alert: window.alert
      };
      subject.sessions = Array.from({ length: 20 }, (_, index) => ({ id: \`limit-\${index}\`, messages: [] }));
      subject.messages = [{ role: "user", text: "Unsummarized test turn" }];
      subject.lastSummarizedMessageCount = 0;
      window.alert = () => {};
      try {
        await startNewSession();
        return subject.messages.length === 1 &&
          subject.lastSummarizedMessageCount === 0 &&
          subject.sessions.length === 20;
      } finally {
        subject.sessions = original.sessions;
        subject.messages = original.messages;
        subject.lastSummarizedMessageCount = original.lastSummarizedMessageCount;
        activeStudent.learningProfile = original.studentProfile;
        state.learningProfile = original.stateProfile;
        window.alert = original.alert;
      }
    })()
  `));
  await test("Unexpected exception is contained", () => {
    try {
      app.eval("throw new Error('intentional isolation failure test')");
      return false;
    } catch (error) {
      return error instanceof Error ||
        String(error && error.message || error).includes("intentional isolation failure test");
    }
  });
  await test("Test fixture state can be cleaned without reload", () =>
    app.cleanupTestEnvironment().then(() => app.eval(`
      state.studentName === "Test Student" &&
      state.subjects[0].name === "Test Subject" &&
      state.xp === 0 &&
      state.evidenceLog.length === 0 &&
      getActiveAssessment().status === "idle"
    `))
  );
  await test("Deleting a course without an attachment uses the isolated IndexedDB", async () =>
    app.eval(`
      (async () => {
        const subject = getActiveSubject();
        const previousConfirm = window.confirm;
        const previousAlert = window.alert;
        const alerts = [];
        window.confirm = () => true;
        window.alert = (message) => alerts.push(String(message));
        try {
          const attachment = await getCourseFile(activeStudent.id, subject.id);
          if (attachment) return false;
          await deleteCourse(subject.id);
          const accesses = __AURALEARN_AUDIT_ISOLATION__.indexedDbAccesses;
          return (
            !state.subjects.some((entry) => entry.id === subject.id) &&
            alerts.length === 0 &&
            accesses.some((access) =>
              access.operation === "open" &&
              access.name === "auralearn-v34-course-materials-test"
            ) &&
            accesses.every((access) =>
              ["open", "delete"].includes(access.operation) &&
              access.name === "auralearn-v34-course-materials-test"
            )
          );
        } finally {
          window.confirm = previousConfirm;
          window.alert = previousAlert;
        }
      })()
    `)
  );
  } finally {
    activeBatch = previousBatch;
  }
  return batch.results;
}

async function snapshotFixtureState(app) {
  const serialized = await app.eval(`JSON.stringify({
    conversations: state.subjects.map((subject) => ({
      id: subject.id,
      messages: subject.messages
    })),
    xp: { total: state.xp, log: state.xpLog },
    mastery: {
      evidence: state.evidenceLog,
      concepts: state.subjects.map((subject) => ({ id: subject.id, concepts: subject.concepts }))
    },
    assessmentHistory: state.subjects.map((subject) => ({
      id: subject.id,
      history: getActiveAssessment(subject).history
    }))
  })`);
  return JSON.parse(serialized);
}

async function restoreFixtureState(app, snapshot) {
  const fixture = JSON.stringify(snapshot);
  return app.eval(`(() => {
    const fixture = ${fixture};
    fixture.conversations.forEach((saved) => {
      const subject = state.subjects.find((entry) => entry.id === saved.id);
      if (subject) subject.messages = saved.messages;
    });
    fixture.mastery.concepts.forEach((saved) => {
      const subject = state.subjects.find((entry) => entry.id === saved.id);
      if (subject) subject.concepts = saved.concepts;
    });
    fixture.assessmentHistory.forEach((saved) => {
      const subject = state.subjects.find((entry) => entry.id === saved.id);
      if (subject) getActiveAssessment(subject).history = saved.history;
    });
    state.xp = fixture.xp.total;
    state.xpLog = fixture.xp.log;
    state.evidenceLog = fixture.mastery.evidence;
    if (activeStudent) {
      activeStudent.xp = fixture.xp.total;
      activeStudent.xpLog = fixture.xp.log;
      activeStudent.evidenceLog = fixture.mastery.evidence;
    }
    if (typeof renderAll === "function") renderAll();
    return true;
  })()`);
}

async function executeBatch(app, id, baseline) {
  const batch = { id, results: [] };
  try {
    try {
      batch.results.push(...await runBatch(app, id));
    } catch (error) {
      activeBatch = batch;
      await test("Selected audit tests completed", () => {
        throw error;
      });
    }
  } finally {
    activeBatch = batch;
    await test("Test fixture cleanup succeeds", async () => {
      if (app.AURALEARN_TEST_MODE !== true ||
          typeof app.cleanupTestEnvironment !== "function") {
        throw new Error("Isolated test cleanup is unavailable.");
      }
      try {
        await app.cleanupTestEnvironment();
      } finally {
        if (baseline) await restoreFixtureState(app, baseline);
      }
      return true;
    });
    activeBatch = null;
  }

  activeBatch = batch;
  for (const section of ["conversations", "xp", "mastery", "assessmentHistory"]) {
    const labels = {
      conversations: "Conversations remained unchanged",
      xp: "XP remained unchanged",
      mastery: "Mastery records remained unchanged",
      assessmentHistory: "Assessment history remained unchanged"
    };
    await test(labels[section], async () => {
      if (!baseline) return false;
      const current = await snapshotFixtureState(app);
      if (JSON.stringify(current[section]) !== JSON.stringify(baseline[section])) {
        throw new Error(`Fixture mismatch after cleanup (${section}).`);
      }
      return true;
    });
  }
  await test("Production storage and cloud remained inaccessible", () => app.eval(`
    (() => {
      const isolation = __AURALEARN_AUDIT_ISOLATION__;
      return isolation.localStorageAccessAttempts === 0 &&
        isolation.indexedDbAccesses.every((access) =>
          ["open", "delete"].includes(access.operation) &&
          access.name === "auralearn-v34-course-materials-test"
        ) &&
        isolation.networkAttempts.length === 0 &&
        isolation.policyViolations.length === 0;
    })()
  `));
  activeBatch = null;
  return batch.results;
}

async function runTests(frame) {
  const app = frame.contentWindow;
  let baseline = null;
  try {
    baseline = await snapshotFixtureState(app);
  } catch (error) {
    await test("Fictional fixture baseline is available", () => {
      throw error;
    });
  }

  const firstResults = await executeBatch(app, "audit-run-1", baseline);
  const secondResults = await executeBatch(app, "audit-run-2", baseline);
  const summaryBatch = { id: "audit-summary", results: [] };
  activeBatch = summaryBatch;
  await test("Repeated execution runs every selected test and every new result passes", () =>
    firstResults.length > 0 &&
    secondResults.length === firstResults.length &&
    secondResults.every((result, index) =>
      result.passed && result.name === firstResults[index].name
    )
  );
  activeBatch = null;
}

const frame = document.getElementById("app");

let auditStarted = false;
function runTestsWhenReady() {
  const startedAt = Date.now();
  function waitForApp() {
    if (auditStarted) return;
    const app = frame.contentWindow;
    const appDocument = frame.contentDocument;
    if (
      appDocument &&
      appDocument.readyState === "complete" &&
      app.AURALEARN_TEST_MODE === true &&
      typeof app.cleanupTestEnvironment === "function" &&
      typeof app.auralearnQueueCloudSave === "function"
    ) {
      auditStarted = true;
      runTests(frame);
      return;
    }
    if (Date.now() - startedAt >= 20000) {
      auditStarted = true;
      test("Isolated audit app initialized", () => {
        throw new Error(
          app.__AURALEARN_AUDIT_APP_ERROR__ ||
          "The test-mode app did not initialize before the timeout."
        );
      });
      return;
    }
    window.setTimeout(waitForApp, 50);
  }
  waitForApp();
}

runTestsWhenReady();
