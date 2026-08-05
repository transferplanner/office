import { strict as assert } from "node:assert";
import { test } from "node:test";

import { buildChatRequest, parseChatResponse } from "../src/services/provider-api.js";

const bodyOf = (request) => JSON.parse(request.options.body);

test("응답 한도를 요청마다 따로 줄 수 있다", () => {
  const params = { model: "m", system: "s", prompt: "p", maxTokens: 3000 };

  assert.equal(bodyOf(buildChatRequest("openai", "k", params)).max_completion_tokens, 3000);
  assert.equal(bodyOf(buildChatRequest("anthropic", "k", params)).max_tokens, 3000);
  assert.equal(bodyOf(buildChatRequest("google", "k", params)).generationConfig.maxOutputTokens, 3000);
});

test("한도를 안 주면 추론 모델도 본문을 낼 만큼 넉넉한 기본값을 쓴다", () => {
  const params = { model: "m", system: "s", prompt: "p" };

  for (const [provider, field] of [["openai", "max_completion_tokens"], ["anthropic", "max_tokens"]]) {
    const value = bodyOf(buildChatRequest(provider, "k", params))[field];
    assert.ok(value >= 1000, `${provider} 기본 한도가 너무 작습니다: ${value}`);
  }
});

test("잘못된 한도 값은 기본값으로 되돌린다", () => {
  for (const bad of [0, -5, Number.NaN, "많이", undefined]) {
    const value = bodyOf(buildChatRequest("openai", "k", {
      model: "m", system: "s", prompt: "p", maxTokens: bad,
    })).max_completion_tokens;
    assert.ok(value >= 1000);
  }
});

test("한도에 걸려 본문이 비면 그 이유를 알려 준다", () => {
  assert.throws(
    () => parseChatResponse("openai", { choices: [{ message: { content: "" }, finish_reason: "length" }] }),
    /응답 한도를 다 써서/,
  );
  assert.throws(
    () => parseChatResponse("anthropic", { content: [], stop_reason: "max_tokens" }),
    /응답 한도를 다 써서/,
  );
  assert.throws(
    () => parseChatResponse("google", { candidates: [{ content: { parts: [] }, finishReason: "MAX_TOKENS" }] }),
    /응답 한도를 다 써서/,
  );
});

test("안전 필터로 막힌 경우도 구분한다", () => {
  assert.throws(
    () => parseChatResponse("google", { candidates: [{ content: { parts: [] }, finishReason: "SAFETY" }] }),
    /안전 필터/,
  );
});

test("이유를 모를 때는 기존 문구를 그대로 쓴다", () => {
  assert.throws(
    () => parseChatResponse("openai", { choices: [{ message: { content: "" }, finish_reason: "stop" }] }),
    /발언 내용을 찾지 못했습니다/,
  );
});

test("정상 응답은 그대로 통과한다", () => {
  assert.equal(
    parseChatResponse("openai", { choices: [{ message: { content: " 계획입니다 " }, finish_reason: "stop" }] }),
    "계획입니다",
  );
});
