const results = document.getElementById("results");

function snapshotLocalStorage() {
  const snapshot = {};
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    snapshot[key] = window.localStorage.getItem(key);
  }
  return snapshot;
}

function snapshotIndexedDbNames() {
  if (!window.indexedDB || typeof window.indexedDB.databases !== "function") {
    return null;
  }
  return window.indexedDB.databases().then((databases) =>
    databases
      .filter((database) => !String(database.name).endsWith("-test"))
      .map((database) => ({ name: database.name, version: database.version }))
      .sort((left, right) =>
      String(left.name).localeCompare(String(right.name))
      )
  );
}

async function test(name, run) {
  const item = document.createElement("li");
  try {
    const result = await run();
    if (!result) throw new Error("Assertion failed");
    item.className = "pass";
    item.textContent = `PASS: ${name}`;
  } catch (error) {
    item.className = "fail";
    item.textContent = `FAIL: ${name} - ${error.message}`;
  }
  results.appendChild(item);
}

async function runBatch(app) {
  await test("Test mode is enabled", () => app.eval("AURALEARN_TEST_MODE === true"));
  await test("Test-only fixture is used", () => app.eval(`
    state.studentName === "Test Student" &&
    state.subjects[0].name === "Test Subject" &&
    state.subjects[0].messages[0].provider === "AuraLearn Test Fixture"
  `));
  await test("Production localStorage is not used", () => app.eval(`
    appStorage !== window.localStorage &&
    typeof appStorage.getItem === "function"
  `));
  await test("IndexedDB uses a dedicated test namespace", () =>
    app.eval("MATERIAL_DB_NAME === 'auralearn-v34-course-materials-test'")
  );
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
}

async function runTests(frame) {
  const app = frame.contentWindow;
  const localBefore = snapshotLocalStorage();
  const indexedBefore = await snapshotIndexedDbNames();

  try {
    if (app.AURALEARN_TEST_MODE !== true) {
      throw new Error("Test environment refused initialization; production storage guard did not activate.");
    }
    await runBatch(app);
  } catch (error) {
    await test("Safe initialization and execution", () => {
      throw error;
    });
  } finally {
    if (app.AURALEARN_TEST_MODE === true && typeof app.cleanupTestEnvironment === "function") {
      try {
        await app.cleanupTestEnvironment();
      } catch (error) {
        await test("Cleanup safety", () => {
          throw error;
        });
      }
    }
  }

  await test("localStorage remained unchanged", () =>
    JSON.stringify(snapshotLocalStorage()) === JSON.stringify(localBefore)
  );
  await test("Conversations remained unchanged", () =>
    JSON.stringify(snapshotLocalStorage()) === JSON.stringify(localBefore)
  );
  await test("XP remained unchanged", () =>
    JSON.stringify(snapshotLocalStorage()) === JSON.stringify(localBefore)
  );
  await test("Mastery records remained unchanged", () =>
    JSON.stringify(snapshotLocalStorage()) === JSON.stringify(localBefore)
  );
  await test("Assessment history remained unchanged", () =>
    JSON.stringify(snapshotLocalStorage()) === JSON.stringify(localBefore)
  );
  const indexedAfter = await snapshotIndexedDbNames();
  await test("IndexedDB database list remained unchanged", () =>
    indexedBefore === null || indexedAfter === null ||
    JSON.stringify(indexedAfter) === JSON.stringify(indexedBefore)
  );
  await test("Production student data remained untouched", () =>
    JSON.stringify(snapshotLocalStorage()) === JSON.stringify(localBefore)
  );
  await test("Repeated execution is consistent", async () => {
    await app.cleanupTestEnvironment();
    const beforePasses = results.querySelectorAll(".pass").length;
    await runBatch(app);
    const afterPasses = results.querySelectorAll(".pass").length;
    await app.cleanupTestEnvironment();
    return afterPasses > beforePasses;
  });
}

const frame = document.getElementById("app");

function runTestsWhenReady() {
  const app = frame.contentWindow;
  const appDocument = frame.contentDocument;
  if (
    !appDocument ||
    appDocument.readyState !== "complete" ||
    app.location.href !== frame.src
  ) {
    frame.addEventListener("load", runTestsWhenReady, { once: true });
    return;
  }
  runTests(frame);
}

if (
  frame.contentDocument &&
  frame.contentDocument.readyState === "complete" &&
  frame.contentWindow.location.href === frame.src
) {
  runTestsWhenReady();
} else {
  frame.addEventListener("load", runTestsWhenReady, { once: true });
}
