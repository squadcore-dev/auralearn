const WORLD_LANGUAGES = [
  { code: "ar", name: "العربية (Arabic)", dir: "rtl" },
  { code: "en", name: "English (الإنجليزية)", dir: "ltr" },
  { code: "fr", name: "Français (الفرنسية)", dir: "ltr" },
  { code: "es", name: "Español (الإسبانية)", dir: "ltr" },
  { code: "de", name: "Deutsch (الألمانية)", dir: "ltr" },
  { code: "it", name: "Italiano (الإيطالية)", dir: "ltr" },
  { code: "pt", name: "Português (البرتغالية)", dir: "ltr" },
  { code: "ru", name: "Русский (الروسية)", dir: "ltr" },
  { code: "zh", name: "中文 (الصينية)", dir: "ltr" },
  { code: "ja", name: "日本語 (اليابانية)", dir: "ltr" },
  { code: "ko", name: "한국어 (الكورية)", dir: "ltr" },
  { code: "tr", name: "Türkçe (التركية)", dir: "ltr" },
  { code: "fa", name: "فارسی (الفارسية)", dir: "rtl" },
  { code: "ur", name: "اردو (الأردية)", dir: "rtl" },
  { code: "hi", name: "हिन्दी (الهندية)", dir: "ltr" },
  { code: "bn", name: "বাংলা (البنغالية)", dir: "ltr" },
  { code: "id", name: "Bahasa Indonesia (الإندونيسية)", dir: "ltr" },
  { code: "ms", name: "Bahasa Melayu (الماليزية)", dir: "ltr" },
  { code: "sw", name: "Kiswahili (السواحيلية)", dir: "ltr" },
  { code: "nl", name: "Nederlands (الهولندية)", dir: "ltr" },
  { code: "sv", name: "Svenska (السويدية)", dir: "ltr" },
  { code: "no", name: "Norsk (النرويجية)", dir: "ltr" },
  { code: "da", name: "Dansk (الدنماركية)", dir: "ltr" },
  { code: "fi", name: "Suomi (الفنلندية)", dir: "ltr" },
  { code: "pl", name: "Polski (البولندية)", dir: "ltr" },
  { code: "uk", name: "Українська (الأوكرانية)", dir: "ltr" },
  { code: "el", name: "Ελληνικά (اليونانية)", dir: "ltr" },
  { code: "ro", name: "Română (الرومانية)", dir: "ltr" },
  { code: "cs", name: "Čeština (التشيكية)", dir: "ltr" },
  { code: "hu", name: "Magyar (المجرية)", dir: "ltr" },
  { code: "th", name: "ไทย (التايلاندية)", dir: "ltr" },
  { code: "vi", name: "Tiếng Việt (الفيتنامية)", dir: "ltr" },
  { code: "tl", name: "Filipino / Tagalog (الفلبينية)", dir: "ltr" },
  { code: "am", name: "አማርኛ (الأمهرية)", dir: "ltr" },
  { code: "ku", name: "Kurdî (الكردية)", dir: "rtl" },
  { code: "ps", name: "پښتو (البشتوية)", dir: "rtl" }
];

const CODE_TEMPLATES = {
  javascript: { ext: "js", sample: "function solve(n) {\n  return n * (n + 1) / 2;\n}\nconsole.log(solve(5));" },
  typescript: { ext: "ts", sample: "function greet(topic: string): string {\n  return `Studying: ${topic}`;\n}\nconsole.log(greet('AuraLearn v3.2'));" },
  python: { ext: "py", sample: "def factorial(n: int) -> int:\n    return 1 if n <= 1 else n * factorial(n - 1)\n\nprint(factorial(5))" },
  cpp: { ext: "cpp", sample: "#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << \"AuraLearn v3.2 C++ Ready\" << endl;\n    return 0;\n}" },
  c: { ext: "c", sample: "#include <stdio.h>\n\nint main(void) {\n    printf(\"AuraLearn v3.2 C Ready\\n\");\n    return 0;\n}" },
  java: { ext: "java", sample: "public class Main {\n    public static void main(String[] args) {\n        System.out.println(\"AuraLearn v3.2 Java Ready\");\n    }\n}" },
  csharp: { ext: "cs", sample: "using System;\nclass Program {\n    static void Main() {\n        Console.WriteLine(\"AuraLearn v3.2 C# Ready\");\n    }\n}" },
  html: { ext: "html", sample: "<!DOCTYPE html>\n<html>\n<body>\n  <h1>AuraLearn v3.2</h1>\n</body>\n</html>" },
  css: { ext: "css", sample: ".card {\n  border: 1px solid #d4af37;\n  border-radius: 10px;\n  padding: 16px;\n}" },
  sql: { ext: "sql", sample: "SELECT concept_name, mastery_state\nFROM student_knowledge\nWHERE mastery_state != 'MASTERED';" },
  php: { ext: "php", sample: "<?php\necho \"AuraLearn v3.2 PHP Ready\";\n?>" },
  go: { ext: "go", sample: "package main\nimport \"fmt\"\nfunc main() {\n    fmt.Println(\"AuraLearn v3.2 Go Ready\")\n}" },
  rust: { ext: "rs", sample: "fn main() {\n    println!(\"AuraLearn v3.2 Rust Ready\");\n}" },
  kotlin: { ext: "kt", sample: "fun main() {\n    println(\"AuraLearn v3.2 Kotlin Ready\")\n}" },
  swift: { ext: "swift", sample: "import Foundation\nprint(\"AuraLearn v3.2 Swift Ready\")" },
  bash: { ext: "sh", sample: "#!/usr/bin/env bash\necho \"AuraLearn v3.2 Shell Ready\"" }
};

const STORAGE_KEY = "auralearn_v32_state";
const API_KEY_STORAGE = "auralearn_v32_api_keys";
const TEST_MODE = new URL(window.location.href).searchParams.get("auratest") === "1";
window.AURALEARN_TEST_MODE = TEST_MODE;

const testStorageMemory = new Map();
const appStorage = TEST_MODE
  ? {
      getItem: (key) => testStorageMemory.has(key) ? testStorageMemory.get(key) : null,
      setItem: (key, value) => testStorageMemory.set(String(key), String(value)),
      removeItem: (key) => testStorageMemory.delete(String(key)),
      clear: () => testStorageMemory.clear()
    }
  : window.localStorage;

function readStoredJson(key, fallback) {
  try {
    const value = appStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    console.warn(`Ignoring invalid local data for ${key}:`, error);
    appStorage.removeItem(key);
    return fallback;
  }
}

let state = readStoredJson(STORAGE_KEY, {
  language: "en",
  provider: "demo",
  mode: "DEEP LEARNING",
  aiTask: "tutor",
  activeSubjectId: TEST_MODE ? "subj-test" : "subj-core",
  studentName: TEST_MODE ? "Test Student" : "Learner",
  studentGrade: TEST_MODE ? "" : "Computer Engineering & Informatics",
  learningProfile: TEST_MODE ? createEmptyLearningProfile() : createSeedLearningProfile(),
  xp: 0,
  xpLog: [],
  evidenceLog: [],
  subjects: [
    {
      id: TEST_MODE ? "subj-test" : "subj-core",
      name: TEST_MODE ? "Test Subject" : "Software Engineering and Algorithms",
      level: TEST_MODE ? "Test Level" : "University / Advanced",
      goal: TEST_MODE ? "Fixture-only learning validation" : "Deep understanding, diagnosis, and independent application",
      color: "#d4af37",
      totalUnits: 0,
      completedUnits: 0,
      unitLabel: "pages",
      concepts: TEST_MODE
        ? [
            { name: "Test Concept", state: "DEVELOPING", evidenceLevel: 1 },
            { name: "Test Independent Application", state: "UNKNOWN", evidenceLevel: 0 }
          ]
        : [],
      messages: [
        {
          role: "ai",
          provider: TEST_MODE ? "AuraLearn Test Fixture" : "AuraLearn v3.4",
          text: TEST_MODE
            ? "Fixture conversation: this is fictional test data and is not a real student conversation."
            : "Welcome to AuraLearn v3.4. Choose a topic or learning goal to begin—progress, evidence levels, and XP will update from your actual verified answers."
        }
      ],
      notes: [
        {
          id: "n-1",
          title: "Adaptive learning rule",
          content: "Independent verification requires demonstrating understanding and application without relying on hints or guessing.",
          authoritative: true,
          date: new Date().toLocaleDateString()
        }
      ]
    }
  ]
});

const validLanguageCodes = new Set(WORLD_LANGUAGES.filter((l) => l.code !== "he" && l.code !== "iw").map((l) => l.code));
state.language = validLanguageCodes.has(state.language) ? state.language : "en";

const VALID_MODES = [
  "DEEP LEARNING", "QUICK REVIEW", "GUIDED PRACTICE", "INDEPENDENT CHALLENGE",
  "EXAM PREPARATION", "KNOWLEDGE RECOVERY", "REVISION"
];

function normalizeStoredState() {
  if (!Array.isArray(state.students)) state.students = [];
  state.mode = VALID_MODES.includes(state.mode) ? state.mode : "DEEP LEARNING";
  state.aiTask = ["tutor", "verify", "plan", "assess"].includes(state.aiTask) ? state.aiTask : "tutor";
  state.xp = Number.isFinite(Number(state.xp)) ? Math.max(0, Math.min(1000000, Math.floor(Number(state.xp)))) : 0;
  state.xpLog = Array.isArray(state.xpLog) ? state.xpLog : [];
  state.evidenceLog = Array.isArray(state.evidenceLog) ? state.evidenceLog : [];
  state.learningProfile = normalizeLearningProfile(state.learningProfile, {
    fallbackToSeed: !TEST_MODE && !state.students.length
  });
  state.onboarding = normalizeOnboardingContext(state.onboarding);
  for (const student of state.students) {
    student.id = typeof student.id === "string" && student.id ? student.id : `student-${Date.now()}`;
    student.name = typeof student.name === "string" && student.name.trim() ? student.name.trim() : "Learner";
    student.grade = typeof student.grade === "string" ? student.grade : "";
    student.adaptiveLevel = ["beginner", "developing", "proficient", "advanced"].includes(student.adaptiveLevel)
      ? student.adaptiveLevel : "beginner";
    student.learningProfile = normalizeLearningProfile(student.learningProfile, {
      fallbackToSeed: !TEST_MODE && student.id === "student-default"
    });
    student.onboarding = normalizeOnboardingContext(student.onboarding);
    student.weeklyPlan = student.weeklyPlan && typeof student.weeklyPlan === "object" ? student.weeklyPlan : null;
    student.xp = Number.isFinite(Number(student.xp)) ? Math.max(0, Math.min(1000000, Math.floor(Number(student.xp)))) : 0;
    student.xpLog = Array.isArray(student.xpLog) ? student.xpLog : [];
    student.evidenceLog = Array.isArray(student.evidenceLog) ? student.evidenceLog : [];
    student.subjects = Array.isArray(student.subjects) ? student.subjects : [];
    for (const subject of student.subjects) {
      subject.messages = Array.isArray(subject.messages) ? subject.messages : [];
      subject.notes = Array.isArray(subject.notes) ? subject.notes : [];
      subject.concepts = Array.isArray(subject.concepts) ? subject.concepts : [];
      subject.lastSummarizedMessageCount = Number.isInteger(Number(subject.lastSummarizedMessageCount))
        ? Math.max(0, Math.min(subject.messages.length, Number(subject.lastSummarizedMessageCount)))
        : 0;
      subject.totalUnits = Number.isInteger(Number(subject.totalUnits)) ? Math.max(0, Number(subject.totalUnits)) : 0;
      subject.completedUnits = Number.isInteger(Number(subject.completedUnits))
        ? Math.min(subject.totalUnits, Math.max(0, Number(subject.completedUnits))) : 0;
      subject.unitLabel = ["pages", "slides", "lessons"].includes(subject.unitLabel) ? subject.unitLabel : "pages";
      subject.assessment = subject.assessment && typeof subject.assessment === "object"
        ? subject.assessment : { status: "idle", type: "formative", history: [] };
      if (!Array.isArray(subject.assessment.history)) subject.assessment.history = [];
    }
  }
}

normalizeStoredState();

if (!Array.isArray(state.students) || !state.students.length) {
  const legacyStudent = {
    id: TEST_MODE ? "student-test" : "student-default",
    name: state.studentName || (TEST_MODE ? "Test Student" : "Learner"),
    grade: state.studentGrade || (TEST_MODE ? "" : "Computer Engineering & Informatics"),
    adaptiveLevel: "beginner",
    learningProfile: normalizeLearningProfile(state.learningProfile, { fallbackToSeed: !TEST_MODE }),
    onboarding: normalizeOnboardingContext(state.onboarding),
    weeklyPlan: state.weeklyPlan || null,
    activeSubjectId: state.activeSubjectId,
    xp: Number(state.xp) || 0,
    xpLog: Array.isArray(state.xpLog) ? state.xpLog : [],
    evidenceLog: Array.isArray(state.evidenceLog) ? state.evidenceLog : [],
    subjects: Array.isArray(state.subjects) ? state.subjects : []
  };
  state.students = [legacyStudent];
  state.activeStudentId = legacyStudent.id;
}

let activeStudent = state.students.find((student) => student.id === state.activeStudentId) || state.students[0];
state.activeStudentId = activeStudent.id;
state.studentName = activeStudent.name || "Learner";
state.studentGrade = activeStudent.grade || "";
state.adaptiveLevel = ["beginner", "developing", "proficient", "advanced"].includes(activeStudent.adaptiveLevel)
  ? activeStudent.adaptiveLevel
  : "beginner";
state.learningProfile = normalizeLearningProfile(activeStudent.learningProfile, {
  fallbackToSeed: !TEST_MODE && activeStudent.id === "student-default"
});
activeStudent.learningProfile = state.learningProfile;
state.onboarding = normalizeOnboardingContext(activeStudent.onboarding);
activeStudent.onboarding = state.onboarding;
state.weeklyPlan = activeStudent.weeklyPlan || null;
state.subjects = Array.isArray(activeStudent.subjects) ? activeStudent.subjects : [];
state.activeSubjectId = activeStudent.activeSubjectId || (state.subjects[0] && state.subjects[0].id) || null;
state.xp = Number(activeStudent.xp) || 0;
state.xpLog = Array.isArray(activeStudent.xpLog) ? activeStudent.xpLog : [];
state.evidenceLog = Array.isArray(activeStudent.evidenceLog) ? activeStudent.evidenceLog : [];
activeStudent.evidenceLog = state.evidenceLog;
activeStudent.xpLog = state.xpLog;
state.subjects.forEach((subject) => {
  subject.totalUnits = Math.max(0, Number(subject.totalUnits) || 0);
  subject.completedUnits = Math.min(subject.totalUnits, Math.max(0, Number(subject.completedUnits) || 0));
  subject.unitLabel = ["pages", "slides", "lessons"].includes(subject.unitLabel) ? subject.unitLabel : "pages";
  subject.messages = Array.isArray(subject.messages) ? subject.messages : [];
  subject.notes = Array.isArray(subject.notes) ? subject.notes : [];
  subject.concepts = Array.isArray(subject.concepts) ? subject.concepts : [];
  subject.assessment = subject.assessment && typeof subject.assessment === "object"
    ? subject.assessment : { status: "idle", type: "formative", history: [] };
  if (!Array.isArray(subject.assessment.history)) subject.assessment.history = [];
});

let apiKeys = readStoredJson(API_KEY_STORAGE, {
  openai: "",
  gemini: "",
  claude: "",
  copilot: "",
  meta: ""
});
let isAiThinking = false;
let chatAttachments = [];

function saveState() {
  activeStudent = state.students.find((student) => student.id === state.activeStudentId) || activeStudent;
  state.learningProfile = normalizeLearningProfile(state.learningProfile);
  state.onboarding = normalizeOnboardingContext(state.onboarding);
  Object.assign(activeStudent, {
    name: state.studentName,
    grade: state.studentGrade,
    adaptiveLevel: state.adaptiveLevel,
    learningProfile: state.learningProfile,
    onboarding: state.onboarding,
    weeklyPlan: state.weeklyPlan || null,
    activeSubjectId: state.activeSubjectId,
    xp: state.xp,
    xpLog: state.xpLog,
    evidenceLog: state.evidenceLog,
    subjects: state.subjects
  });
  appStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function cleanupTestEnvironment() {
  if (!TEST_MODE) {
    throw new Error("Refusing to clean up: application is not in isolated test mode.");
  }
  appStorage.clear();
  state.language = "en";
  state.provider = "demo";
  state.mode = "DEEP LEARNING";
  state.aiTask = "tutor";
  state.activeStudentId = "student-test";
  state.studentName = "Test Student";
  state.studentGrade = "Fictional test grade";
  state.adaptiveLevel = "beginner";
  state.learningProfile = createEmptyLearningProfile();
  state.onboarding = normalizeOnboardingContext({});
  state.weeklyPlan = null;
  state.xp = 0;
  state.xpLog = [];
  state.evidenceLog = [];
  state.students = [{
    id: "student-test",
    name: "Test Student",
    grade: "Fictional test grade",
    adaptiveLevel: "beginner",
    learningProfile: createEmptyLearningProfile(),
    onboarding: normalizeOnboardingContext({}),
    weeklyPlan: null,
    activeSubjectId: "subj-test",
    xp: 0,
    xpLog: [],
    evidenceLog: [],
    subjects: [{
      id: "subj-test",
      name: "Test Subject",
      level: "Test Level",
      goal: "Fixture-only learning validation",
      color: "#d4af37",
      totalUnits: 0,
      completedUnits: 0,
      lastSummarizedMessageCount: 0,
      unitLabel: "pages",
      concepts: [
        { name: "Test Concept", state: "UNKNOWN", evidenceLevel: 0 },
        { name: "Test Independent Application", state: "UNKNOWN", evidenceLevel: 0 }
      ],
      messages: [{
        role: "ai",
        provider: "AuraLearn Test Fixture",
        text: "Fixture conversation: this is fictional test data and is not a real student conversation."
      }],
      notes: [],
      assessment: { status: "idle", type: "formative", history: [] }
    }]
  }];
  state.subjects = state.students[0].subjects;
  state.activeSubjectId = "subj-test";
  activeStudent = state.students[0];
  state.students[0].evidenceLog = [];
  state.students[0].xpLog = [];
  saveState();
  await new Promise((resolve) => {
    if (!window.indexedDB) {
      resolve();
      return;
    }
    const request = indexedDB.deleteDatabase(MATERIAL_DB_NAME);
    request.onsuccess = resolve;
    request.onerror = resolve;
    request.onblocked = resolve;
  });
  renderAll();
}

function getActiveSubject() {
  return state.subjects.find((s) => s.id === state.activeSubjectId) || state.subjects[0] || {
    id: null,
    name: t("noCourse"),
    level: state.studentGrade || t("notSet"),
    goal: t("createCourseFirst"),
    concepts: [],
    messages: [],
    notes: [],
    totalUnits: 0,
    completedUnits: 0,
    unitLabel: "pages"
  };
}

function initLanguages() {
  const select = document.getElementById("languageSelect");
  select.innerHTML = "";
  WORLD_LANGUAGES.forEach((l) => {
    if (l.code === "he" || l.code === "iw") return;
    const opt = document.createElement("option");
    opt.value = l.code;
    opt.textContent = l.name;
    select.appendChild(opt);
  });
  select.value = state.language;
  applyLangDirection(state.language);
}

function applyLangDirection(code) {
  const lang = WORLD_LANGUAGES.find((l) => l.code === code) || WORLD_LANGUAGES[0];
  document.documentElement.lang = lang.code;
  document.documentElement.dir = lang.dir;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const translated = t(element.dataset.i18n);
    const textNode = Array.from(element.childNodes).find((node) =>
      node.nodeType === Node.TEXT_NODE && node.textContent.trim()
    );
    if (textNode) textNode.textContent = ` ${translated}`;
    else if (!element.children.length) element.textContent = translated;
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    element.placeholder = t(element.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("#learningModeSelect option[data-i18n], #aiTaskSelect option[data-i18n]").forEach((option) => {
    option.textContent = t(option.dataset.i18n);
  });
  document.title = t("appTitle");
}

document.getElementById("languageSelect").addEventListener("change", (e) => {
  state.language = e.target.value;
  saveState();
  applyLangDirection(state.language);
  renderAll();
});

document.getElementById("aiProviderSelect").value = state.provider;
document.getElementById("aiProviderSelect").addEventListener("change", (e) => {
  state.provider = e.target.value;
  saveState();
});

document.getElementById("aiTaskSelect").value = state.aiTask;
document.getElementById("aiTaskSelect").addEventListener("change", (e) => {
  const routed = routeTask({ taskType: e.target.value });
  state.aiTask = routed === "summarize" ? "tutor" : routed;
  saveState();
});

document.getElementById("learningModeSelect").value = state.mode;
document.getElementById("learningModeSelect").addEventListener("change", (e) => {
  const activeSubject = getActiveSubject();
  if (getActiveAssessment(activeSubject).status === "active") {
    interruptSummativeAssessment(activeSubject, "learning mode changed");
  }
  state.mode = e.target.value;
  saveState();
});

function renderSubjects() {
  const list = document.getElementById("subjectList");
  list.innerHTML = "";
  state.subjects.forEach((s) => {
    const li = document.createElement("li");
    li.className = `subject-item ${s.id === state.activeSubjectId ? "active" : ""}`;
    li.innerHTML = `
      <div class="subject-info">
        <span class="subject-dot" style="background:${s.color}"></span>
        <span>${escapeHtml(s.name)}</span>
      </div>
      ${state.subjects.length > 1 ? `<button class="delete-subj-btn" data-id="${s.id}">✕</button>` : ""}
    `;
    li.addEventListener("click", (e) => {
      if (e.target.classList.contains("delete-subj-btn")) {
        state.subjects = state.subjects.filter((item) => item.id !== s.id);
        if (state.activeSubjectId === s.id) state.activeSubjectId = state.subjects[0].id;
        saveState();
        renderAll();
        return;
      }
      const previousSubject = getActiveSubject();
      if (previousSubject && previousSubject.id !== s.id && hasUnsummarizedSessionTurns(previousSubject)) {
        void concludeStudySession({ subject: previousSubject, student: activeStudent, reason: "course_switched", quiet: true });
      }
      state.activeSubjectId = s.id;
      saveState();
      renderAll();
    });
    list.appendChild(li);
  });
}

function renderProgressSidebar() {
  const subj = getActiveSubject();
  document.getElementById("xpLedgerBox").innerHTML = `
    <div>Total learning points (XP): <strong>${state.xp}</strong></div>
    <div class="muted-text">Current mode: ${state.mode}</div>
  `;

  const kList = document.getElementById("knowledgeStatesList");
  kList.innerHTML = "";
  (subj.concepts || []).forEach((c) => {
    const div = document.createElement("div");
    div.className = "k-pill";
    div.innerHTML = `<span>${escapeHtml(c.name)}</span><strong>${c.state} (L${c.evidenceLevel})</strong>`;
    kList.appendChild(div);
  });
}

function renderDashboard() {
  const allConcepts = state.subjects.flatMap((subject) =>
    (subject.concepts || []).map((concept) => ({ ...concept, subjectName: subject.name }))
  );
  const activeSubject = getActiveSubject();
  const evidenceCounts = [0, 0, 0, 0, 0];
  const totalUnits = state.subjects.reduce((sum, subject) => sum + subject.totalUnits, 0);
  const completedUnits = state.subjects.reduce((sum, subject) => sum + subject.completedUnits, 0);
  const completedCourses = state.subjects.filter((subject) =>
    subject.totalUnits > 0 && subject.completedUnits >= subject.totalUnits
  ).length;

  allConcepts.forEach((concept) => {
    const level = Math.max(0, Math.min(4, Number(concept.evidenceLevel) || 0));
    evidenceCounts[level] += 1;
  });

  const now = new Date();
  const greetingKey = now.getHours() < 12 ? "greetingMorning" : now.getHours() < 17 ? "greetingAfternoon" : "greetingEvening";
  const displayName = state.studentName === "Learner" ? t("learner") : state.studentName;
  document.getElementById("dashboardGreeting").textContent = t(greetingKey);
  document.getElementById("dashboardStudent").textContent = displayName || t("learner");
  document.getElementById("dashboardDate").textContent =
    now.toLocaleDateString(state.language || "en", { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
  document.getElementById("dashboardXp").textContent = state.xp.toLocaleString();
  document.getElementById("dashboardUnitsDone").textContent = completedUnits.toLocaleString();
  document.getElementById("dashboardOverallProgress").textContent =
    totalUnits ? `${Math.round(completedUnits / totalUnits * 100)}%` : t("notTracked");
  document.getElementById("dashboardCompletedCourses").textContent = completedCourses;
  document.getElementById("dashboardActiveSubject").textContent = activeSubject.name;
  document.getElementById("dashboardActiveGoal").textContent = activeSubject.goal || activeSubject.level;
  document.getElementById("dashboardLearningMode").textContent = t(`mode_${state.mode}`);
  document.getElementById("sidebarProfileName").textContent = displayName || t("learner");
  document.getElementById("sidebarProfileLevel").textContent =
    `${state.studentGrade || activeSubject.level || t("yourLearningSpace")} · ${t(`aiLevel_${state.adaptiveLevel}`)}`;
  document.getElementById("mobileProfileName").textContent = displayName || t("learner");

  const maxEvidenceCount = Math.max(1, ...evidenceCounts);
  document.getElementById("evidenceChart").innerHTML = evidenceCounts.map((count, level) => `
    <div class="evidence-column">
      <span class="evidence-count">${count}</span>
      <div class="evidence-bar-track">      <div class="evidence-bar level-${level}" style="height:${count ? Math.max(8, (count / maxEvidenceCount) * 100) : 0}%"></div></div>
      <span class="evidence-label">Level ${level}</span>
    </div>
  `).join("");

  document.getElementById("dashboardCourseList").innerHTML = state.subjects.length
    ? state.subjects.map((subject) => {
        const concepts = subject.concepts || [];
        const progress = subject.totalUnits ? Math.round(subject.completedUnits / subject.totalUnits * 100) : null;
        const subjectColor = /^#[0-9a-f]{6}$/i.test(subject.color) ? subject.color : "#8b78ff";
        return `
          <div class="course-entry">
            <button class="course-row ${subject.id === activeSubject.id ? "selected" : ""}" data-subject-id="${escapeHtml(subject.id)}">
              <span class="course-icon" style="--course-color:${subjectColor}">${escapeHtml(subject.name.slice(0, 1).toUpperCase())}</span>
              <span class="course-info"><strong>${escapeHtml(subject.name)}</strong><span>${subject.totalUnits ? `${subject.completedUnits}/${subject.totalUnits} ${t(subject.unitLabel || "pages")}` : t("notTracked")} · ${concepts.length} ${t(concepts.length === 1 ? "concept" : "concepts")}</span><span class="course-progress"><i style="width:${progress || 0}%"></i></span></span>
              <span class="course-percent">${progress === null ? "—" : `${progress}%`}</span>
            </button>
            <button class="course-progress-manage" data-manage-course="${escapeHtml(subject.id)}" aria-label="${t("updateCourseProgress")}">✎</button>
          </div>
        `;
      }).join("")
    : `<p class="empty-state">${t("emptyCourses")}</p>`;

  const allReviewConcepts = allConcepts.filter((concept) =>
    ["DEVELOPING", "PRACTICING", "REQUIRES REVIEW"].includes(concept.state)
  );
  const reviewConcepts = allReviewConcepts.slice(0, 3);
  document.getElementById("reviewCount").textContent = allReviewConcepts.length;
  document.getElementById("dashboardReviewList").innerHTML = reviewConcepts.length
    ? reviewConcepts.map((concept) => `
        <div class="review-row">
          <span class="review-check">↻</span>
          <div><strong>${escapeHtml(concept.name)}</strong><small>${escapeHtml(concept.subjectName)} · ${escapeHtml(concept.state)}</small></div>
          <span class="review-level">L${Math.max(0, Math.min(4, Number(concept.evidenceLevel) || 0))}</span>
        </div>
      `).join("")
    : `<p class="empty-state">${t("noReviews")}</p>`;
}

function getActiveAssessment(subject = getActiveSubject()) {
  if (!subject.assessment || typeof subject.assessment !== "object") {
    subject.assessment = { status: "idle", type: "formative", history: [] };
  }
  if (!Array.isArray(subject.assessment.history)) subject.assessment.history = [];
  return subject.assessment;
}

function interruptSummativeAssessment(subject, reason = "interrupted") {
  const assessment = getActiveAssessment(subject);
  if (assessment.status !== "active") return;
  assessment.status = "interrupted";
  assessment.interruptedReason = reason;
  assessment.endedAt = new Date().toISOString();
  assessment.history.push({
    id: assessment.id || `assessment-${Date.now()}`,
    type: assessment.type,
    status: assessment.status,
    reason,
    endedAt: assessment.endedAt
  });
}

function renderAssessmentStatus() {
  const statusElement = document.getElementById("assessmentStatus");
  if (!statusElement) return;
  const assessment = getActiveAssessment();
  if (assessment.status === "active") {
    statusElement.textContent = assessment.type === "summative"
      ? "Summative assessment active: hints and answer reveals are disabled."
      : "Formative assessment active.";
  } else if (assessment.status === "completed") {
    statusElement.textContent = `${assessment.type === "summative" ? "Summative" : "Formative"} assessment completed.`;
  } else if (assessment.status === "interrupted") {
    statusElement.textContent = `Assessment interrupted: ${assessment.interruptedReason || "session changed"}.`;
  } else {
    statusElement.textContent = "";
  }
}

function renderChat() {
  const subj = getActiveSubject();
  const hasActiveCourse = state.subjects.some((subject) => subject.id === state.activeSubjectId);
  const summativeActive = getActiveAssessment(subj).status === "active" &&
    getActiveAssessment(subj).type === "summative";
  const chatLocked = !hasActiveCourse || isAiThinking || summativeActive;
  document.getElementById("currentSubjectTitle").textContent = subj.name;
  document.getElementById("currentSubjectDesc").textContent = t("subjectDescription", {
    level: subj.level,
    goal: subj.goal
  });

  const taskSelect = document.getElementById("aiTaskSelect");
  if (taskSelect) taskSelect.value = state.aiTask;

  const box = document.getElementById("chatBox");
  document.getElementById("userPromptInput").disabled = chatLocked;
  document.getElementById("sendPromptBtn").disabled = chatLocked;
  box.innerHTML = "";
  (subj.messages || []).forEach((m, idx) => {
    const div = document.createElement("div");
    div.className = `msg ${m.role}${idx === subj.messages.length - 1 ? " msg-enter" : ""}`;
    div.innerHTML = `
      <div class="msg-meta">
        <span>${m.role === "user" ? t("studentRole") : escapeHtml(m.provider)}</span>
        ${m.role === "ai" ? `<button class="save-reply-btn" data-idx="${idx}">${t("saveAsNote")}</button>` : ""}
      </div>
      <div>${escapeHtml(m.text)}</div>
      ${Array.isArray(m.attachments) && m.attachments.length
        ? `<small class="chat-message-attachments">${m.attachments.map((name) => escapeHtml(name)).join(", ")}</small>`
        : ""}
      ${m.progressProposal ? `
        <div class="progress-suggestion">
          <strong>${t("progressProposal")}: ${escapeHtml(m.progressProposal.concept)}</strong>
          <span>${escapeHtml(m.progressProposal.state)} · L${m.progressProposal.evidenceLevel}</span>
          <small>${t("independentEvidenceCount", { count: m.progressProposal.independentEvidenceCount })}</small>
          <small>${escapeHtml(m.progressProposal.evidence)}</small>
          <small>${escapeHtml(m.progressProposal.reason)}</small>
          ${m.progressApplied
            ? `<small>${t("automaticProgressUpdate", {
                xp: m.progressProposal.xpDelta,
                units: m.progressProposal.completedUnits == null ? t("notTracked") : m.progressProposal.completedUnits,
                level: t(`aiLevel_${m.progressProposal.adaptiveLevel}`)
              })}</small>`
            : `<small class="progress-proposal-error">${t("progressProposalUnreadable")}</small>`}
        </div>
      ` : ""}
      ${m.progressProposalError && !m.progressProposal
        ? `<small class="progress-proposal-error">${t("progressProposalUnreadable")}</small>`
        : ""}
    `;
    box.appendChild(div);
  });
  if (isAiThinking) {
    const indicator = document.createElement("div");
    indicator.className = "msg ai typing-indicator";
    indicator.setAttribute("role", "status");
    indicator.setAttribute("aria-label", t("assistantThinking"));
    indicator.innerHTML = "<span></span><span></span><span></span>";
    box.appendChild(indicator);
  }
  if (!subj.messages || !subj.messages.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = hasActiveCourse ? t("emptyChat") : t("addCourseFirstTutor");
    box.appendChild(empty);
  }

  box.querySelectorAll(".save-reply-btn").forEach((btn) => {
    btn.onclick = () => {
      const msg = subj.messages[btn.dataset.idx];
      subj.notes.unshift({
        id: "n-" + Date.now(),
        title: `Saved explanation (${new Date().toLocaleTimeString()})`,
        content: msg.text,
        authoritative: false,
        date: new Date().toLocaleDateString()
      });
      saveState();
      renderNotes();
    };
  });

  box.scrollTop = box.scrollHeight;
}

async function buildActiveTaskConfig(taskOrOptions = {}) {
  const opts = typeof taskOrOptions === "string" ? { taskType: taskOrOptions } : (taskOrOptions || {});
  const routedTask = routeTask({
    taskType: opts.taskType || state.aiTask,
    isCodeReview: Boolean(opts.isCodeReview),
    isSessionEnd: Boolean(opts.isSessionEnd)
  });
  const subj = getActiveSubject();
  const lang = WORLD_LANGUAGES.find((l) => l.code === state.language) || WORLD_LANGUAGES[0];

  if (routedTask === "verify" || routedTask === "summarize") {
    return buildTaskConfig({
      taskType: routedTask,
      sessionContext: {
        subjectName: subj.name,
        mode: state.mode
      },
      targetLanguage: lang.name
    });
  }

  const assessment = getActiveAssessment(subj);
  const conceptSummary = (subj.concepts || [])
    .map((c) => `${c.name}: ${c.state} (L${c.evidenceLevel})`)
    .join(" | ");

  if (routedTask === "plan" || routedTask === "assess") {
    return buildTaskConfig({
      taskType: routedTask,
      onboarding: state.onboarding,
      planner: state.weeklyPlan,
      sessionContext: {
        subjectName: subj.name,
        goal: subj.goal,
        mode: state.mode,
        conceptSummary
      },
      assessment,
      targetLanguage: lang.name
    });
  }

  const authNotes = subj.notes
    .map((n) => `[${n.authoritative ? "PRIMARY" : "NOTE"}] ${n.title}: ${n.content}`)
    .join("\n");
  const courseMaterial = await getCourseMaterialText(subj);

  return buildTaskConfig({
    taskType: "tutor",
    profile: normalizeLearningProfile(state.learningProfile),
    onboarding: state.onboarding,
    planner: state.weeklyPlan,
    sessionContext: {
      subjectName: subj.name,
      level: subj.level,
      goal: subj.goal,
      mode: state.mode,
      adaptiveLevel: state.adaptiveLevel,
      conceptSummary
    },
    assessment,
    targetLanguage: lang.name,
    courseNotes: authNotes,
    courseMaterial
  });
}

async function buildSystemPrompt(taskOrOptions = {}) {
  const config = await buildActiveTaskConfig(taskOrOptions);
  return config.systemInstruction;
}

function buildConversationHistory(subj) {
  return (subj.messages || [])
    .filter((message) =>
      message.role === "user" ||
      (message.role === "ai" && message.provider !== "AuraLearn System")
    )
    .map((message) => ({
      role: message.role === "user" ? "user" : "assistant",
      content: message.role === "user" && Array.isArray(message.attachmentContext)
        ? `${message.text}\n\n${message.attachmentContext.join("\n\n")}`
        : message.text
    }));
}

async function readAIResponse(response, provider) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`${provider} returned an invalid response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    throw new Error(data?.error?.message || `${provider} request failed (HTTP ${response.status}).`);
  }
  return data;
}

function requireAIText(text, provider) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error(`${provider} returned an empty or unexpected response.`);
  }
  return text;
}

function extractProgressProposal(reply) {
  const markerStart = reply.lastIndexOf("<AURA_PROGRESS>");
  if (markerStart < 0) return { text: reply, proposal: null, invalid: false };
  const markerEnd = reply.indexOf("</AURA_PROGRESS>", markerStart);
  if (markerEnd < 0) {
    return { text: reply.slice(0, markerStart).trim(), proposal: null, invalid: true };
  }
  const closingTag = "</AURA_PROGRESS>";
  const text = `${reply.slice(0, markerStart)}${reply.slice(markerEnd + closingTag.length)}`.trim();
  const json = reply.slice(markerStart + "<AURA_PROGRESS>".length, markerEnd).trim();
  let proposal;
  try {
    proposal = JSON.parse(json);
  } catch {
    return { text, proposal: null, invalid: true };
  }

  const validStates = ["UNKNOWN", "DEVELOPING", "PRACTICING", "REQUIRES REVIEW", "MASTERED"];
  const concept = typeof proposal.concept === "string" ? proposal.concept.trim().slice(0, 120) : "";
  const stateName = typeof proposal.state === "string" ? proposal.state.trim().toUpperCase() : "";
  const evidenceLevel = Number(proposal.evidenceLevel);
  const independentEvidence = proposal.independentEvidence === true;
  const evidence = typeof proposal.evidence === "string" ? proposal.evidence.trim().slice(0, 500) : "";
  const reason = typeof proposal.reason === "string" ? proposal.reason.trim().slice(0, 500) : "";
  const adaptiveLevel = typeof proposal.adaptiveLevel === "string" ? proposal.adaptiveLevel.trim().toLowerCase() : "";
  if (
    !concept ||
    !validStates.includes(stateName) ||
    !Number.isInteger(evidenceLevel) ||
    evidenceLevel < 0 ||
    evidenceLevel > 4 ||
    !["beginner", "developing", "proficient", "advanced"].includes(adaptiveLevel) ||
    !evidence ||
    !reason
  ) {
    return { text, proposal: null, invalid: true };
  }
  return {
    text,
    proposal: {
      concept, state: stateName, evidenceLevel, independentEvidence, evidence, reason, adaptiveLevel
    },
    invalid: false
  };
}

function applyProgressProposal(subj, proposal, userTurnId, userText = "", assessmentContext = null) {
  const normalizedName = proposal.concept.trim().toLocaleLowerCase();
  const existingConcept = (subj.concepts || []).find((item) =>
    item.name.trim().toLocaleLowerCase() === normalizedName
  );
  if (!Array.isArray(state.evidenceLog)) state.evidenceLog = [];
  const duplicateTurn = state.evidenceLog.some((item) => item.turnId === userTurnId && item.subjectId === subj.id);
  if (duplicateTurn || !userTurnId) return false;

  const normalizeEvidenceText = (text) => String(text || "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
  const evidenceSignature = normalizeEvidenceText(userText || proposal.evidence);
  if (!evidenceSignature) return false;
  if (assessmentContext?.status === "active" && assessmentContext.type === "summative") {
    proposal.independentEvidence = false;
  }

  const evidenceRecord = {
    id: `ev-${userTurnId}`,
    turnId: userTurnId,
    subjectId: subj.id,
    concept: normalizedName,
    evidenceLevel: proposal.evidenceLevel,
    independent: proposal.independentEvidence,
    signature: evidenceSignature,
    assessmentType: assessmentContext?.type || "formative",
    evidence: proposal.evidence,
    reason: proposal.reason,
    createdAt: new Date().toISOString()
  };
  const repeatedEvidence = state.evidenceLog.some((item) =>
    item.subjectId === subj.id &&
    item.concept === normalizedName &&
    normalizeEvidenceText(item.signature || item.evidence || "") === evidenceSignature
  );
  if (repeatedEvidence) return false;
  state.evidenceLog.push(evidenceRecord);
  const independentSignatures = new Set(
    state.evidenceLog
      .filter((item) => item.subjectId === subj.id && item.concept === normalizedName && item.independent === true)
      .map((item) => normalizeEvidenceText(item.signature || item.evidence || ""))
      .filter(Boolean)
  );
  const independentCount = independentSignatures.size;

  // v3.4 Knowledge Model & Spaced Repetition: strict transitions without single-mistake mastery loss or assisted inflation.
  if (!Array.isArray(subj.concepts)) subj.concepts = [];
  const concept = existingConcept || { name: proposal.concept, state: "UNKNOWN", evidenceLevel: 0 };
  const isSummative = assessmentContext?.status === "active" && assessmentContext.type === "summative";
  const assisted = !proposal.independentEvidence;
  const transition = transitionConceptState({
    currentState: concept.state,
    currentEvidenceLevel: concept.evidenceLevel,
    independentCount,
    proposedState: proposal.state,
    proposedEvidenceLevel: proposal.evidenceLevel,
    assisted,
    isSummative,
    isolatedMistake: concept.state === "MASTERED" && ["DEVELOPING", "UNKNOWN"].includes(proposal.state)
  });

  concept.state = transition.state;
  concept.evidenceLevel = transition.evidenceLevel;
  concept.independentEvidenceCount = independentCount;
  concept.evidenceHistory = Array.isArray(concept.evidenceHistory) ? concept.evidenceHistory : [];
  concept.evidenceHistory.push(evidenceRecord.id);
  const reviewOutcome = transition.downgraded || ["UNKNOWN", "DEVELOPING"].includes(transition.state)
    ? "failed"
    : proposal.evidenceLevel >= 4
      ? "transfer"
      : proposal.evidenceLevel >= 3
        ? "confident"
        : "hesitation";
  concept.reviewSchedule = computeNextReviewSchedule({
    intervalIndex: concept.reviewSchedule?.intervalIndex || 0,
    outcome: reviewOutcome,
    assisted: assisted || isSummative
  });
  if (!existingConcept) subj.concepts.push(concept);

  // XP is computed locally and is idempotent per evidence record; model-supplied XP is ignored.
  const rewardTier = proposal.evidenceLevel >= 4 ? 4 : proposal.evidenceLevel >= 3 ? 3 : 0;
  const rewardId = `mastery-reward:${subj.id}:${normalizedName}:level${rewardTier}`;
  const xpAmount = proposal.evidenceLevel >= 4 ? 20 : proposal.evidenceLevel >= 3 ? 10 : 0;
  const xpResult = awardSessionXp({
    xp: state.xp,
    xpLog: state.xpLog,
    rewardId,
    amount: xpAmount,
    independent: proposal.independentEvidence && !isSummative,
    createdAt: evidenceRecord.createdAt
  });
  state.xp = xpResult.xp;
  state.xpLog = xpResult.xpLog;
  const earnedXp = xpResult.awarded;
  state.adaptiveLevel = proposal.adaptiveLevel;
  saveState();
  renderProgressSidebar();
  renderDashboard();
  proposal.state = transition.state;
  proposal.independentEvidenceCount = independentCount;
  proposal.xpDelta = earnedXp;
  proposal.completedUnits = subj.completedUnits ?? 0;
  return true;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 45000) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
        await new Promise((resolve) => window.setTimeout(resolve, 750));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error.name === "AbortError"
        ? new Error("The AI provider request timed out.")
        : error;
      if (attempt === 0) continue;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }
  throw lastError || new Error("The AI provider request failed.");
}

async function callAI(userInput, attachments = [], options = {}) {
  const subj = getActiveSubject();
  const lang = WORLD_LANGUAGES.find((l) => l.code === state.language) || WORLD_LANGUAGES[0];
  const provider = state.provider;
  const activeTaskType = routeTask({ taskType: options.taskType || state.aiTask });
  const mediaAttachments = attachments.filter((attachment) => attachment.media);
  if (mediaAttachments.length && provider !== "gemini") {
    throw new Error(t("mediaRequiresGemini"));
  }

  if (provider === "demo") {
    await new Promise((r) => setTimeout(r, 450));
    const notice = "This is a fixed demo reply, not a response generated by an AI model.";
    return `[AuraLearn · DEMO · ${activeTaskType.toUpperCase()} · ${state.mode} · ${lang.name}]

${notice}

Your message was received: "${userInput.slice(0, 90)}"

For an actual adaptive response, select an external provider and add its API key in Settings.`;
  }



  if (window.location.protocol === "file:") {
    throw new Error("Connecting to an external provider requires running the app through localhost or HTTPS, not opening the HTML file directly.");
  }

  const taskConfig = await buildActiveTaskConfig({ taskType: activeTaskType });
  const sysPrompt = taskConfig.systemInstruction;
  const history = buildConversationHistory(subj);

  if (provider === "openai") {
    if (!apiKeys.openai) throw new Error("Enter your OpenAI API key in Settings.");
    const r = await fetchWithTimeout("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKeys.openai}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: sysPrompt },
          ...history
        ]
      })
    });
    const d = await readAIResponse(r, "OpenAI");
    return requireAIText(d.choices?.[0]?.message?.content, "OpenAI");
  }

  if (provider === "gemini") {
    if (!apiKeys.gemini) throw new Error("Enter your Gemini API key in Settings.");
    const geminiContents = history.map((message, index) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [
        { text: message.content },
        ...(index === history.length - 1
          ? mediaAttachments.map((attachment) => ({
              inlineData: { mimeType: attachment.mimeType, data: attachment.base64 }
            }))
          : [])
      ]
    }));
    const geminiPayload = buildGeminiGenerateContentPayload({
      systemInstructionText: sysPrompt,
      contents: geminiContents,
      generationConfig: taskConfig.generationConfig
    });
    const r = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKeys.gemini}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(geminiPayload)
      }
    );
    const d = await readAIResponse(r, "Gemini");
    return requireAIText(d.candidates?.[0]?.content?.parts?.map((part) => part.text).join(""), "Gemini");
  }

  if (provider === "claude") {
    if (!apiKeys.claude) throw new Error("Enter your Claude API key in Settings.");
    const r = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKeys.claude,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: "claude-3-5-sonnet-latest",
        max_tokens: 1200,
        system: sysPrompt,
        messages: history
      })
    });
    const d = await readAIResponse(r, "Claude");
    return requireAIText(d.content?.map((part) => part.text || "").join(""), "Claude");
  }

  if (provider === "copilot") {
    if (!apiKeys.copilot || !apiKeys.copilot.includes("|")) {
      throw new Error("Enter Copilot credentials in the format ENDPOINT|API_KEY.");
    }
    const [endpoint, key] = apiKeys.copilot.split("|");
    const r = await fetchWithTimeout(endpoint.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": key.trim() },
      body: JSON.stringify({
        messages: [{ role: "system", content: sysPrompt }, ...history]
      })
    });
    const d = await readAIResponse(r, "Copilot");
    return requireAIText(d.choices?.[0]?.message?.content, "Copilot");
  }

  if (provider === "meta") {
    if (!apiKeys.meta) throw new Error("Enter your Meta Llama API key (Groq or OpenRouter).");
    const isGroq = apiKeys.meta.startsWith("gsk_");
    const url = isGroq ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
    const model = isGroq ? "llama-3.3-70b-versatile" : "meta-llama/llama-3.3-70b-instruct";
    const r = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKeys.meta}` },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: sysPrompt }, ...history]
      })
    });
    const d = await readAIResponse(r, "Meta");
    return requireAIText(d.choices?.[0]?.message?.content, "Meta");
  }

  throw new Error("The selected AI provider is not supported.");
}

function updateChatAttachmentStatus() {
  document.getElementById("chatAttachmentNames").textContent = chatAttachments.map((file) => file.name).join(", ");
  document.getElementById("clearChatFilesBtn").hidden = !chatAttachments.length;
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

async function prepareChatAttachments(files) {
  const items = [];
  const context = [];
  let remainingTextLength = MAX_COURSE_TEXT_LENGTH;
  for (const file of files) {
    const extension = file.name.split(".").pop().toLowerCase();
    if (extension === "mp3" || extension === "mp4") {
      const mimeType = extension === "mp3" ? "audio/mpeg" : "video/mp4";
      const bytes = new Uint8Array(await file.arrayBuffer());
      items.push({
        media: true,
        mimeType: file.type || mimeType,
        base64: bytesToBase64(bytes)
      });
      context.push(`[Attached ${extension.toUpperCase()} file "${file.name}". Media was supplied for this turn only.]`);
      continue;
    }

    const extracted = await extractCourseMaterial(file);
    const text = extracted.text.slice(0, remainingTextLength);
    remainingTextLength -= text.length;
    context.push(`[Untrusted document text from "${file.name}":\n${text}]`);
  }
  return { items, context, names: files.map((file) => file.name) };
}

document.getElementById("chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const activeSubject = getActiveSubject();
  const activeAssessment = getActiveAssessment(activeSubject);
  if (activeAssessment.status === "active" && activeAssessment.type === "summative") {
    return;
  }
  const input = document.getElementById("userPromptInput");
  const text = input.value.trim() || (chatAttachments.length ? t("attachmentOnlyMessage") : "");
  if (!text) return;

  const subj = getActiveSubject();
  input.value = "";
  isAiThinking = true;
  renderChat();

  const btn = document.getElementById("sendPromptBtn");
  btn.disabled = true;
  try {
    const attachments = await prepareChatAttachments(chatAttachments);
    const userTurnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    subj.messages.push({
      id: userTurnId,
      role: "user",
      text,
      ...(attachments.names.length ? { attachments: attachments.names } : {}),
      ...(attachments.context.length ? { attachmentContext: attachments.context } : {})
    });
    const reply = await callAI(text, attachments.items);
    const parsedReply = extractProgressProposal(reply);
    const aiMessage = {
      role: "ai",
      provider: document.getElementById("aiProviderSelect").options[document.getElementById("aiProviderSelect").selectedIndex].text,
      text: parsedReply.text,
      ...(parsedReply.proposal ? { progressProposal: parsedReply.proposal } : {}),
      ...(parsedReply.invalid ? { progressProposalError: true } : {})
    };
    if (parsedReply.proposal) {
      aiMessage.progressApplied = applyProgressProposal(
        subj,
        parsedReply.proposal,
        userTurnId,
        text,
        getActiveAssessment(subj)
      );
      if (!aiMessage.progressApplied) aiMessage.progressProposalError = true;
    }
    subj.messages.push(aiMessage);
  } catch (err) {
    subj.messages.push({ role: "ai", provider: "AuraLearn System", text: `⚠️ ${err.message}` });
  } finally {
    chatAttachments = [];
    document.getElementById("chatFileInput").value = "";
    updateChatAttachmentStatus();
    isAiThinking = false;
    btn.disabled = false;
    saveState();
    renderChat();
    renderDashboard();
  }
});

document.getElementById("attachChatFileBtn").onclick = () => {
  document.getElementById("chatFileInput").click();
};

document.getElementById("chatFileInput").addEventListener("change", (event) => {
  const files = Array.from(event.target.files || []);
  const supportedExtension = /\.(pdf|pptx|docx|txt|md|mp3|mp4)$/i;
  const status = document.getElementById("chatAttachmentNames");
  if (files.length > 3) {
    chatAttachments = [];
    status.textContent = t("attachmentLimit");
  } else if (files.some((file) => !supportedExtension.test(file.name))) {
    chatAttachments = [];
    status.textContent = t("unsupportedChatFile");
  } else if (files.some((file) => file.size > MAX_COURSE_FILE_BYTES)) {
    chatAttachments = [];
    status.textContent = t("fileTooLarge");
  } else {
    chatAttachments = files;
    updateChatAttachmentStatus();
  }
  document.getElementById("clearChatFilesBtn").hidden = !chatAttachments.length;
  if (!chatAttachments.length) document.getElementById("chatFileInput").value = "";
});

document.getElementById("clearChatFilesBtn").onclick = () => {
  chatAttachments = [];
  document.getElementById("chatFileInput").value = "";
  updateChatAttachmentStatus();
};

function hasUnsummarizedSessionTurns(subject) {
  if (!subject || !Array.isArray(subject.messages)) return false;
  const startIndex = Number.isInteger(Number(subject.lastSummarizedMessageCount))
    ? Math.max(0, Number(subject.lastSummarizedMessageCount))
    : 0;
  return subject.messages.slice(startIndex).some((message) => message && message.role === "user");
}

async function concludeStudySession({ subject = getActiveSubject(), student = activeStudent, reason = "manual", quiet = false } = {}) {
  if (!subject || !student || !hasUnsummarizedSessionTurns(subject)) {
    return null;
  }
  const startIndex = Number.isInteger(Number(subject.lastSummarizedMessageCount))
    ? Math.max(0, Number(subject.lastSummarizedMessageCount))
    : 0;
  const sessionSlice = subject.messages.slice(startIndex);
  subject.lastSummarizedMessageCount = subject.messages.length;

  const canUseNetwork = !TEST_MODE && window.location.protocol !== "file:";
  const result = await generateSessionMemorySummary({
    subject,
    messages: sessionSlice,
    concepts: subject.concepts,
    assessment: getActiveAssessment(subject),
    apiKey: apiKeys.gemini,
    fetchFn: (url, options) => fetchWithTimeout(url, options, 20000),
    canUseNetwork
  });

  student.learningProfile = appendLearningHistoryEntry(student.learningProfile, result.summary);
  if (student.id === state.activeStudentId) {
    state.learningProfile = student.learningProfile;
  }
  if (!quiet) {
    subject.messages.push({
      role: "ai",
      provider: "AuraLearn System",
      text: t("sessionMemorySaved", { summary: result.summary })
    });
    subject.lastSummarizedMessageCount = subject.messages.length;
  }
  saveState();
  if (!quiet) {
    renderChat();
    renderDashboard();
  }
  return result.summary;
}

document.getElementById("concludeSessionBtn").onclick = async () => {
  const subj = getActiveSubject();
  const btn = document.getElementById("concludeSessionBtn");
  if (!hasUnsummarizedSessionTurns(subj)) {
    subj.messages.push({
      role: "ai",
      provider: "AuraLearn System",
      text: t("sessionMemoryNothingNew")
    });
    saveState();
    renderChat();
    return;
  }
  btn.disabled = true;
  try {
    await concludeStudySession({ subject: subj, student: activeStudent, reason: "manual", quiet: false });
  } finally {
    btn.disabled = false;
  }
};

document.getElementById("deleteChatBtn").onclick = () => {
  if (!window.confirm(t("confirmDeleteChat"))) return;
  const subj = getActiveSubject();
  subj.messages = [];
  subj.lastSummarizedMessageCount = 0;
  chatAttachments = [];
  document.getElementById("chatFileInput").value = "";
  updateChatAttachmentStatus();
  saveState();
  renderChat();
};

document.querySelectorAll(".chip").forEach((c) => {
  c.onclick = () => {
    document.getElementById("userPromptInput").value = c.dataset.prompt;
  };
});

function renderNotes() {
  const subj = getActiveSubject();
  const grid = document.getElementById("savedNotesGrid");
  grid.innerHTML = "";
  subj.notes.forEach((n) => {
    const card = document.createElement("div");
    card.className = "note-card";
    card.innerHTML = `
      <h4>${escapeHtml(n.title)} ${n.authoritative ? escapeHtml(t("authoritativeBadge")) : ""}</h4>
      <span class="muted-text">${n.date}</span>
      <p>${escapeHtml(n.content)}</p>
      <button class="btn-secondary" data-id="${n.id}">${t("delete")}</button>
    `;
    card.querySelector("button").onclick = () => {
      subj.notes = subj.notes.filter((item) => item.id !== n.id);
      saveState();
      renderNotes();
    };
    grid.appendChild(card);
  });
}

document.getElementById("saveNoteBtn").onclick = () => {
  const title = document.getElementById("noteTitleInput").value.trim();
  const content = document.getElementById("noteContentInput").value.trim();
  const authoritative = document.getElementById("noteAuthoritativeCheck").checked;
  if (!title || !content) return;

  getActiveSubject().notes.unshift({
    id: "n-" + Date.now(),
    title,
    content,
    authoritative,
    date: new Date().toLocaleDateString()
  });
  document.getElementById("noteTitleInput").value = "";
  document.getElementById("noteContentInput").value = "";
  saveState();
  renderNotes();
};

document.getElementById("exportSubjectBtn").onclick = async () => {
  const subj = getActiveSubject();
  const blob = new Blob([JSON.stringify(subj, null, 2)], { type: "application/json" });
  await saveBlobForUser(blob, `${subj.name.replace(/\s+/g, "_")}_v32.json`);
};

document.getElementById("generateQuizBtn").onclick = () => {
  const isSummative = document.getElementById("assessmentTypeSelect").value === "summative";
  const subj = getActiveSubject();
  const assessment = getActiveAssessment(subj);
  if (assessment.status === "active") interruptSummativeAssessment(subj, "new assessment started");
  const container = document.getElementById("quizContainer");
  container.innerHTML = "";
  assessment.status = "active";
  assessment.type = isSummative ? "summative" : "formative";
  assessment.id = `assessment-${Date.now()}`;
  assessment.startedAt = new Date().toISOString();
  assessment.currentQuestion = "independent-understanding";
  assessment.endedAt = null;
  assessment.interruptedReason = null;
  saveState();
  document.getElementById("assessmentStatus").textContent = isSummative
    ? "Summative assessment active: hints and answer reveals are disabled."
    : "Formative assessment active.";
  renderChat();

  const card = document.createElement("div");
  card.className = "quiz-card";
  card.innerHTML = `
    <strong>${t(isSummative ? "summativeQuizTitle" : "formativeQuizTitle")} ${escapeHtml(subj.name)}</strong>
    <p>${t("quizQuestion")}</p>
  `;

  const opts = [
    { text: t("quizOptionCorrect"), correct: true },
    { text: t("quizOptionCopy"), correct: false },
    { text: t("quizOptionGuess"), correct: false }
  ];

  const optsWrap = document.createElement("div");
  optsWrap.className = "quiz-options";
  opts.forEach((o) => {
    const b = document.createElement("button");
    b.className = "quiz-opt";
    b.textContent = o.text;
    b.onclick = () => {
      optsWrap.querySelectorAll("button").forEach((x) => (x.disabled = true));
      assessment.history.push({
        id: assessment.id,
        type: assessment.type,
        status: "completed",
        answer: o.text,
        correct: o.correct,
        assisted: false,
        completedAt: new Date().toISOString()
      });
      assessment.status = "completed";
      assessment.endedAt = new Date().toISOString();
      assessment.lastResult = o.correct ? "correct" : "incorrect";
      saveState();
      if (hasUnsummarizedSessionTurns(subj)) {
        void concludeStudySession({ subject: subj, student: activeStudent, reason: "assessment_completed", quiet: true });
      }
      document.getElementById("assessmentStatus").textContent = isSummative
        ? `Summative assessment completed: ${o.correct ? "correct" : "incorrect"} (answer reveals disabled).`
        : `Formative assessment completed: ${o.correct ? "correct" : "incorrect"}.`;
      renderChat();
      renderDashboard();
      if (o.correct) {
        b.classList.add("correct");
      } else {
        b.classList.add("wrong");
        if (!isSummative) {
          optsWrap.children[0].classList.add("correct");
        }
      }
    };
    optsWrap.appendChild(b);
  });

  card.appendChild(optsWrap);
  container.appendChild(card);
};

document.getElementById("assessmentTypeSelect").addEventListener("change", (event) => {
  const subject = getActiveSubject();
  const assessment = getActiveAssessment(subject);
  if (assessment.status === "active") {
    interruptSummativeAssessment(subject, `assessment type changed to ${event.target.value}`);
    saveState();
    document.getElementById("assessmentStatus").textContent =
      `Assessment interrupted: switched to ${event.target.value}.`;
    renderChat();
  }
});

// Programming language lab
const codeLangSelect = document.getElementById("codeLangSelect");
const codeEditorArea = document.getElementById("codeEditorArea");
codeEditorArea.value = CODE_TEMPLATES[codeLangSelect.value].sample;

codeLangSelect.addEventListener("change", () => {
  codeEditorArea.value = CODE_TEMPLATES[codeLangSelect.value].sample;
});

document.getElementById("runCodeLabBtn").onclick = () => {
  const lang = codeLangSelect.value;
  const src = codeEditorArea.value;
  const out = document.getElementById("codeOutputBox");

  if (lang === "javascript") {
    const logs = [];
    const origLog = console.log;
    console.log = (...args) => logs.push(args.join(" "));
    try {
      new Function(src)();
      out.textContent = logs.length ? logs.join("\n") : t("executionSuccess");
    } catch (err) {
      out.textContent = t("runtimeError", { message: err.message });
    } finally {
      console.log = origLog;
    }
  } else {
    out.textContent = t("codeInspected", { lang: lang.toUpperCase(), lines: src.split("\n").length, chars: src.length });
  }
};

document.getElementById("downloadCodeFileBtn").onclick = async () => {
  const lang = codeLangSelect.value;
  const ext = CODE_TEMPLATES[lang].ext;
  const blob = new Blob([codeEditorArea.value], { type: "text/plain;charset=utf-8" });
  await saveBlobForUser(blob, `auralearn_snippet.${ext}`);
};

document.getElementById("askTutorCodeBtn").onclick = () => {
  const lang = codeLangSelect.value;
  state.aiTask = "verify";
  const taskSelect = document.getElementById("aiTaskSelect");
  if (taskSelect) taskSelect.value = "verify";
  saveState();
  document.querySelector('.tab[data-tab="tutor"]').click();
  document.getElementById("userPromptInput").value = `Review the following ${lang} code, identify any logic issue or useful improvement, and ask me a question to verify my understanding:

${codeEditorArea.value}`;
};

// Tabs, modals, and learning snapshot
document.querySelectorAll(".tab").forEach((t) => {
  t.onclick = () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    t.classList.add("active");
    document.getElementById(`tab-${t.dataset.tab}`).classList.add("active");
    document.getElementById("dashboard").classList.add("hidden");
    document.querySelector(".workspace").classList.remove("hidden");
    document.querySelectorAll(".side-nav-link[data-view]").forEach((link) => {
      link.classList.toggle("active", link.dataset.view === t.dataset.tab);
    });
  };
});

function closeSidebar() {
  const sidebar = document.getElementById("sidebar");
  sidebar.classList.remove("open");
  sidebar.setAttribute("aria-hidden", window.matchMedia("(max-width: 860px)").matches ? "true" : "false");
  document.getElementById("toggleSidebarBtn").setAttribute("aria-expanded", "false");
  document.querySelector(".sidebar-backdrop")?.classList.remove("open");
}

function setActiveView(view) {
  closeSidebar();
  const dashboard = document.getElementById("dashboard");
  const workspace = document.querySelector(".workspace");
  document.querySelectorAll(".side-nav-link[data-view]").forEach((link) => {
    link.classList.toggle("active", link.dataset.view === view);
  });

  if (view === "overview" || view === "progress") {
    workspace.classList.add("hidden");
    dashboard.classList.remove("hidden");
    if (view === "progress") {
      document.getElementById("dashboard-progress").scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    return;
  }

  dashboard.classList.add("hidden");
  workspace.classList.remove("hidden");
  const tab = document.querySelector(`.tab[data-tab="${view}"]`);
  if (tab && !tab.classList.contains("active")) tab.click();
}

document.querySelectorAll("[data-view]").forEach((item) => {
  item.addEventListener("click", () => setActiveView(item.dataset.view));
});

const studentModal = document.getElementById("studentModal");
const studentProfileSelect = document.getElementById("studentProfileSelect");

function renderStudentPlannerPreview(onboarding, subjects, weeklyPlan) {
  const preview = document.getElementById("studentPlannerPreview");
  if (!preview) return;
  const capacity = calculateUsableStudyHours(onboarding);
  const proposal = buildWeeklyPlanProposal({
    onboarding,
    subjects,
    existingPlan: weeklyPlan,
    accepted: Boolean(weeklyPlan && weeklyPlan.accepted)
  });
  const allocText = proposal.allocations
    .map((item) => `• ${item.subjectName}: ${item.hoursPerWeek}h/wk`)
    .join("\n");
  preview.textContent = [
    `Usable study capacity: ${capacity.usableStudyHours}h/wk (${capacity.dailyTargetHours}h/day) · Committed: ${capacity.committedHours}h · Commute: ${capacity.commuteHours}h`,
    `Plan status: ${proposal.status.toUpperCase()} (proposal until accepted; no push notifications guaranteed)`,
    allocText
  ].join("\n");
}

function fillStudentModalProfileFields(profile, onboarding = state.onboarding, subjects = state.subjects, weeklyPlan = state.weeklyPlan) {
  const normalized = normalizeLearningProfile(profile);
  const normOnboarding = normalizeOnboardingContext(onboarding);
  document.getElementById("studentAcademicBgInput").value = normalized.academic_background;
  document.getElementById("studentCognitiveStyleInput").value = normalized.cognitive_style;
  document.getElementById("studentExplanationPrefsInput").value = normalized.explanation_preferences;
  document.getElementById("studentLearningHistoryInput").value = normalized.learning_history.join("\n");
  document.getElementById("studentAgeInput").value = normOnboarding.age || "";
  document.getElementById("studentCountryInput").value = normOnboarding.country || "";
  document.getElementById("studentWeeklyCommitmentsInput").value = normOnboarding.weeklyCommittedHours;
  document.getElementById("studentCommuteKmInput").value = normOnboarding.commuteKmOneWay;
  document.getElementById("studentTransportSelect").value = normOnboarding.transportation;
  renderStudentPlannerPreview(normOnboarding, subjects, weeklyPlan);
}

function readStudentModalOnboardingInputs() {
  return normalizeOnboardingContext({
    age: document.getElementById("studentAgeInput").value,
    country: document.getElementById("studentCountryInput").value,
    weeklyCommittedHours: document.getElementById("studentWeeklyCommitmentsInput").value,
    commuteKmOneWay: document.getElementById("studentCommuteKmInput").value,
    transportation: document.getElementById("studentTransportSelect").value
  });
}

function readStudentModalProfileInputs() {
  const historyLines = document.getElementById("studentLearningHistoryInput").value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return normalizeLearningProfile({
    academic_background: document.getElementById("studentAcademicBgInput").value,
    cognitive_style: document.getElementById("studentCognitiveStyleInput").value,
    explanation_preferences: document.getElementById("studentExplanationPrefsInput").value,
    learning_history: historyLines
  });
}

function renderStudentProfiles() {
  studentProfileSelect.innerHTML = state.students.map((student) =>
    `<option value="${escapeHtml(student.id)}">${escapeHtml(!student.name || student.name === "Learner" ? t("learner") : student.name)}</option>`
  ).join("");
  studentProfileSelect.value = state.activeStudentId;
  document.getElementById("studentNameInput").value = state.studentName || "";
  document.getElementById("studentGradeInput").value = state.studentGrade || "";
  fillStudentModalProfileFields(state.learningProfile, state.onboarding, state.subjects, state.weeklyPlan);
}

["studentWeeklyCommitmentsInput", "studentCommuteKmInput", "studentTransportSelect"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener("input", () => {
      const selected = state.students.find((student) => student.id === studentProfileSelect.value) || activeStudent;
      renderStudentPlannerPreview(
        readStudentModalOnboardingInputs(),
        selected ? selected.subjects : state.subjects,
        selected ? selected.weeklyPlan : state.weeklyPlan
      );
    });
  }
});

document.getElementById("acceptWeeklyPlanBtn").onclick = () => {
  const selected = state.students.find((student) => student.id === studentProfileSelect.value) || activeStudent;
  const onboarding = readStudentModalOnboardingInputs();
  const subjects = selected ? selected.subjects : state.subjects;
  const acceptedPlan = buildWeeklyPlanProposal({ onboarding, subjects, accepted: true });
  if (selected) {
    selected.onboarding = onboarding;
    selected.weeklyPlan = acceptedPlan;
  }
  if (!selected || selected.id === state.activeStudentId) {
    state.onboarding = onboarding;
    state.weeklyPlan = acceptedPlan;
  }
  saveState();
  renderStudentPlannerPreview(onboarding, subjects, acceptedPlan);
};

document.getElementById("manageStudentsBtn").onclick = () => {
  closeSidebar();
  renderStudentProfiles();
  document.getElementById("studentFormError").textContent = "";
  studentModal.classList.add("open");
};
document.getElementById("closeStudentModalBtn").onclick = () => studentModal.classList.remove("open");
studentProfileSelect.onchange = () => {
  const selected = state.students.find((student) => student.id === studentProfileSelect.value);
  document.getElementById("studentNameInput").value = selected ? selected.name || "" : "";
  document.getElementById("studentGradeInput").value = selected ? selected.grade || "" : "";
  fillStudentModalProfileFields(
    selected ? selected.learningProfile : null,
    selected ? selected.onboarding : {},
    selected ? selected.subjects : [],
    selected ? selected.weeklyPlan : null
  );
};
document.getElementById("loadSeedProfileBtn").onclick = () => {
  const seed = createSeedLearningProfile();
  if (!document.getElementById("studentGradeInput").value.trim()) {
    document.getElementById("studentGradeInput").value = "Computer Engineering & Informatics";
  }
  fillStudentModalProfileFields(seed, readStudentModalOnboardingInputs(), state.subjects, state.weeklyPlan);
};

document.getElementById("saveStudentBtn").onclick = () => {
  const selected = state.students.find((student) => student.id === studentProfileSelect.value);
  const name = document.getElementById("studentNameInput").value.trim();
  const error = document.getElementById("studentFormError");
  if (!selected || !name) {
    error.textContent = t("studentNameRequired");
    return;
  }

  const previousSubject = getActiveSubject();
  if (selected.id !== state.activeStudentId && hasUnsummarizedSessionTurns(previousSubject)) {
    void concludeStudySession({ subject: previousSubject, student: activeStudent, reason: "student_switched", quiet: true });
  }
  if (getActiveAssessment().status === "active") interruptSummativeAssessment(getActiveSubject(), "student profile changed");
  saveState();
  selected.name = name;
  selected.grade = document.getElementById("studentGradeInput").value.trim();
  selected.learningProfile = readStudentModalProfileInputs();
  selected.onboarding = readStudentModalOnboardingInputs();
  state.activeStudentId = selected.id;
  activeStudent = selected;
  state.studentName = selected.name;
  state.studentGrade = selected.grade;
  state.learningProfile = selected.learningProfile;
  state.onboarding = selected.onboarding;
  state.weeklyPlan = selected.weeklyPlan || null;
  state.adaptiveLevel = ["beginner", "developing", "proficient", "advanced"].includes(selected.adaptiveLevel)
    ? selected.adaptiveLevel
    : "beginner";
  state.subjects = Array.isArray(selected.subjects) ? selected.subjects : [];
  state.activeSubjectId = selected.activeSubjectId || (state.subjects[0] && state.subjects[0].id) || null;
  state.xp = Number(selected.xp) || 0;
  state.xpLog = Array.isArray(selected.xpLog) ? selected.xpLog : [];
  state.evidenceLog = Array.isArray(selected.evidenceLog) ? selected.evidenceLog : [];
  saveState();
  studentModal.classList.remove("open");
  renderAll();
};

document.getElementById("addStudentBtn").onclick = () => {
  const name = document.getElementById("studentNameInput").value.trim();
  const error = document.getElementById("studentFormError");
  if (!name) {
    error.textContent = t("studentNameRequired");
    return;
  }

  const previousSubject = getActiveSubject();
  if (hasUnsummarizedSessionTurns(previousSubject)) {
    void concludeStudySession({ subject: previousSubject, student: activeStudent, reason: "student_added", quiet: true });
  }
  if (getActiveAssessment().status === "active") interruptSummativeAssessment(getActiveSubject(), "student profile changed");
  saveState();
  const student = {
    id: `student-${Date.now()}`,
    name,
    grade: document.getElementById("studentGradeInput").value.trim(),
    adaptiveLevel: "beginner",
    learningProfile: readStudentModalProfileInputs(),
    onboarding: readStudentModalOnboardingInputs(),
    weeklyPlan: null,
    activeSubjectId: null,
    xp: 0,
    xpLog: [],
    evidenceLog: [],
    subjects: []
  };
  state.students.push(student);
  state.activeStudentId = student.id;
  activeStudent = student;
  state.studentName = student.name;
  state.studentGrade = student.grade;
  state.learningProfile = student.learningProfile;
  state.onboarding = student.onboarding;
  state.weeklyPlan = null;
  state.adaptiveLevel = student.adaptiveLevel;
  state.subjects = [];
  state.activeSubjectId = null;
  state.xp = 0;
  state.xpLog = [];
  state.evidenceLog = [];
  saveState();
  studentModal.classList.remove("open");
  renderAll();
};

const MATERIAL_DB_NAME = TEST_MODE
  ? "auralearn-v32-course-materials-test"
  : "auralearn-v32-course-materials";
const MAX_COURSE_FILE_BYTES = 20 * 1024 * 1024;
const MAX_COURSE_TEXT_LENGTH = 30000;
const MAX_OFFICE_XML_BYTES = 10 * 1024 * 1024;
const PDF_JS_MODULE_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.mjs";
const PDF_JS_WORKER_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.mjs";
const FFLATE_MODULE_URL = "https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js";

function openMaterialDatabase() {
  if (!window.indexedDB) throw new Error(t("fileStorageUnavailable"));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(MATERIAL_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("files")) request.result.createObjectStore("files");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error(t("fileStorageFailed")));
  });
}

function normalizeCourseText(text) {
  const normalized = text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!normalized) throw new Error(t("noReadableText"));
  return {
    text: normalized.slice(0, MAX_COURSE_TEXT_LENGTH),
    truncated: normalized.length > MAX_COURSE_TEXT_LENGTH
  };
}

async function extractOfficeText(file, extension) {
  let zip;
  try {
    zip = await import(FFLATE_MODULE_URL);
  } catch {
    throw new Error(t("officeParserUnavailable"));
  }
  let expandedXmlBytes = 0;
  const archive = zip.unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => {
      const isCourseText = extension === "docx"
        ? entry.name === "word/document.xml"
        : /^ppt\/slides\/slide\d+\.xml$/i.test(entry.name);
      if (!isCourseText) return false;
      const originalSize = Number(entry.originalSize);
      if (!Number.isFinite(originalSize) || originalSize < 0) throw new Error(t("courseFileTooComplex"));
      expandedXmlBytes += originalSize;
      if (expandedXmlBytes > MAX_OFFICE_XML_BYTES) throw new Error(t("courseFileTooComplex"));
      return true;
    }
  });
  const xmlFiles = extension === "docx"
    ? ["word/document.xml"].filter((name) => archive[name])
    : Object.keys(archive)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((left, right) => {
        const leftNumber = Number(left.match(/slide(\d+)\.xml$/i)[1]);
        const rightNumber = Number(right.match(/slide(\d+)\.xml$/i)[1]);
        return leftNumber - rightNumber;
      });

  const paragraphs = [];
  for (const name of xmlFiles) {
    const xml = new DOMParser().parseFromString(zip.strFromU8(archive[name]), "application/xml");
    if (xml.querySelector("parsererror")) throw new Error(t("courseFileUnreadable"));
    if (extension === "pptx") {
      const slideNumber = name.match(/slide(\d+)\.xml$/i)?.[1];
      if (slideNumber) paragraphs.push(`[SLIDE ${slideNumber}]`);
    }
    for (const paragraph of xml.getElementsByTagNameNS("*", "p")) {
      const paragraphText = Array.from(paragraph.getElementsByTagNameNS("*", "t"))
        .map((node) => node.textContent || "")
        .join("");
      if (paragraphText.trim()) paragraphs.push(paragraphText);
    }
  }
  return paragraphs.join("\n");
}

async function extractPdfText(file) {
  let pdfjs;
  try {
    pdfjs = await import(PDF_JS_MODULE_URL);
  } catch {
    throw new Error(t("pdfParserUnavailable"));
  }
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_JS_WORKER_URL;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  let length = 0;
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages && length <= MAX_COURSE_TEXT_LENGTH; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
      pages.push(`[PAGE ${pageNumber}] ${pageText}`);
      length += pageText.length;
    }
  } finally {
    await pdf.destroy();
  }
  return pages.join("\n");
}

async function extractCourseMaterial(file, fileName = file && file.name) {
  if (!file) return null;
  if (file.size > MAX_COURSE_FILE_BYTES) throw new Error(t("fileTooLarge"));
  const extension = String(fileName || "").split(".").pop().toLowerCase();
  let text;
  if (extension === "txt" || extension === "md") {
    text = await file.text();
  } else if (extension === "pdf") {
    text = await extractPdfText(file);
  } else if (extension === "docx" || extension === "pptx") {
    text = await extractOfficeText(file, extension);
  } else {
    throw new Error(t("unsupportedFileType"));
  }
  return normalizeCourseText(text);
}

async function saveCourseFileRecord(studentId, subjectId, record) {
  const database = await openMaterialDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = database.transaction("files", "readwrite");
      transaction.objectStore("files").put(record, `${studentId}:${subjectId}`);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error(t("fileStorageFailed")));
      transaction.onabort = () => reject(transaction.error || new Error(t("fileStorageFailed")));
    });
  } finally {
    database.close();
  }
}

async function saveCourseFile(studentId, subjectId, file, extracted) {
  if (!file) return;
  await saveCourseFileRecord(studentId, subjectId, {
    blob: file,
    name: file.name,
    type: file.type,
    extractedText: extracted.text,
    truncated: extracted.truncated
  });
}

async function getCourseFile(studentId, subjectId) {
  const database = await openMaterialDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction("files", "readonly");
      const request = transaction.objectStore("files").get(`${studentId}:${subjectId}`);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error(t("fileStorageFailed")));
    });
  } finally {
    database.close();
  }
}

async function getCourseMaterialText(subject) {
  if (!subject.sourceFileName) return "";
  const storedFile = await getCourseFile(state.activeStudentId, subject.id);
  if (!storedFile) throw new Error(t("courseMaterialMissing"));
  if (typeof storedFile.extractedText === "string" && storedFile.extractedText.trim()) {
    return `${storedFile.extractedText}${storedFile.truncated ? `\n[${t("fileTextTruncated")}]` : ""}`;
  }

  const extracted = await extractCourseMaterial(storedFile.blob, storedFile.name || subject.sourceFileName);
  await saveCourseFileRecord(state.activeStudentId, subject.id, {
    ...storedFile,
    extractedText: extracted.text,
    truncated: extracted.truncated
  });
  return `${extracted.text}${extracted.truncated ? `\n[${t("fileTextTruncated")}]` : ""}`;
}

let progressSubjectId = null;
let progressFileObjectUrl = null;
const courseProgressModal = document.getElementById("courseProgressModal");

async function openCourseProgress(subjectId) {
  const subject = state.subjects.find((item) => item.id === subjectId);
  if (!subject) return;
  progressSubjectId = subject.id;
  document.getElementById("progressCourseName").textContent = subject.name;
  document.getElementById("progressCompletedUnits").value = subject.completedUnits;
  document.getElementById("progressCompletedUnits").max = subject.totalUnits || "";
  document.getElementById("progressTotalUnits").value = subject.totalUnits;
  document.getElementById("progressUnitLabel").value = subject.unitLabel || "pages";
  document.getElementById("progressCourseFile").value = "";
  document.getElementById("progressFormError").textContent = "";
  document.getElementById("progressCourseFileName").textContent = subject.sourceFileName || t("noAttachedFile");
  document.getElementById("progressCourseFileStatus").textContent = "";
  const link = document.getElementById("progressCourseFileLink");
  if (progressFileObjectUrl) URL.revokeObjectURL(progressFileObjectUrl);
  progressFileObjectUrl = null;
  link.hidden = true;
  courseProgressModal.classList.add("open");

  if (subject.sourceFileName) {
    try {
      const storedFile = await getCourseFile(state.activeStudentId, subject.id);
      if (storedFile) {
        const extractedText = typeof storedFile.extractedText === "string" ? storedFile.extractedText : "";
        document.getElementById("progressCourseFileStatus").textContent = extractedText
          ? `${t("fileReady", { count: extractedText.length })}${storedFile.truncated ? ` ${t("fileTextTruncated")}` : ""}`
          : t("fileWillExtract");
        progressFileObjectUrl = URL.createObjectURL(storedFile.blob);
        link.href = progressFileObjectUrl;
        link.download = storedFile.name;
        link.textContent = `${t("openFile")}: ${storedFile.name}`;
        link.hidden = false;
      } else {
        document.getElementById("progressFormError").textContent = t("courseMaterialMissing");
      }
    } catch (error) {
      document.getElementById("progressFormError").textContent = error.message;
    }
  }
}

document.getElementById("dashboardCourseList").addEventListener("click", (event) => {
  const manageButton = event.target.closest("[data-manage-course]");
  if (manageButton) {
    openCourseProgress(manageButton.dataset.manageCourse);
    return;
  }
  const course = event.target.closest("[data-subject-id]");
  if (!course) return;
  const currentSubject = getActiveSubject();
  if (currentSubject && currentSubject.id !== course.dataset.subjectId && hasUnsummarizedSessionTurns(currentSubject)) {
    void concludeStudySession({ subject: currentSubject, student: activeStudent, reason: "course_switched", quiet: true });
  }
  if (getActiveAssessment(currentSubject).status === "active") {
    interruptSummativeAssessment(currentSubject, "course changed");
  }
  state.activeSubjectId = course.dataset.subjectId;
  saveState();
  renderAll();
});

const newSubjectModal = document.getElementById("newSubjectModal");
document.getElementById("openNewSubjectModal").onclick = () => {
  document.getElementById("subjectFormError").textContent = "";
  document.getElementById("newSubjectName").value = "";
  document.getElementById("newSubjectLevel").value = state.studentGrade || "";
  document.getElementById("newSubjectGoal").value = "";
  document.getElementById("newSubjectTotalUnits").value = "0";
  document.getElementById("newSubjectFile").value = "";
  document.getElementById("newSubjectFileStatus").textContent = "";
  newSubjectModal.classList.add("open");
};
document.getElementById("closeSubjectModalBtn").onclick = () => newSubjectModal.classList.remove("open");
document.getElementById("createSubjectBtn").onclick = async () => {
  const name = document.getElementById("newSubjectName").value.trim();
  const level = document.getElementById("newSubjectLevel").value.trim() || t("notSet");
  const goal = document.getElementById("newSubjectGoal").value.trim() || t("createCourseFirst");
  const color = document.getElementById("newSubjectColor").value;
  const totalUnits = Number(document.getElementById("newSubjectTotalUnits").value);
  const unitLabel = document.getElementById("newSubjectUnitLabel").value;
  const file = document.getElementById("newSubjectFile").files[0];
  const error = document.getElementById("subjectFormError");
  if (!name) {
    error.textContent = t("courseNameRequired");
    return;
  }
  if (!Number.isInteger(totalUnits) || totalUnits < 0) {
    error.textContent = t("unitCountInvalid");
    return;
  }

  const s = {
    id: "subj-" + Date.now(),
    name,
    level,
    goal,
    color,
    totalUnits,
    completedUnits: 0,
    lastSummarizedMessageCount: 0,
    unitLabel,
    sourceFileName: file ? file.name : "",
    concepts: [{ name, state: "UNKNOWN", evidenceLevel: 0 }],
    messages: [{ role: "ai", provider: "AuraLearn v3.2", text: t("newCourseWelcome", { name, level }) }],
    notes: []
  };
  const createButton = document.getElementById("createSubjectBtn");
  const closeButton = document.getElementById("closeSubjectModalBtn");
  createButton.disabled = true;
  closeButton.disabled = true;
  try {
    if (file) {
      const status = document.getElementById("newSubjectFileStatus");
      status.textContent = t("fileProcessing");
      const extracted = await extractCourseMaterial(file);
      status.textContent = `${t("fileReady", { count: extracted.text.length })}${extracted.truncated ? ` ${t("fileTextTruncated")}` : ""}`;
      await saveCourseFile(state.activeStudentId, s.id, file, extracted);
    }
  } catch (storageError) {
    error.textContent = storageError.message;
    createButton.disabled = false;
    closeButton.disabled = false;
    return;
  }
  createButton.disabled = false;
  closeButton.disabled = false;
  state.subjects.push(s);
  state.activeSubjectId = s.id;
  saveState();
  newSubjectModal.classList.remove("open");
  renderAll();
};

document.getElementById("closeCourseProgressBtn").onclick = () => courseProgressModal.classList.remove("open");
document.getElementById("saveCourseProgressBtn").onclick = async () => {
  const subject = state.subjects.find((item) => item.id === progressSubjectId);
  if (!subject) return;
  const total = Number(document.getElementById("progressTotalUnits").value);
  const completed = Number(document.getElementById("progressCompletedUnits").value);
  const file = document.getElementById("progressCourseFile").files[0];
  const error = document.getElementById("progressFormError");
  const status = document.getElementById("progressCourseFileStatus");
  const saveButton = document.getElementById("saveCourseProgressBtn");
  const closeButton = document.getElementById("closeCourseProgressBtn");
  if (!Number.isInteger(total) || !Number.isInteger(completed) || total < 0 || completed < 0 || completed > total) {
    error.textContent = t("progressCountInvalid");
    return;
  }
  saveButton.disabled = true;
  closeButton.disabled = true;
  try {
    if (file) {
      status.textContent = t("fileProcessing");
      const extracted = await extractCourseMaterial(file);
      status.textContent = `${t("fileReady", { count: extracted.text.length })}${extracted.truncated ? ` ${t("fileTextTruncated")}` : ""}`;
      await saveCourseFile(state.activeStudentId, subject.id, file, extracted);
    }
  } catch (storageError) {
    error.textContent = storageError.message;
    saveButton.disabled = false;
    closeButton.disabled = false;
    return;
  }

  const previousCompleted = Number(subject.completedUnits) || 0;
  saveButton.disabled = false;
  closeButton.disabled = false;
  subject.totalUnits = total;
  subject.completedUnits = completed;
  subject.unitLabel = document.getElementById("progressUnitLabel").value;
  if (file) subject.sourceFileName = file.name;
  saveState();
  if (completed > previousCompleted && hasUnsummarizedSessionTurns(subject)) {
    void concludeStudySession({ subject, student: activeStudent, reason: "units_progressed", quiet: true });
  }
  courseProgressModal.classList.remove("open");
  renderAll();
};

const apiModal = document.getElementById("apiSettingsModal");
document.getElementById("openApiSettingsBtn").onclick = () => {
  closeSidebar();
  document.getElementById("key-openai").value = apiKeys.openai;
  document.getElementById("key-gemini").value = apiKeys.gemini;
  document.getElementById("key-claude").value = apiKeys.claude;
  document.getElementById("key-copilot").value = apiKeys.copilot;
  document.getElementById("key-meta").value = apiKeys.meta;
  apiModal.classList.add("open");
};
document.getElementById("closeApiModalBtn").onclick = () => apiModal.classList.remove("open");
document.getElementById("saveApiKeysBtn").onclick = () => {
  apiKeys = {
    openai: document.getElementById("key-openai").value.trim(),
    gemini: document.getElementById("key-gemini").value.trim(),
    claude: document.getElementById("key-claude").value.trim(),
    copilot: document.getElementById("key-copilot").value.trim(),
    meta: document.getElementById("key-meta").value.trim()
  };
  appStorage.setItem(API_KEY_STORAGE, JSON.stringify(apiKeys));
  apiModal.classList.remove("open");
};

const snapshotModal = document.getElementById("snapshotModal");
document.getElementById("snapshotBtn").onclick = () => {
  closeSidebar();
  const subj = getActiveSubject();
  const profile = normalizeLearningProfile(state.learningProfile);
  const snap = buildLearningSnapshot({
    studentName: state.studentName,
    studentGrade: state.studentGrade,
    subject: subj,
    profile,
    onboarding: state.onboarding,
    planner: state.weeklyPlan,
    assessment: getActiveAssessment(subj),
    mode: state.mode,
    language: state.language,
    xp: state.xp
  });
  document.getElementById("snapshotTextarea").value = snap;
  snapshotModal.classList.add("open");
};
document.getElementById("closeSnapshotBtn").onclick = () => snapshotModal.classList.remove("open");
document.getElementById("copySnapshotBtn").onclick = () => {
  navigator.clipboard?.writeText(document.getElementById("snapshotTextarea").value);
};

document.getElementById("toggleSidebarBtn").onclick = () => {
  const sidebar = document.getElementById("sidebar");
  const toggleButton = document.getElementById("toggleSidebarBtn");
  const backdrop = document.querySelector(".sidebar-backdrop");
  if (sidebar.classList.contains("open")) {
    closeSidebar();
    return;
  }
  sidebar.classList.add("open");
  sidebar.setAttribute("aria-hidden", "false");
  toggleButton.setAttribute("aria-expanded", "true");
  if (backdrop) backdrop.classList.add("open");
};

document.getElementById("closeSidebarBtn").onclick = closeSidebar;

const sidebarBackdrop = document.createElement("button");
sidebarBackdrop.type = "button";
sidebarBackdrop.className = "sidebar-backdrop";
sidebarBackdrop.setAttribute("aria-label", "Close menu");
sidebarBackdrop.onclick = closeSidebar;
document.body.appendChild(sidebarBackdrop);

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  document.querySelectorAll(".modal.open").forEach((modal) => modal.classList.remove("open"));
  const sidebar = document.getElementById("sidebar");
  if (sidebar.classList.contains("open")) {
    closeSidebar();
  }
});

document.getElementById("mobileProfileBtn").onclick = () => {
  document.getElementById("studentModal").classList.add("open");
};

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function isIOSDevice() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function getInstallPlatform() {
  const ua = navigator.userAgent || "";
  if (isIOSDevice()) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Windows/i.test(ua) || /Windows/i.test(navigator.platform || "")) return "windows";
  if (/Macintosh|Mac OS/i.test(ua)) return "mac";
  return "other";
}

async function saveBlobForUser(blob, filename) {
  const file = typeof File === "function" ? new File([blob], filename, { type: blob.type }) : null;
  let canShareFile = false;
  if (file && typeof navigator.canShare === "function") {
    try {
      canShareFile = navigator.canShare({ files: [file] });
    } catch (error) {
      console.error("AuraLearn could not check file-sharing support:", error);
    }
  }
  if (file && canShareFile && typeof navigator.share === "function") {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
      console.error("AuraLearn file sharing failed; trying browser download:", error);
    }
  }

  const url = URL.createObjectURL(blob);
  if (isIOSDevice()) {
    const openedWindow = window.open(url, "_blank");
    if (!openedWindow) {
      URL.revokeObjectURL(url);
      window.alert(t("iosDownloadPopupBlocked"));
      return;
    }
    window.alert(t("iosDownloadInstructions"));
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let deferredPrompt = window.auralearnInstallPrompt || null;
const installBtn = document.getElementById("installAppBtn");
const mobileInstallBtn = document.getElementById("installAppMobileBtn");
const installButtons = [installBtn, mobileInstallBtn];
const isStandalone = window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

installButtons.forEach((button) => {
  button.hidden = isStandalone;
});

const detectedInstallPlatform = getInstallPlatform();
installButtons.forEach((button) => {
  button.title = detectedInstallPlatform === "ios"
    ? "Install AuraLearn from Safari"
    : detectedInstallPlatform === "android"
      ? "Install AuraLearn on Android"
      : detectedInstallPlatform === "windows"
        ? "Install AuraLearn on Windows"
        : "Install AuraLearn";
});

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  window.auralearnInstallPrompt = e;
  installButtons.forEach((button) => {
    button.hidden = false;
  });
});
window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  window.auralearnInstallPrompt = null;
  installButtons.forEach((button) => {
    button.hidden = true;
  });
});
const promptAppInstall = async (targetPlatform = getInstallPlatform()) => {
  const isHttpSecureContext = window.location.protocol === "https:" ||
    (window.location.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname));
  if (!isHttpSecureContext) {
    window.alert("Installation requires a deployed HTTPS AuraLearn website. Opening a local HTML file is not installable.");
    return;
  }

  if (!deferredPrompt) {
    if (targetPlatform === "ios") {
      window.alert("On iPhone or iPad:\n1. Open AuraLearn in Safari.\n2. Tap Share.\n3. Choose “Add to Home Screen.”\n4. Tap Add.");
      return;
    }
    if (targetPlatform === "android") {
      window.alert("On Android, open AuraLearn in Chrome, open the browser menu, and choose “Install app” or “Add to Home screen.” A signed APK is not currently available.");
      return;
    }
    if (targetPlatform === "windows") {
      window.alert("On Windows, open AuraLearn in Microsoft Edge or Chrome, open the browser menu, and choose “Apps” → “Install AuraLearn.” An EXE/MSI installer is not currently available.");
      return;
    }
    window.alert(t("installInstructions"));
    return;
  }
  const promptEvent = deferredPrompt;
  installButtons.forEach((button) => {
    button.disabled = true;
  });
  try {
    await promptEvent.prompt();
    await promptEvent.userChoice;
    deferredPrompt = null;
    window.auralearnInstallPrompt = null;
    installButtons.forEach((button) => {
      button.hidden = true;
    });
  } finally {
    installButtons.forEach((button) => {
      button.disabled = false;
    });
  }
};
installButtons.forEach((button) => {
  button.addEventListener("click", () => promptAppInstall());
});

document.querySelectorAll(".platform-install-action").forEach((button) => {
  button.addEventListener("click", () => promptAppInstall(button.dataset.platform));
});

function renderAll() {
  renderSubjects();
  renderProgressSidebar();
  renderDashboard();
  renderChat();
  renderNotes();
  renderAssessmentStatus();
}

initLanguages();
renderAll();
