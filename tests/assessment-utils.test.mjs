import assert from "node:assert/strict";
import {
  parseAssessmentQuestion,
  scoreAssessmentQuestion
} from "../assessment-utils.mjs";

const source = "Mitochondria convert glucose energy into ATP during cellular respiration.";
const validQuestion = {
  type: "multiple_choice",
  topic: "cellular respiration",
  question: "Which statement appears verbatim in the course material?",
  options: [
    { id: "A", text: "Mitochondria convert glucose energy into ATP during cellular respiration." },
    { id: "B", text: "Chloroplasts convert ATP into glucose during photosynthesis." },
    { id: "C", text: "Ribosomes convert glucose into oxygen during respiration." },
    { id: "D", text: "The nucleus converts sunlight into cellular energy." }
  ],
  correctOptionId: "A",
  sourceQuote: "Mitochondria convert glucose energy into ATP during cellular respiration."
};

const parsed = parseAssessmentQuestion(JSON.stringify(validQuestion), source, ["Biology", "Cellular respiration"]);
assert.equal(scoreAssessmentQuestion(parsed, "A"), true);
assert.equal(scoreAssessmentQuestion(parsed, "B"), false);
assert.throws(() => scoreAssessmentQuestion(parsed, "Z"), /available assessment options/);
assert.throws(() => parseAssessmentQuestion("not JSON", source), /invalid JSON/);
assert.throws(() => parseAssessmentQuestion("", source), /empty response/);
assert.throws(() => parseAssessmentQuestion(JSON.stringify({ ...validQuestion, correctOptionId: undefined }), source), /answer key/);
assert.throws(() => parseAssessmentQuestion(JSON.stringify({
  ...validQuestion,
  sourceQuote: "This answer is not in the supplied source material."
}), source), /could not be verified/);
assert.throws(() => parseAssessmentQuestion(JSON.stringify({
  ...validQuestion,
  correctOptionId: "B"
}), source), /does not uniquely match/);
assert.throws(() => parseAssessmentQuestion(JSON.stringify({
  ...validQuestion,
  topic: "organic chemistry"
}), source, ["Biology", "Cellular respiration"]), /topic is not present/);
assert.throws(() => parseAssessmentQuestion(JSON.stringify({
  ...validQuestion,
  options: validQuestion.options.slice(0, 3)
}), source), /four options/);
assert.throws(() => parseAssessmentQuestion(JSON.stringify({
  ...validQuestion,
  options: validQuestion.options.map((option, index) => ({
    ...option,
    text: index === 1 ? validQuestion.options[0].text : option.text
  }))
}), source), /distinct, non-empty/);
assert.throws(() => parseAssessmentQuestion(
  JSON.stringify(validQuestion),
  source,
  ["Biology", "Cellular respiration"],
  [{ question: validQuestion.question, sourceQuote: validQuestion.sourceQuote }]
), /already used/);

console.log("Assessment generation and scoring tests passed.");
