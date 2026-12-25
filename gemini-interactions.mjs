function buildGeminiRequestInput(history, mediaAttachments = []) {
  if (!Array.isArray(history) || history.length === 0) {
    throw new Error("Gemini requires at least one conversation message.");
  }
  if (!Array.isArray(mediaAttachments)) {
    throw new Error("Gemini media attachments must be a list.");
  }

  const steps = history.map((message, index) => {
    if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
      throw new Error(`Gemini conversation message ${index + 1} is invalid.`);
    }

    const content = [{ type: "text", text: message.content }];
    if (index === history.length - 1 && message.role === "user") {
      for (const attachment of mediaAttachments) {
        const mimeType = typeof attachment?.mimeType === "string" ? attachment.mimeType : "";
        const type = mimeType.startsWith("audio/") ? "audio" :
          mimeType.startsWith("video/") ? "video" : "";
        if (!type || typeof attachment.base64 !== "string" || !attachment.base64) {
          throw new Error("Gemini supports only valid audio and video attachments.");
        }
        content.push({
          type,
          data: attachment.base64,
          mime_type: mimeType
        });
      }
    } else if (index === history.length - 1 && mediaAttachments.length) {
      throw new Error("Gemini media must be attached to the latest user message.");
    }

    return {
      type: message.role === "assistant" ? "model_output" : "user_input",
      content
    };
  });

  if (mediaAttachments.length) return steps;
  if (steps.length === 1) return steps[0].content[0].text;
  return steps;
}

function collectText(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(collectText).filter(Boolean).join("\n");
  if (!value || typeof value !== "object") return "";
  if (value.thought === true || value.type === "thought") return "";
  if (typeof value.text === "string") return value.text;
  if (value.type && !["text", "output_text", "model_output"].includes(value.type)) return "";
  return ["content", "parts", "output"].map((key) => collectText(value[key])).filter(Boolean).join("\n");
}

function buildGeminiRequestPayload({ model, systemInstruction, history, mediaAttachments = [] }) {
  if (typeof model !== "string" || !model.trim()) {
    throw new Error("Gemini requires a model name.");
  }
  if (typeof systemInstruction !== "string") {
    throw new Error("Gemini system instructions must be text.");
  }
  return {
    model,
    system_instruction: systemInstruction,
    input: buildGeminiRequestInput(history, mediaAttachments),
    store: false
  };
}

function extractGeminiResponseText(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Gemini returned a malformed interaction response.");
  }

  if (data.status && data.status !== "completed") {
    const detail = data.error?.message || data.message || data.status;
    throw new Error(`Gemini interaction ${data.status}: ${detail}`);
  }

  const candidates = [];
  if (typeof data.output_text === "string") candidates.push(data.output_text);
  if (typeof data.text === "string") candidates.push(data.text);
  candidates.push(collectText(data.response));
  candidates.push(collectText(data.result));

  if (Array.isArray(data.steps)) {
    for (const step of data.steps) {
      if (step && ["model_output", "text", "output_text"].includes(step.type)) {
        candidates.push(collectText(step));
      }
    }
  }
  if (Array.isArray(data.outputs)) {
    for (const output of data.outputs) {
      if (output && ["model_output", "text", "output_text"].includes(output.type)) {
        candidates.push(collectText(output));
      }
    }
  }
  if (Array.isArray(data.candidates)) {
    for (const candidate of data.candidates) {
      if (typeof candidate?.output_text === "string") candidates.push(candidate.output_text);
      if (typeof candidate?.text === "string") candidates.push(candidate.text);
      candidates.push(collectText(candidate?.content));
    }
  }
  for (const container of [data.response, data.result]) {
    if (Array.isArray(container?.candidates)) {
      for (const candidate of container.candidates) {
        if (typeof candidate?.output_text === "string") candidates.push(candidate.output_text);
        if (typeof candidate?.text === "string") candidates.push(candidate.text);
        candidates.push(collectText(candidate?.content));
      }
    }
  }

  const text = candidates.find((candidate) => candidate.trim());
  if (text) return text.trim();

  const fields = Object.keys(data).join(", ") || "none";
  throw new Error(
    `Gemini returned no model output text. Response status: ${data.status || "unknown"}. Fields: ${fields}.`
  );
}

export { buildGeminiRequestInput, buildGeminiRequestPayload, extractGeminiResponseText };
