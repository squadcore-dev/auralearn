import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { DEFAULT_GENERAL_SEED_PROFILE, normalizeLearningProfile, buildTaskConfig } =
  require("../learning-profile1.js");
const {
  awardSessionXp,
  buildLearningSnapshot,
  buildWeeklyPlanProposal,
  computeNextReviewSchedule,
  transitionConceptState
} = require("../auralearn-v34-engine.js");

const migrated = normalizeLearningProfile({
  academic_background: "Computer Engineering & Informatics student",
  cognitive_style: "Prefers diagrams and worked examples.",
  explanation_preferences: "Use concise plain-language explanations.",
  learning_history: ["Reviewed binary search invariants.", "Practiced loop termination."]
});
assert.equal(migrated.academic_background, DEFAULT_GENERAL_SEED_PROFILE.academic_background);
assert.equal(migrated.cognitive_style, "Prefers diagrams and worked examples.");
assert.deepEqual(migrated.learning_history, [
  "Reviewed binary search invariants.",
  "Practiced loop termination."
]);

const malformedCount = transitionConceptState({
  currentState: "DEVELOPING",
  independentCount: Number.NaN,
  proposedState: "MASTERED",
  proposedEvidenceLevel: 4
});
assert.equal(malformedCount.state, "PRACTICING");

const masteredSummative = transitionConceptState({
  currentState: "MASTERED",
  currentEvidenceLevel: 4,
  independentCount: 2,
  proposedState: "REQUIRES REVIEW",
  proposedEvidenceLevel: 1,
  confirmedRegression: true,
  isSummative: true
});
assert.deepEqual(masteredSummative, {
  state: "MASTERED",
  evidenceLevel: 4,
  reviewFlag: false,
  downgraded: false
});
const progressingSummative = transitionConceptState({
  currentState: "UNKNOWN",
  currentEvidenceLevel: 0,
  independentCount: 2,
  proposedState: "MASTERED",
  proposedEvidenceLevel: 4,
  isSummative: true
});
assert.equal(progressingSummative.state, "UNKNOWN");
assert.equal(progressingSummative.evidenceLevel, 0);

const unconfirmedDowngrade = transitionConceptState({
  currentState: "MASTERED",
  currentEvidenceLevel: 4,
  proposedState: "REQUIRES REVIEW",
  proposedEvidenceLevel: 2
});
assert.equal(unconfirmedDowngrade.state, "MASTERED");
assert.equal(unconfirmedDowngrade.reviewFlag, true);
assert.equal(unconfirmedDowngrade.downgraded, false);

const tinyCapacityPlan = buildWeeklyPlanProposal({
  onboarding: {
    weeklyCommittedHours: 120,
    sleepHoursPerDay: 4,
    commuteKmOneWay: 23.8,
    commuteTripsPerWeek: 6,
    transportation: "transit"
  },
  subjects: Array.from({ length: 20 }, (_, index) => ({ id: `s${index}`, name: `Subject ${index}` }))
});
const allocated = tinyCapacityPlan.allocations.reduce((sum, item) => sum + item.hoursPerWeek, 0);
assert.ok(Math.abs(tinyCapacityPlan.usableStudyHours - 1.1) < 1e-9);
assert.ok(allocated <= tinyCapacityPlan.usableStudyHours);
assert.ok(Math.abs(tinyCapacityPlan.plannedHours - allocated) < 1e-9);

const fractionalReview = computeNextReviewSchedule({ intervalIndex: 1.8, fromDate: new Date("2026-01-01T00:00:00Z") });
assert.equal(fractionalReview.intervalIndex, 2);
assert.equal(fractionalReview.intervalDays, 7);

const cappedReward = awardSessionXp({
  xp: 999995,
  xpLog: [],
  rewardId: " reward-1 ",
  amount: 20,
  independent: true
});
assert.equal(cappedReward.xp, 1000000);
assert.equal(cappedReward.awarded, 5);
assert.equal(cappedReward.xpLog[0].amount, 5);
const duplicateReward = awardSessionXp({
  xp: cappedReward.xp,
  xpLog: [{ id: "reward-1", amount: 5 }],
  rewardId: " reward-1 ",
  amount: 20,
  independent: true
});
assert.equal(duplicateReward.duplicate, true);
assert.equal(duplicateReward.xp, 1000000);
assert.equal(awardSessionXp({ xp: -10 }).xp, 0);
assert.equal(awardSessionXp({ xp: 5, rewardId: "   ", amount: 3, independent: true }).xp, 5);

const longHistory = buildLearningSnapshot({
  profile: {
    learning_history: [
      "Topic one",
      "Topic two",
      "Topic three",
      "Topic four",
      "Topic five",
      `Topic six ${"x".repeat(400)}`,
      "123 Main Street Apt 4B"
    ]
  }
});
assert.ok(longHistory.includes("Recent Learning History (5/5):"));
assert.ok(!longHistory.includes("Main Street"));
assert.ok(!longHistory.includes("Topic one"));
assert.ok(longHistory.split("\n").every((line) => line.length <= 500));

const tutorInstruction = buildTaskConfig({ taskType: "tutor" }).systemInstruction;
assert.ok(tutorInstruction.includes("integer evidenceLevel 0-4"));
assert.ok(tutorInstruction.includes("adaptiveLevel beginner|developing|proficient|advanced"));
assert.ok(tutorInstruction.includes("Set independentEvidence=true only for distinct, unassisted evidence"));
const summativeInstruction = buildTaskConfig({
  taskType: "assess",
  assessment: { status: "active", type: "summative" }
}).systemInstruction;
assert.ok(summativeInstruction.includes('"independentEvidence":false'));
assert.ok(summativeInstruction.includes("Never mark independentEvidence=true"));
const promptMarker = summativeInstruction.match(/<AURA_PROGRESS>(.*?)<\/AURA_PROGRESS>/)?.[1];
const markerShape = JSON.parse(promptMarker);
assert.deepEqual(Object.keys(markerShape).sort(), [
  "adaptiveLevel",
  "concept",
  "evidence",
  "evidenceLevel",
  "independentEvidence",
  "reason",
  "state"
].sort());
assert.equal(markerShape.independentEvidence, false);
assert.ok(["beginner", "developing", "proficient", "advanced"].includes(markerShape.adaptiveLevel));

console.log("Focused learning-profile regression tests passed.");
