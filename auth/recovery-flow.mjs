async function loadAccountForRecovery(uid, user, dataService) {
  if (!uid || !user || user.uid !== uid) {
    throw new Error("Account recovery requires the authenticated Firebase UID.");
  }
  if (!dataService || typeof dataService.loadAppState !== "function" ||
      typeof dataService.ensureUserRecord !== "function") {
    throw new Error("Account recovery services are unavailable.");
  }

  const state = await dataService.loadAppState(uid, user);
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    throw new Error("Cloud recovery returned an invalid learner state.");
  }
  await dataService.ensureUserRecord(uid, {
    email: user.email || "",
    displayName: user.displayName || "",
    photoURL: user.photoURL || ""
  });
  return state;
}

export { loadAccountForRecovery };
