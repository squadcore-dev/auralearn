function normalizeAssessmentText(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

function parseAssessmentQuestion(raw, sourceText, relevanceContext = [], previousItems = []) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("The assessment provider returned an empty response.");
  }
  if (typeof sourceText !== "string" || !sourceText.trim()) {
    throw new Error("Verified course material is required to validate this question.");
  }

  let encoded = raw.trim();
  const fenced = encoded.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) encoded = fenced[1];

  let item;
  try {
    item = JSON.parse(encoded);
  } catch {
    throw new Error("The assessment provider returned invalid JSON.");
  }
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new Error("The assessment question has an invalid structure.");
  }

  const topic = typeof item.topic === "string" ? item.topic.trim().slice(0, 120) : "";
  const question = typeof item.question === "string" ? item.question.trim().slice(0, 500) : "";
  const sourceQuote = typeof item.sourceQuote === "string" ? item.sourceQuote.trim().slice(0, 400) : "";
  const correctOptionId = typeof item.correctOptionId === "string" ? item.correctOptionId.trim() : "";
  if (
    item.type !== "multiple_choice" ||
    topic.length < 2 ||
    question.length < 15 ||
    sourceQuote.length < 20 ||
    !/^[A-D]$/.test(correctOptionId) ||
    !Array.isArray(item.options) ||
    item.options.length !== 4
  ) {
    throw new Error("The assessment question is missing a valid type, topic, prompt, source quote, answer key, or four options.");
  }

  const knownTopics = [sourceText, ...relevanceContext]
    .map(normalizeAssessmentText)
    .filter(Boolean);
  const normalizedTopic = normalizeAssessmentText(topic);
  if (!knownTopics.some((context) => context.includes(normalizedTopic))) {
    throw new Error("The generated assessment topic is not present in the course objective or source material.");
  }

  const normalizedSource = normalizeAssessmentText(sourceText);
  const normalizedQuote = normalizeAssessmentText(sourceQuote);
  if (!normalizedSource.includes(normalizedQuote)) {
    throw new Error("The assessment answer quote could not be verified against the course material.");
  }

  const options = item.options.map((option) => ({
    id: typeof option?.id === "string" ? option.id.trim() : "",
    text: typeof option?.text === "string" ? option.text.trim().slice(0, 500) : ""
  }));
  const ids = options.map((option) => option.id);
  const texts = options.map((option) => normalizeAssessmentText(option.text));
  if (
    ids.join("") !== "ABCD" ||
    options.some((option) => !option.text) ||
    new Set(texts).size !== options.length
  ) {
    throw new Error("Assessment options must be four distinct, non-empty A-D choices.");
  }

  const matchingOptions = options.filter(
    (option) => normalizeAssessmentText(option.text) === normalizedQuote
  );
  if (
    matchingOptions.length !== 1 ||
    matchingOptions[0].id !== correctOptionId
  ) {
    throw new Error("The answer key does not uniquely match the verified course quote.");
  }

  const repeated = previousItems.some((previous) =>
    normalizeAssessmentText(previous?.question) === normalizeAssessmentText(question) &&
    normalizeAssessmentText(previous?.sourceQuote) === normalizedQuote
  );
  if (repeated) {
    throw new Error("This assessment question was already used. Generate a different question.");
  }

  return {
    type: "multiple_choice",
    topic,
    question,
    options,
    correctOptionId,
    sourceQuote
  };
}

function scoreAssessmentQuestion(item, optionId) {
  if (
    !item ||
    !Array.isArray(item.options) ||
    !item.options.some((option) => option.id === optionId)
  ) {
    throw new Error("Choose one of the available assessment options.");
  }
  return optionId === item.correctOptionId;
}

export { normalizeAssessmentText, parseAssessmentQuestion, scoreAssessmentQuestion };
