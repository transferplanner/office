import test from "node:test";
import assert from "node:assert/strict";

import { getModelPricing } from "../src/data/model-pricing.js";

test("제공자와 구체적인 모델 ID에 맞는 현행 단가를 찾는다", () => {
  assert.deepEqual(getModelPricing("openai", "gpt-5.6-terra-2026-07-01"), {
    inputPerMillionUsd: 2.5,
    outputPerMillionUsd: 15,
    cachedInputPerMillionUsd: 0.25,
  });
  assert.deepEqual(getModelPricing("anthropic", "claude-sonnet-5-20260701", new Date("2026-08-03")), {
    inputPerMillionUsd: 2,
    outputPerMillionUsd: 10,
    cachedInputPerMillionUsd: 0.2,
  });
  assert.deepEqual(getModelPricing("google", "gemini-2.5-flash-lite-preview-09-2025"), {
    inputPerMillionUsd: 0.1,
    outputPerMillionUsd: 0.4,
    cachedInputPerMillionUsd: 0.01,
  });
});

test("Claude Sonnet 5 도입가 종료일 이후에는 표준 단가를 쓴다", () => {
  assert.deepEqual(getModelPricing("anthropic", "claude-sonnet-5", new Date("2026-09-01")), {
    inputPerMillionUsd: 3,
    outputPerMillionUsd: 15,
    cachedInputPerMillionUsd: 0.3,
  });
});

test("알 수 없는 모델은 비용을 추정하지 않는다", () => {
  assert.equal(getModelPricing("openai", "future-model"), null);
  assert.equal(getModelPricing("unknown", "gpt-5"), null);
});
