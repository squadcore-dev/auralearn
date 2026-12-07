import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  MAX_LEARNING_HISTORY_ENTRIES,
  TASK_MODES,
  DEFAULT_GENERAL_SEED_PROFILE,
  createEmptyLearningProfile,
  createSeedLearningProfile,
  isLegacyEngineeringSeedProfile,
  normalizeLearningProfile,
  isNearDuplicateHistoryEntry,
  appendLearningHistoryEntry,
  formatLearningProfileSection,
  routeTask,
  buildTaskConfig,
  buildGeminiGenerateContentPayload,
  buildLocalSessionSummary,
  generateSessionMemorySummary
} = require("../learning-profile1.js");

const {
  AURALEARN_VERSION,
  KNOWLEDGE_STATES,
  OBJECTIVE_STATUSES,
  SPACED_INTERVALS_DAYS,
  containsSensitivePersonalInfo,
  sanitizePrivacyText,
  normalizeOnboardingContext,
  calculateUsableStudyHours,
  buildWeeklyPlanProposal,
  validateEvidenceLevel,
  transitionConceptState,
  computeNextReviewSchedule,
  evaluateObjectives,
  awardSessionXp,
  buildLearningSnapshot
} = require("../auralearn-v34-engine.js");

assert.equal(AURALEARN_VERSION, "3.4");
assert.equal(MAX_LEARNING_HISTORY_ENTRIES, 5);
assert.deepEqual(TASK_MODES, ["tutor", "verify", "plan", "assess", "summarize"]);
assert.deepEqual(KNOWLEDGE_STATES, ["UNKNOWN", "DEVELOPING", "PRACTICING", "MASTERED", "REQUIRES REVIEW"]);
assert.deepEqual(OBJECTIVE_STATUSES, ["ACHIEVED", "PARTIALLY ACHIEVED", "NOT ACHIEVED", "INCONCLUSIVE"]);
assert.deepEqual(SPACED_INTERVALS_DAYS, [1, 3, 7, 14, 30]);

const seed = createSeedLearningProfile();
assert.ok(!/Computer Engineering|engineer|coding|hardware|electronics/i.test(seed.academic_background));
assert.ok(seed.cognitive_style.includes("examples"));
assert.ok(seed.explanation_preferences.includes("plain language"));
assert.equal(seed.learning_history.length, DEFAULT_GENERAL_SEED_PROFILE.learning_history.length);

// Mutating seed clone must not mutate frozen constant
seed.learning_history.push("Extra temporary topic");
assert.equal(DEFAULT_GENERAL_SEED_PROFILE.learning_history.length, 3);

// Rolling 5-entry cap + near-duplicate deduplication
assert.ok(
  isNearDuplicateHistoryEntry(
    "Studied pointer arithmetic and memory alignment in C.",
    "studied pointer arithmetic & memory alignment in c"
  )
);

let profile = createEmptyLearningProfile();
for (let i = 1; i <= 7; i += 1) {
  profile = appendLearningHistoryEntry(profile, `Topic ${i} mastered`);
}
profile = appendLearningHistoryEntry(profile, "Topic 4 mastered!");
assert.equal(profile.learning_history.length, 5);
assert.deepEqual(profile.learning_history, [
  "Topic 3 mastered",
  "Topic 5 mastered",
  "Topic 6 mastered",
  "Topic 7 mastered",
  "Topic 4 mastered!"
]);

// Normalization preserves explicit empty fields unless fallbackToSeed is set
const normalizedFallback = normalizeLearningProfile(null, { fallbackToSeed: true });
assert.equal(normalizedFallback.academic_background, DEFAULT_GENERAL_SEED_PROFILE.academic_background);

const legacyProfileCandidate = {
  academic_background: "Computer Engineering & Informatics student",
  cognitive_style: "Practical, systems-oriented thinker",
  explanation_preferences: "Arabic explanations with English/French technical terms",
  learning_history: ["Needs reinforcement on pointer arithmetic"]
};
assert.equal(isLegacyEngineeringSeedProfile(legacyProfileCandidate), true);
const migratedProfile = normalizeLearningProfile(legacyProfileCandidate);
assert.equal(isLegacyEngineeringSeedProfile(migratedProfile), false);
assert.equal(migratedProfile.academic_background, DEFAULT_GENERAL_SEED_PROFILE.academic_background);

const normalizedExplicit = normalizeLearningProfile({
  academic_background: "  High school physics  ",
  cognitive_style: "Visual",
  explanation_preferences: "Step by step",
  learning_history: ["A", "A", "B", "C", "D", "E", "F"]
});
assert.equal(normalizedExplicit.academic_background, "High school physics");
assert.deepEqual(normalizedExplicit.learning_history, ["B", "C", "D", "E", "F"]);

// Privacy protection: passwords, API keys, and exact street addresses are blocked
assert.equal(containsSensitivePersonalInfo("password: mysecret"), true);
assert.equal(containsSensitivePersonalInfo("123 Main Street Apt 4B"), true);
assert.equal(sanitizePrivacyText("123 Main Street Apt 4B"), "");
assert.equal(sanitizePrivacyText("Lebanon"), "Lebanon");

// Token budget check: formatted persona + 5 entries stays concise (< ~250 tokens / <= 950 chars)
const fullFiveHistoryProfile = {
  ...createSeedLearningProfile(),
  learning_history: [
    "Mastered Ohm's law and voltage dividers in DC circuits.",
    "Implemented GPIO pull-up/pull-down debouncing on STM32.",
    "Built async REST API handlers in Node.js with error handling.",
    "Practicing C pointer arithmetic and struct alignment rules.",
    "Reviewed SPI clock polarity (CPOL) and phase (CPHA) timing."
  ]
};
const personaSection = formatLearningProfileSection(fullFiveHistoryProfile);
assert.ok(personaSection.length <= 950, `Expected <= 950 chars, got ${personaSection.length}`);
assert.ok(personaSection.includes("LEARNER PROFILE:"));
assert.ok(personaSection.includes("History (5/5):"));

// v3.4 Knowledge state transitions & Proof of Learning
assert.equal(validateEvidenceLevel(4, { assisted: true }), 2);
assert.equal(validateEvidenceLevel(4, { isSummative: true }), 2);
assert.equal(validateEvidenceLevel(4, { assisted: false }), 4);

const singleIndependent = transitionConceptState({
  currentState: "DEVELOPING",
  currentEvidenceLevel: 1,
  independentCount: 1,
  proposedState: "MASTERED",
  proposedEvidenceLevel: 3,
  assisted: false
});
assert.equal(singleIndependent.state, "PRACTICING");

const secondIndependent = transitionConceptState({
  currentState: "PRACTICING",
  currentEvidenceLevel: 3,
  independentCount: 2,
  proposedState: "MASTERED",
  proposedEvidenceLevel: 4,
  assisted: false
});
assert.equal(secondIndependent.state, "MASTERED");

// Isolated mistake does not immediately downgrade MASTERED
const isolatedSlip = transitionConceptState({
  currentState: "MASTERED",
  currentEvidenceLevel: 4,
  independentCount: 2,
  proposedState: "DEVELOPING",
  proposedEvidenceLevel: 2,
  isolatedMistake: true
});
assert.equal(isolatedSlip.state, "MASTERED");
assert.equal(isolatedSlip.reviewFlag, true);
assert.equal(isolatedSlip.downgraded, false);

// Confirmed regression transitions MASTERED -> REQUIRES REVIEW
const confirmedDrop = transitionConceptState({
  currentState: "MASTERED",
  currentEvidenceLevel: 4,
  independentCount: 2,
  proposedState: "DEVELOPING",
  proposedEvidenceLevel: 1,
  confirmedRegression: true
});
assert.equal(confirmedDrop.state, "REQUIRES REVIEW");
assert.equal(confirmedDrop.downgraded, true);

// Smart Weekly Planner & Spaced Repetition
const onboarding = normalizeOnboardingContext({
  age: 20,
  country: "Lebanon",
  weeklyCommittedHours: 35,
  sleepHoursPerDay: 8,
  commuteKmOneWay: 12,
  commuteTripsPerWeek: 5,
  transportation: "transit"
});
const capacity = calculateUsableStudyHours(onboarding);
assert.equal(capacity.commuteHours, 5); // (24km / 24kmh) * 5 trips = 5h
assert.equal(capacity.usableStudyHours, 65); // 168 - 56 - 35 - 5 - 7 = 65
assert.equal(capacity.overbooked, false);

const overbookedCapacity = calculateUsableStudyHours({ weeklyCommittedHours: 120, sleepHoursPerDay: 8 });
assert.equal(overbookedCapacity.usableStudyHours, 0);
assert.equal(overbookedCapacity.overbooked, true);

const proposalPlan = buildWeeklyPlanProposal({
  onboarding,
  subjects: [
    { id: "s1", name: "Digital Logic", concepts: [{ name: "Flip-flops", state: "DEVELOPING" }] },
    { id: "s2", name: "Data Structures", concepts: [{ name: "Trees", state: "MASTERED" }] }
  ]
});
assert.equal(proposalPlan.status, "proposal");
assert.equal(proposalPlan.accepted, false);
assert.equal(proposalPlan.isScheduleProposalOnly, true);
assert.equal(proposalPlan.pushNotificationsGuaranteed, false);
assert.ok(proposalPlan.plannedHours <= proposalPlan.usableStudyHours);

const reviewExtended = computeNextReviewSchedule({ intervalIndex: 0, outcome: "confident", assisted: false });
assert.equal(reviewExtended.intervalDays, 3);
assert.equal(reviewExtended.countedAsIndependentRetention, true);

const reviewAssisted = computeNextReviewSchedule({ intervalIndex: 1, outcome: "confident", assisted: true });
assert.equal(reviewAssisted.intervalDays, 3); // did not extend
assert.equal(reviewAssisted.countedAsIndependentRetention, false);

const reviewFailed = computeNextReviewSchedule({ intervalIndex: 3, outcome: "failed", repeatedFailure: true });
assert.equal(reviewFailed.intervalDays, 1);
assert.equal(reviewFailed.needsRediagnosis, true);

// Objective evaluation & idempotent XP
const evalResult = evaluateObjectives([
  { name: "Syntax basics", essential: true, critical: false, status: "ACHIEVED" },
  { name: "Memory safety", essential: true, critical: true, status: "PARTIALLY ACHIEVED" }
]);
assert.equal(evalResult.criticalPassed, false);
assert.equal(evalResult.passed, false);

const xp1 = awardSessionXp({ xp: 0, xpLog: [], rewardId: "r1", amount: 15, independent: true });
assert.equal(xp1.xp, 15);
const xpDup = awardSessionXp({ xp: xp1.xp, xpLog: xp1.xpLog, rewardId: "r1", amount: 15, independent: true });
assert.equal(xpDup.awarded, 0);
assert.equal(xpDup.duplicate, true);
const xpAssisted = awardSessionXp({ xp: xp1.xp, xpLog: xp1.xpLog, rewardId: "r2", amount: 10, independent: false });
assert.equal(xpAssisted.awarded, 0);

// Honest Learning Snapshot
const snapshot = buildLearningSnapshot({
  studentName: "Learner",
  studentGrade: "Computer Engineering",
  subject: {
    name: "Embedded Systems",
    level: "University",
    goal: "Master SPI/I2C",
    concepts: [{ name: "I2C", state: "PRACTICING", evidenceLevel: 3, reviewSchedule: reviewExtended }]
  },
  profile: fullFiveHistoryProfile,
  onboarding,
  planner: proposalPlan,
  xp: 15
});
assert.ok(snapshot.includes("AURALEARN V3.4 LEARNING SNAPSHOT"));
assert.ok(snapshot.includes("PROPOSAL"));
assert.ok(snapshot.includes("Honest State Notice:"));

// Task routing checks: tutor vs verify vs plan vs assess vs summarize
assert.equal(routeTask({}), "tutor");
assert.equal(routeTask({ taskType: "verify" }), "verify");
assert.equal(routeTask({ isCodeReview: true }), "verify");
assert.equal(routeTask({ taskType: "plan" }), "plan");
assert.equal(routeTask({ taskType: "assess" }), "assess");
assert.equal(routeTask({ isSessionEnd: true }), "summarize");
assert.equal(routeTask({ taskType: "summarize" }), "summarize");

const tutorConfig = buildTaskConfig({
  taskType: "tutor",
  profile: fullFiveHistoryProfile,
  onboarding,
  sessionContext: {
    subjectName: "Embedded C",
    level: "University",
    goal: "Master pointers and memory-mapped I/O",
    mode: "DEEP LEARNING",
    adaptiveLevel: "developing",
    conceptSummary: "Pointer arithmetic: DEVELOPING (L1)"
  },
  targetLanguage: "Arabic"
});
assert.equal(tutorConfig.taskType, "tutor");
assert.ok(tutorConfig.systemInstruction.includes("LEARNER PROFILE:"));
assert.ok(/learner/i.test(tutorConfig.systemInstruction));
assert.ok(tutorConfig.systemInstruction.includes("History (5/5):"));
assert.ok(tutorConfig.systemInstruction.includes("UsableStudy=65h/wk"));
assert.ok(tutorConfig.systemInstruction.includes("<AURA_PROGRESS>"));

const verifyConfig = buildTaskConfig({
  taskType: "verify",
  profile: fullFiveHistoryProfile,
  sessionContext: { subjectName: "Embedded C", mode: "GUIDED PRACTICE" },
  targetLanguage: "English"
});
assert.equal(verifyConfig.taskType, "verify");
assert.ok(verifyConfig.systemInstruction.includes("Reasoning and Logic Reviewer"));
assert.ok(!verifyConfig.systemInstruction.includes("LEARNER PROFILE:"));
assert.ok(!verifyConfig.systemInstruction.includes("Computer Engineering & Informatics"));
assert.ok(verifyConfig.systemInstruction.length < 520);
assert.equal(verifyConfig.generationConfig.temperature, 0.1);

const planConfig = buildTaskConfig({
  taskType: "plan",
  onboarding,
  planner: proposalPlan,
  sessionContext: { subjectName: "Embedded C", goal: "Master pointers" },
  targetLanguage: "English"
});
assert.equal(planConfig.taskType, "plan");
assert.ok(planConfig.systemInstruction.includes("PROPOSAL"));
assert.ok(planConfig.systemInstruction.includes("1, 3, 7, 14, 30 days"));
assert.ok(!planConfig.systemInstruction.includes("LEARNER PROFILE:"));

const assessConfig = buildTaskConfig({
  taskType: "assess",
  sessionContext: { subjectName: "Embedded C" },
  assessment: { status: "active", type: "summative" },
  targetLanguage: "English"
});
assert.equal(assessConfig.taskType, "assess");
assert.ok(assessConfig.systemInstruction.includes("SUMMATIVE INTEGRITY LOCK"));
assert.ok(assessConfig.systemInstruction.includes("ACHIEVED"));

const summarizeConfig = buildTaskConfig({ taskType: "summarize" });
assert.equal(summarizeConfig.taskType, "summarize");
assert.equal(summarizeConfig.generationConfig.maxOutputTokens, 120);
assert.ok(summarizeConfig.systemInstruction.length < 240);

const geminiPayload = buildGeminiGenerateContentPayload({
  systemInstructionText: tutorConfig.systemInstruction,
  contents: [{ role: "user", parts: [{ text: "Explain volatile keyword in C" }] }],
  generationConfig: tutorConfig.generationConfig
});
assert.equal(geminiPayload.systemInstruction.parts[0].text, tutorConfig.systemInstruction);
assert.equal(geminiPayload.generationConfig.maxOutputTokens, 900);

// Gemini-backed end-of-session memory updater + HTTP 429 fallback
let capturedUrl = "";
let capturedHeaders = null;
let capturedBody = null;
const geminiResult = await generateSessionMemorySummary({
  subject: { name: "Operating Systems" },
  messages: [
    { role: "user", text: "Explain virtual memory page tables." },
    { role: "ai", provider: "Gemini", text: "Think of a page table like a hardware address translation map." }
  ],
  concepts: [{ name: "Page tables", state: "PRACTICING" }],
  apiKey: "test-gemini-key",
  canUseNetwork: true,
  fetchFn: async (url, options) => {
    capturedUrl = url;
    capturedHeaders = options.headers;
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{ text: "Studied virtual memory page tables; understood address translation mapping but still practicing TLB misses." }]
          }
        }]
      })
    };
  }
});
assert.equal(geminiResult.source, "gemini");
assert.ok(capturedUrl.includes("gemini-2.0-flash:generateContent"));
assert.equal(capturedUrl.includes("test-gemini-key"), false);
assert.equal(capturedHeaders["x-goog-api-key"], "test-gemini-key");
assert.ok(capturedBody.systemInstruction.parts[0].text.includes("session memory compressor"));
assert.equal(capturedBody.generationConfig.maxOutputTokens, 120);

const rateLimitedResult = await generateSessionMemorySummary({
  subject: { name: "Digital Logic" },
  messages: [
    { role: "user", text: "Difference between latch and flip-flop" },
    { role: "ai", provider: "Gemini", text: "Latches are level-sensitive; flip-flops are edge-triggered." }
  ],
  concepts: [{ name: "Flip-flops", state: "MASTERED" }],
  apiKey: "test-gemini-key",
  canUseNetwork: true,
  fetchFn: async () => ({ ok: false, status: 429 })
});
assert.equal(rateLimitedResult.source, "local");
assert.ok(rateLimitedResult.summary.includes("Digital Logic"));

console.log("All v3.4 learning-profile, planner, knowledge-model, and task-routing tests passed.");
