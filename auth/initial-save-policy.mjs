function shouldSaveInitialAppState({
  testMode,
  uid,
  cloudDataPresent,
  cloudInitializationRequired,
  legacyImportConfirmed
}) {
  if (testMode || !uid) return false;
  return Boolean(
    legacyImportConfirmed ||
    cloudInitializationRequired ||
    !cloudDataPresent
  );
}

export { shouldSaveInitialAppState };
