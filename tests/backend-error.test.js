import { strict as assert } from "node:assert";
import { test } from "node:test";

import { errorText } from "../src/services/backend.js";

test("우리 함수가 낸 문장은 그대로 보여 준다", () => {
  assert.equal(errorText({ error: "로그인이 필요합니다." }, 401), "로그인이 필요합니다.");
});

test("모델 쪽 오류는 안쪽 message를 꺼낸다", () => {
  // OpenAI, Anthropic, Google 모두 error 안에 message를 넣어 보낸다.
  const openai = { error: { message: "You exceeded your current quota.", type: "insufficient_quota" } };
  assert.equal(errorText(openai, 429), "You exceeded your current quota.");

  const google = { error: { code: 400, message: "API key not valid.", status: "INVALID_ARGUMENT" } };
  assert.equal(errorText(google, 400), "API key not valid.");
});

test("꺼낼 문장이 없으면 상태 코드로 알린다", () => {
  assert.equal(errorText({}, 500), "요청에 실패했습니다. (HTTP 500)");
  assert.equal(errorText(null, 502), "요청에 실패했습니다. (HTTP 502)");
  assert.equal(errorText({ error: "  " }, 400), "요청에 실패했습니다. (HTTP 400)");
  assert.equal(errorText({ error: { type: "overloaded" } }, 529), "요청에 실패했습니다. (HTTP 529)");
});
