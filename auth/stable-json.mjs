const OMIT = Symbol("omit");

function normalize(value, key, omittedKeys, timestampFormat) {
  if (omittedKeys.has(key)) return OMIT;
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value.toDate === "function" &&
      typeof value.seconds === "number" &&
      typeof value.nanoseconds === "number") {
    return timestampFormat === "iso"
      ? value.toDate().toISOString()
      : { firestoreTimestamp: [value.seconds, value.nanoseconds] };
  }
  if (Array.isArray(value)) {
    return value.map((item) => {
      const normalized = normalize(item, "", omittedKeys, timestampFormat);
      return normalized === OMIT ? null : normalized;
    });
  }

  const normalized = {};
  for (const property of Object.keys(value).sort()) {
    const item = normalize(value[property], property, omittedKeys, timestampFormat);
    if (item !== OMIT && item !== undefined) normalized[property] = item;
  }
  return normalized;
}

function stableStringify(value, { omitKeys = [], timestampFormat = "parts" } = {}) {
  const normalized = normalize(value, "", new Set(omitKeys), timestampFormat);
  return normalized === OMIT ? undefined : JSON.stringify(normalized);
}

export { stableStringify };
