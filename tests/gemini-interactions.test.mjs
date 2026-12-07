import assert from "node:assert/strict";
import {
  buildGeminiRequestPayload,
  extractGeminiResponseText
} from "../gemini-interactions.mjs";

const plainPayload = buildGeminiRequestPayload({
  model: "gemini-test",
  systemInstruction: "Teach clearly.",
  history: [{ role: "user", content: "Explain fractions." }]
});
assert.equal(plainPayload.input, "Explain fractions.");
assert.equal(plainPayload.system_instruction, "Teach clearly.");
assert.equal(plainPayload.store, false);

const conversation = buildGeminiRequestPayload({
  model: "gemini-test",
  systemInstruction: "Teach clearly.",
  history: [
    { role: "user", content: "What is a fraction?" },
    { role: "assistant", content: "A fraction represents part of a whole." },
    { role: "user", content: "Give an example." }
  ]
});
assert.deepEqual(conversation.input, [
  { type: "user_input", content: [{ type: "text", text: "What is a fraction?" }] },
  { type: "model_output", content: [{ type: "text", text: "A fraction represents part of a whole." }] },
  { type: "user_input", content: [{ type: "text", text: "Give an example." }] }
]);
assert.equal("input_format" in conversation, false);
assert.equal("turn_list" in conversation, false);
assert.equal("step_list" in conversation, false);

const inputWithAttachmentContext = buildGeminiRequestPayload({
  model: "gemini-test",
  systemInstruction: "",
  history: [
    { role: "user", content: "Summarize this document.\n\n[Extracted course text]" },
    { role: "assistant", content: "It covers cells." },
    { role: "user", content: "What does the diagram show?" }
  ]
});
assert.equal(inputWithAttachmentContext.input[0].content[0].text.includes("[Extracted course text]"), true);

const mediaPayload = buildGeminiRequestPayload({
  model: "gemini-test",
  systemInstruction: "",
  history: [{ role: "user", content: "Describe this clip." }],
  mediaAttachments: [{ mimeType: "video/mp4", base64: "Zml4dHVyZQ==" }]
});
assert.deepEqual(mediaPayload.input[0].content[1], {
  type: "video",
  data: "Zml4dHVyZQ==",
  mime_type: "video/mp4"
});
assert.throws(
  () => buildGeminiRequestPayload({
    model: "gemini-test",
    systemInstruction: "",
    history: [{ role: "user", content: "Analyze this." }],
    mediaAttachments: [{ mimeType: "image/png", base64: "abc" }]
  }),
  /only valid audio and video/
);
assert.throws(() => buildGeminiRequestPayload({
  model: "gemini-test",
  systemInstruction: "",
  history: []
}), /at least one conversation message/);

assert.equal(extractGeminiResponseText({
  status: "completed",
  steps: [{
    type: "model_output",
    content: [
      { type: "text", text: "First part." },
      { type: "thought", text: "Do not surface model thoughts." },
      { type: "text", text: "Second part." }
    ]
  }]
}), "First part.\nSecond part.");
assert.equal(extractGeminiResponseText({ output_text: "  Legacy text  " }), "Legacy text");
assert.equal(extractGeminiResponseText({ outputs: [{ type: "text", text: "Legacy output." }] }), "Legacy output.");
assert.throws(() => extractGeminiResponseText(null), /malformed interaction response/);
assert.throws(() => extractGeminiResponseText({ steps: [], status: "completed" }), /no model output text/);
assert.throws(() => extractGeminiResponseText({ status: "failed", error: { message: "Quota exceeded." } }), /Quota exceeded/);

console.log("Gemini Interactions request and response tests passed.");
