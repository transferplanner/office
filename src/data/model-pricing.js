const standardRules = Object.freeze({
  openai: Object.freeze([
    ["gpt-5.6-terra", 2.5, 15, 0.25],
    ["gpt-5.6-luna", 1, 6, 0.1],
    ["gpt-5.6-sol", 5, 30, 0.5],
    ["gpt-5.6", 5, 30, 0.5],
    ["gpt-5.5-pro", 30, 180, 30],
    ["gpt-5.5", 5, 30, 0.5],
    ["gpt-5.4-mini", 0.75, 4.5, 0.075],
    ["gpt-5.4-nano", 0.2, 1.25, 0.02],
    ["gpt-5.4", 2.5, 15, 0.25],
    ["gpt-5-mini", 0.25, 2, 0.025],
    ["gpt-5-nano", 0.05, 0.4, 0.005],
    ["gpt-5", 1.25, 10, 0.125],
  ]),
  anthropic: Object.freeze([
    ["claude-fable-5", 10, 50, 1],
    ["claude-mythos-5", 10, 50, 1],
    ["claude-opus-5", 5, 25, 0.5],
    ["claude-opus-4-8", 5, 25, 0.5],
    ["claude-opus-4-7", 5, 25, 0.5],
    ["claude-opus-4-6", 5, 25, 0.5],
    ["claude-opus-4-5", 5, 25, 0.5],
    ["claude-sonnet-4-6", 3, 15, 0.3],
    ["claude-sonnet-4-5", 3, 15, 0.3],
    ["claude-haiku-4-5", 1, 5, 0.1],
  ]),
  google: Object.freeze([
    ["gemini-3.6-flash", 1.5, 7.5, 0.15],
    ["gemini-3.5-flash-lite", 0.3, 2.5, 0.03],
    ["gemini-3.5-flash", 1.5, 9, 0.15],
    ["gemini-3.1-pro-preview", 2, 12, 0.2],
    ["gemini-3.1-flash-lite", 0.25, 1.5, 0.025],
    ["gemini-3-flash-preview", 0.5, 3, 0.05],
    ["gemini-2.5-flash-lite", 0.1, 0.4, 0.01],
    ["gemini-2.5-flash", 0.3, 2.5, 0.03],
    ["gemini-2.5-pro", 1.25, 10, 0.125],
  ]),
});

function toPricing([, inputPerMillionUsd, outputPerMillionUsd, cachedInputPerMillionUsd]) {
  return { inputPerMillionUsd, outputPerMillionUsd, cachedInputPerMillionUsd };
}

export function getModelPricing(providerId, modelId, now = new Date()) {
  if (typeof modelId !== "string") return null;
  if (providerId === "anthropic" && modelId.startsWith("claude-sonnet-5")) {
    return now < new Date("2026-09-01T00:00:00Z")
      ? { inputPerMillionUsd: 2, outputPerMillionUsd: 10, cachedInputPerMillionUsd: 0.2 }
      : { inputPerMillionUsd: 3, outputPerMillionUsd: 15, cachedInputPerMillionUsd: 0.3 };
  }
  const match = standardRules[providerId]?.find(([prefix]) => modelId.startsWith(prefix));
  return match ? toPricing(match) : null;
}
