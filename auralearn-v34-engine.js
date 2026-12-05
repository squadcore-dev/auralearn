const AURALEARN_VERSION = "3.4";
const KNOWLEDGE_STATES = Object.freeze(["UNKNOWN", "DEVELOPING", "PRACTICING", "MASTERED", "REQUIRES REVIEW"]);
const OBJECTIVE_STATUSES = Object.freeze(["ACHIEVED", "PARTIALLY ACHIEVED", "NOT ACHIEVED", "INCONCLUSIVE"]);
const SPACED_INTERVALS_DAYS = Object.freeze([1, 3, 7, 14, 30]);
const TRANSPORT_SPEED_KMH = Object.freeze({
  none: 0,
  remote: 0,
  walk: 4.5,
  bike: 14,
  transit: 24,
  car: 36
});

const SENSITIVE_PII_PATTERNS = [
  /\b(?:password|passcode|pin|secret|token)\s*[:=]/i,
  /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{16,}|sk-ant-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,})\b/,
  /\b\d{1,5}\s+[A-Za-z0-9.\s]{2,30}\s(?:street|st\.?|avenue|ave\.?|road|rd\.?|boulevard|blvd\.?|apt\.?|apartment|floor|suite)\b/i
];

function containsSensitivePersonalInfo(text) {
  const value = String(text || "");
  return SENSITIVE_PII_PATTERNS.some((pattern) => pattern.test(value));
}

function sanitizePrivacyText(value, maxLength = 200) {
  if (typeof value !== "string") return "";
  const cleaned = value.replace(/\u0000/g, "").replace(/\s+/g, " ").trim().slice(0, maxLength);
  if (!cleaned || containsSensitivePersonalInfo(cleaned)) return "";
  return cleaned;
}

function normalizeOnboardingContext(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const ageNum = Number(src.age);
  const age = Number.isInteger(ageNum) && ageNum >= 5 && ageNum <= 110 ? ageNum : null;
  const committedNum = Number(src.weeklyCommittedHours);
  const weeklyCommittedHours = Number.isFinite(committedNum)
    ? Math.max(0, Math.min(120, Math.round(committedNum * 10) / 10))
    : 0;
  const sleepNum = Number(src.sleepHoursPerDay);
  const sleepHoursPerDay = Number.isFinite(sleepNum)
    ? Math.max(4, Math.min(14, Math.round(sleepNum * 10) / 10))
    : 8;
  const commuteKmNum = Number(src.commuteKmOneWay);
  const commuteKmOneWay = Number.isFinite(commuteKmNum)
    ? Math.max(0, Math.min(300, Math.round(commuteKmNum * 10) / 10))
    : 0;
  const tripsNum = Number(src.commuteTripsPerWeek);
  const commuteTripsPerWeek = Number.isInteger(tripsNum)
    ? Math.max(0, Math.min(28, tripsNum))
    : (commuteKmOneWay > 0 ? 5 : 0);
  const transportKey = String(src.transportation || "none").trim().toLowerCase();
  const transportation = Object.prototype.hasOwnProperty.call(TRANSPORT_SPEED_KMH, transportKey)
    ? transportKey
    : "none";

  return {
    age,
    country: sanitizePrivacyText(src.country, 80),
    weeklyCommittedHours,
    sleepHoursPerDay,
    commuteKmOneWay,
    commuteTripsPerWeek,
    transportation,
    privacySafe: true
  };
}

function calculateUsableStudyHours(onboarding = {}, bufferHours = 7) {
  const normalized = normalizeOnboardingContext(onboarding);
  const totalHours = 168;
  const sleepHours = Math.round(normalized.sleepHoursPerDay * 7 * 10) / 10;
  const speed = TRANSPORT_SPEED_KMH[normalized.transportation] || 0;
  const roundTripHours = speed > 0 && normalized.commuteKmOneWay > 0
    ? (normalized.commuteKmOneWay * 2) / speed
    : 0;
  const commuteHours = Math.round(roundTripHours * normalized.commuteTripsPerWeek * 10) / 10;
  const safeBuffer = Math.max(0, Number(bufferHours) || 0);
  const rawUsable = totalHours - sleepHours - normalized.weeklyCommittedHours - commuteHours - safeBuffer;
  const usableStudyHours = Math.max(0, Math.round(rawUsable * 10) / 10);

  return {
    totalHours,
    sleepHours,
    committedHours: normalized.weeklyCommittedHours,
    commuteHours,
    bufferHours: safeBuffer,
    usableStudyHours,
    overbooked: rawUsable <= 0,
    dailyTargetHours: Math.round((usableStudyHours / 7) * 10) / 10
  };
}

function buildWeeklyPlanProposal({
  onboarding = {},
  subjects = [],
  existingPlan = null,
  accepted = false
} = {}) {
  const capacity = calculateUsableStudyHours(onboarding);
  const activeSubjects = Array.isArray(subjects) && subjects.length
    ? subjects
    : [{ id: "general", name: "Core Study", concepts: [] }];

  const targetWeeklyHours = existingPlan && Number.isFinite(Number(existingPlan.requestedHours))
    ? Math.min(capacity.usableStudyHours, Math.max(0, Number(existingPlan.requestedHours)))
    : capacity.usableStudyHours;

  const weightList = activeSubjects.map((subj) => {
    const reviewCount = (subj.concepts || []).filter((c) =>
      ["UNKNOWN", "DEVELOPING", "PRACTICING", "REQUIRES REVIEW"].includes(c.state)
    ).length;
    return { subject: subj, weight: Math.max(1, reviewCount) };
  });
  const totalWeight = weightList.reduce((sum, item) => sum + item.weight, 0) || 1;

  const targetTenths = Math.floor(targetWeeklyHours * 10 + 1e-8);
  const shares = weightList.map((item, index) => {
    const exactTenths = targetTenths * (item.weight / totalWeight);
    const wholeTenths = Math.floor(exactTenths);
    return {
      subjectId: item.subject.id || "general",
      subjectName: item.subject.name || "Core Study",
      weight: item.weight,
      index,
      tenths: wholeTenths,
      remainder: exactTenths - wholeTenths
    };
  });
  let remainingTenths = targetTenths - shares.reduce((sum, item) => sum + item.tenths, 0);
  const remainderOrder = [...shares].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let i = 0; i < remainingTenths; i += 1) {
    remainderOrder[i % remainderOrder.length].tenths += 1;
  }
  const allocations = shares.map((item) => ({
    subjectId: item.subjectId,
    subjectName: item.subjectName,
    hoursPerWeek: item.tenths / 10
  }));

  return {
    status: accepted ? "accepted" : "proposal",
    accepted: Boolean(accepted),
    usableStudyHours: capacity.usableStudyHours,
    plannedHours: Math.round(allocations.reduce((s, a) => s + a.hoursPerWeek, 0) * 10) / 10,
    overbooked: capacity.overbooked,
    allocations,
    isScheduleProposalOnly: true,
    pushNotificationsGuaranteed: false,
    updatedAt: new Date().toISOString()
  };
}

function validateEvidenceLevel(level, { assisted = false, isSummative = false } = {}) {
  const num = Number(level);
  const clamped = Number.isInteger(num) ? Math.max(0, Math.min(4, num)) : 0;
  if (assisted || isSummative) {
    return Math.min(2, clamped);
  }
  return clamped;
}

function transitionConceptState({
  currentState = "UNKNOWN",
  currentEvidenceLevel = 0,
  independentCount = 0,
  proposedState = "DEVELOPING",
  proposedEvidenceLevel = 1,
  assisted = false,
  isSummative = false,
  isolatedMistake = false,
  confirmedRegression = false
} = {}) {
  const safeCurrent = KNOWLEDGE_STATES.includes(currentState) ? currentState : "UNKNOWN";
  const safeProposed = KNOWLEDGE_STATES.includes(proposedState) ? proposedState : "DEVELOPING";
  const effectiveEvidence = validateEvidenceLevel(proposedEvidenceLevel, { assisted, isSummative });
  const currentLevel = Number(currentEvidenceLevel);
  const nextEvidenceLevel = Math.max(
    Number.isInteger(currentLevel) ? Math.max(0, Math.min(4, currentLevel)) : 0,
    effectiveEvidence
  );
  const parsedIndependentCount = Number(independentCount);
  const safeIndependentCount = Number.isFinite(parsedIndependentCount) && Number.isInteger(parsedIndependentCount)
    ? Math.max(0, parsedIndependentCount)
    : 0;

  if (isSummative) {
    return {
      state: safeCurrent,
      evidenceLevel: Number.isInteger(currentLevel) ? Math.max(0, Math.min(4, currentLevel)) : 0,
      reviewFlag: false,
      downgraded: false
    };
  }

  if (safeCurrent === "MASTERED") {
    if (confirmedRegression && !assisted) {
      return {
        state: "REQUIRES REVIEW",
        evidenceLevel: nextEvidenceLevel,
        reviewFlag: true,
        downgraded: true
      };
    }
    if (isolatedMistake || safeProposed === "DEVELOPING" || safeProposed === "UNKNOWN" ||
        safeProposed === "REQUIRES REVIEW" || assisted) {
      return {
        state: "MASTERED",
        evidenceLevel: nextEvidenceLevel,
        reviewFlag: true,
        downgraded: false
      };
    }
    return {
      state: safeProposed === "REQUIRES REVIEW" ? "REQUIRES REVIEW" : "MASTERED",
      evidenceLevel: nextEvidenceLevel,
      reviewFlag: safeProposed === "REQUIRES REVIEW",
      downgraded: safeProposed === "REQUIRES REVIEW"
    };
  }

  if (assisted) {
    const capped = safeProposed === "MASTERED" ? "PRACTICING" : safeProposed;
    return {
      state: capped === "REQUIRES REVIEW" ? "REQUIRES REVIEW" : (capped === "UNKNOWN" ? "DEVELOPING" : capped),
      evidenceLevel: nextEvidenceLevel,
      reviewFlag: false,
      downgraded: false
    };
  }

  if (safeCurrent === "REQUIRES REVIEW") {
    if (safeProposed === "MASTERED" && effectiveEvidence >= 3 && safeIndependentCount >= 2) {
      return { state: "MASTERED", evidenceLevel: nextEvidenceLevel, reviewFlag: false, downgraded: false };
    }
    return {
      state: safeProposed === "MASTERED" ? "PRACTICING" : safeProposed,
      evidenceLevel: nextEvidenceLevel,
      reviewFlag: true,
      downgraded: false
    };
  }

  let nextState = safeProposed;
  if (nextState === "MASTERED" && (safeIndependentCount < 2 || effectiveEvidence < 3)) {
    nextState = "PRACTICING";
  }
  return {
    state: nextState,
    evidenceLevel: nextEvidenceLevel,
    reviewFlag: nextState === "REQUIRES REVIEW",
    downgraded: false
  };
}

function computeNextReviewSchedule({
  intervalIndex = 0,
  outcome = "confident",
  assisted = false,
  repeatedFailure = false,
  fromDate = new Date()
} = {}) {
  const parsedIndex = Number(intervalIndex);
  const safeIndex = Number.isFinite(parsedIndex)
    ? Math.max(0, Math.min(SPACED_INTERVALS_DAYS.length - 1, Math.floor(parsedIndex)))
    : 0;
  let nextIndex = safeIndex;
  let countedAsIndependentRetention = !assisted;
  let needsRediagnosis = false;

  if (assisted) {
    countedAsIndependentRetention = false;
  } else if (outcome === "confident" || outcome === "transfer") {
    nextIndex = Math.min(SPACED_INTERVALS_DAYS.length - 1, safeIndex + 1);
  } else if (outcome === "hesitation") {
    nextIndex = safeIndex;
  } else if (outcome === "failed") {
    nextIndex = repeatedFailure ? 0 : Math.max(0, safeIndex - 1);
    needsRediagnosis = Boolean(repeatedFailure);
  }

  const intervalDays = SPACED_INTERVALS_DAYS[nextIndex];
  const baseDate = fromDate instanceof Date && !Number.isNaN(fromDate.getTime()) ? fromDate : new Date();
  const nextDate = new Date(baseDate.getTime() + intervalDays * 86400000);

  return {
    intervalIndex: nextIndex,
    intervalDays,
    nextReviewDate: nextDate.toISOString().slice(0, 10),
    countedAsIndependentRetention,
    needsRediagnosis,
    isScheduleProposalOnly: true,
    pushNotificationsGuaranteed: false
  };
}

function evaluateObjectives(objectives = []) {
  const normalized = (Array.isArray(objectives) ? objectives : []).map((obj, idx) => {
    const status = OBJECTIVE_STATUSES.includes(obj?.status) ? obj.status : "INCONCLUSIVE";
    return {
      name: String(obj?.name || `Objective ${idx + 1}`).trim(),
      critical: Boolean(obj?.critical),
      essential: obj?.essential !== false,
      status
    };
  });

  const criticalFailed = normalized.some((obj) => obj.critical && obj.status !== "ACHIEVED");
  const essentialIncomplete = normalized.some((obj) => obj.essential && obj.status !== "ACHIEVED");
  const inconclusiveCount = normalized.filter((obj) => obj.status === "INCONCLUSIVE").length;

  return {
    objectives: normalized,
    criticalPassed: !criticalFailed,
    essentialPassed: !essentialIncomplete,
    passed: normalized.length > 0 && !criticalFailed && !essentialIncomplete,
    inconclusiveCount
  };
}

function awardSessionXp({ xp = 0, xpLog = [], rewardId = "", amount = 0, independent = false, createdAt = new Date().toISOString() } = {}) {
  const safeXp = Number.isFinite(Number(xp)) ? Math.max(0, Math.min(1000000, Math.floor(Number(xp)))) : 0;
  const safeLog = Array.isArray(xpLog) ? [...xpLog] : [];
  const requestedAmount = Number.isFinite(Number(amount)) ? Math.max(0, Math.floor(Number(amount))) : 0;
  const validRewardId = typeof rewardId === "string" || (typeof rewardId === "number" && Number.isFinite(rewardId));
  const normalizedRewardId = validRewardId ? String(rewardId).trim() : "";

  if (!independent || !normalizedRewardId || requestedAmount <= 0) {
    return { xp: safeXp, xpLog: safeLog, awarded: 0, duplicate: false };
  }
  const alreadyRewarded = safeLog.some((entry) =>
    typeof entry === "string"
      ? entry.trim() === normalizedRewardId
      : String(entry?.id ?? "").trim() === normalizedRewardId
  );
  if (alreadyRewarded) {
    return { xp: safeXp, xpLog: safeLog, awarded: 0, duplicate: true };
  }
  const awarded = Math.min(requestedAmount, 1000000 - safeXp);
  if (awarded <= 0) {
    return { xp: safeXp, xpLog: safeLog, awarded: 0, duplicate: false };
  }
  const nextXp = safeXp + awarded;
  safeLog.push({ id: normalizedRewardId, amount: awarded, createdAt });
  return { xp: nextXp, xpLog: safeLog, awarded, duplicate: false };
}

function formatOnboardingForPrompt(onboarding = {}) {
  const normalized = normalizeOnboardingContext(onboarding);
  const parts = [];
  if (normalized.age) parts.push(`Age=${normalized.age}`);
  if (normalized.country) parts.push(`Country=${normalized.country}`);
  if (normalized.weeklyCommittedHours > 0 || normalized.commuteKmOneWay > 0) {
    const capacity = calculateUsableStudyHours(normalized);
    parts.push(`UsableStudy=${capacity.usableStudyHours}h/wk (Committed=${capacity.committedHours}h, Commute=${capacity.commuteHours}h)`);
  }
  return parts.join(" | ");
}

function buildLearningSnapshot({
  studentName = "Learner",
  studentGrade = "",
  subject = {},
  profile = {},
  onboarding = {},
  planner = null,
  assessment = null,
  mode = "DEEP LEARNING",
  language = "en",
  xp = 0
} = {}) {
  const capacity = calculateUsableStudyHours(onboarding);
  const concepts = Array.isArray(subject?.concepts) ? subject.concepts : [];
  const historyEntries = [];
  if (Array.isArray(profile?.learning_history)) {
    for (const item of profile.learning_history) {
      if (typeof item !== "string") continue;
      const text = sanitizePrivacyText(item, 280);
      if (!text) continue;
      const duplicateIndex = historyEntries.findIndex((entry) =>
        entry.normalize("NFKC").toLocaleLowerCase().replace(/\s+/g, " ").trim() ===
        text.normalize("NFKC").toLocaleLowerCase().replace(/\s+/g, " ").trim()
      );
      if (duplicateIndex >= 0) historyEntries.splice(duplicateIndex, 1);
      historyEntries.push(text);
    }
  }
  const history = historyEntries.slice(-5);
  const planStatus = planner
    ? `${planner.status.toUpperCase()} (${planner.plannedHours}h/wk of ${capacity.usableStudyHours}h usable; proposal-only, no guaranteed push notifications)`
    : `${capacity.usableStudyHours}h/wk usable study capacity (no active weekly plan proposal yet)`;

  const conceptLines = concepts.length
    ? concepts.map((c) => {
        const due = c.reviewSchedule?.nextReviewDate ? ` · next review ${c.reviewSchedule.nextReviewDate} (${c.reviewSchedule.intervalDays}d)` : "";
        return `  - ${c.name}: ${c.state} (L${c.evidenceLevel || 0})${due}`;
      })
    : ["  - None tracked yet."];

  return [
    `=== AURALEARN V${AURALEARN_VERSION} LEARNING SNAPSHOT ===`,
    `Student: ${studentName}${studentGrade ? ` (${studentGrade})` : ""}`,
    `Subject: ${subject?.name || "None"} | Level: ${subject?.level || "N/A"} | Goal: ${subject?.goal || "N/A"}`,
    `Mode: ${mode} | Language: ${language} | Session/Local XP: ${xp}`,
    `Course progress: ${subject?.completedUnits || 0}/${subject?.totalUnits || 0} ${subject?.unitLabel || "pages"}`,
    `Weekly Capacity & Plan: ${planStatus}`,
    `Assessment: ${assessment?.status ? `${assessment.status.toUpperCase()} (${assessment.type || "formative"})` : "IDLE"}${assessment?.lastResult ? ` · last=${assessment.lastResult}` : ""}`,
    "Knowledge States & Spaced Schedule:",
    ...conceptLines,
    `Recent Learning History (${history.length}/5):`,
    ...(history.length ? history.map((item, idx) => `  ${idx + 1}. ${item}`) : ["  None recorded yet."]),
    "Honest State Notice: Progress and schedules are stored in local browser storage with optional Firestore cloud sync when signed in; push notifications are not guaranteed."
  ].join("\n");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    AURALEARN_VERSION,
    KNOWLEDGE_STATES,
    OBJECTIVE_STATUSES,
    SPACED_INTERVALS_DAYS,
    TRANSPORT_SPEED_KMH,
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
    formatOnboardingForPrompt,
    buildLearningSnapshot
  };
}