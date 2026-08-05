import test from "node:test";
import assert from "node:assert/strict";

import {
  buildChatRequest,
  buildVerifyRequest,
  parseChatResponse,
  parseModelList,
  requestChatCompletion,
  verifyProvider,
} from "../src/services/provider-api.js";

function jsonResponse(payload, ok = true, status = 200) {
  return { ok, status, json: async () => payload };
}

test("모델 목록에서 대화형 모델만 골라낸다", () => {
  const openaiModels = parseModelList("openai", {
    data: [
      { id: "gpt-5" },
      { id: "gpt-5-mini" },
      { id: "text-embedding-3-small" },
      { id: "whisper-1" },
      { id: "gpt-4o-audio-preview" },
      { id: "dall-e-3" },
    ],
  });
  assert.deepEqual(openaiModels, ["gpt-5", "gpt-5-mini"]);

  const anthropicModels = parseModelList("anthropic", {
    data: [{ id: "claude-sonnet-5" }, { id: "claude-haiku-4-5" }],
  });
  assert.deepEqual(anthropicModels, ["claude-haiku-4-5", "claude-sonnet-5"]);

  const googleModels = parseModelList("google", {
    models: [
      { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
    ],
  });
  assert.deepEqual(googleModels, ["gemini-2.5-flash", "gemini-2.5-pro"]);

  assert.deepEqual(parseModelList("github", {}), []);
});

test("검증 요청은 키를 URL이 아닌 헤더에 담는다", () => {
  const openai = buildVerifyRequest("openai", "sk-test");
  const anthropic = buildVerifyRequest("anthropic", "sk-ant-test");
  const google = buildVerifyRequest("google", "AIza-test");
  const github = buildVerifyRequest("github", "ghp_test");

  assert.equal(openai.options.headers.Authorization, "Bearer sk-test");
  assert.equal(anthropic.options.headers["x-api-key"], "sk-ant-test");
  assert.equal(anthropic.options.headers["anthropic-dangerous-direct-browser-access"], "true");
  assert.equal(google.options.headers["x-goog-api-key"], "AIza-test");
  assert.equal(github.options.headers.Authorization, "Bearer ghp_test");
  for (const request of [openai, anthropic, google, github]) {
    assert.ok(!request.url.includes("test"), "키가 URL에 노출되면 안 됩니다");
  }
  assert.throws(() => buildVerifyRequest("notion", "x"), /지원하지 않는 제공자/);
});

test("대화 요청 본문이 제공자별 형식을 따른다", () => {
  const params = { model: "gpt-5", system: "지침", prompt: "안건" };

  const openaiBody = JSON.parse(buildChatRequest("openai", "sk", params).options.body);
  assert.equal(openaiBody.model, "gpt-5");
  assert.equal(openaiBody.messages[0].role, "system");
  assert.equal(openaiBody.messages[1].content, "안건");

  const anthropicBody = JSON.parse(buildChatRequest("anthropic", "sk", { ...params, model: "claude" }).options.body);
  assert.equal(anthropicBody.system, "지침");
  assert.equal(anthropicBody.messages[0].role, "user");
  assert.ok(anthropicBody.max_tokens > 0);

  const googleRequest = buildChatRequest("google", "AIza", { ...params, model: "gemini-2.5-pro" });
  const googleBody = JSON.parse(googleRequest.options.body);
  assert.ok(googleRequest.url.includes("gemini-2.5-pro"));
  assert.equal(googleBody.systemInstruction.parts[0].text, "지침");
  assert.equal(googleBody.contents[0].parts[0].text, "안건");

  assert.throws(() => buildChatRequest("github", "ghp", params), /대화를 지원하지 않는 제공자/);
});

test("대화 응답에서 발언 문장을 추출한다", () => {
  assert.equal(
    parseChatResponse("openai", { choices: [{ message: { content: " 제안합니다. " } }] }),
    "제안합니다.",
  );
  assert.equal(
    parseChatResponse("anthropic", { content: [{ type: "text", text: "반대합니다." }] }),
    "반대합니다.",
  );
  assert.equal(
    parseChatResponse("google", { candidates: [{ content: { parts: [{ text: "결정합니다." }] } }] }),
    "결정합니다.",
  );
  assert.throws(() => parseChatResponse("openai", { choices: [] }), /발언 내용을 찾지 못했습니다/);
});

test("GitHub 검증은 계정과 최근 리포지토리를 돌려준다", async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.endsWith("/user")) return jsonResponse({ login: "seoyeon" });
    return jsonResponse([{ name: "office" }, { name: "portfolio" }]);
  };

  const detail = await verifyProvider("github", "ghp_test", fakeFetch);

  assert.deepEqual(detail, { account: "seoyeon", repos: ["office", "portfolio"] });
  assert.equal(calls.length, 2);
});

test("검증 실패 상태 코드는 사용자 친화적 메시지로 바뀐다", async () => {
  const unauthorized = async () => jsonResponse({}, false, 401);

  await assert.rejects(() => verifyProvider("openai", "sk-bad", unauthorized), /키가 유효하지 않습니다/);
});

test("채널별 검증 요청이 올바른 주소와 인증 방식을 쓴다", () => {
  const gitlab = buildVerifyRequest("gitlab", "glpat-test");
  const figma = buildVerifyRequest("figma", "figd-test");

  assert.equal(gitlab.url, "https://gitlab.com/api/v4/user");
  assert.equal(gitlab.options.headers["PRIVATE-TOKEN"], "glpat-test");
  assert.equal(figma.url, "https://api.figma.com/v1/me");
  assert.equal(figma.options.headers["X-Figma-Token"], "figd-test");
  assert.throws(() => buildVerifyRequest("slack", "xoxb-test"), /지원하지 않는 제공자/);
  assert.throws(() => buildVerifyRequest("discord", "https://discord.com/api/webhooks/1/x"), /지원하지 않는 제공자/);
});

test("GitLab 검증은 계정과 최근 프로젝트를 돌려준다", async () => {
  const fakeFetch = async (url) => (url.includes("/projects")
    ? jsonResponse([{ name: "office" }, { name: "blog" }])
    : jsonResponse({ username: "seoyeon" }));

  assert.deepEqual(await verifyProvider("gitlab", "glpat-test", fakeFetch), {
    account: "seoyeon",
    repos: ["office", "blog"],
  });
});

test("VSCode 검증은 절대 경로만 받아 등록한다", async () => {
  assert.deepEqual(await verifyProvider("vscode", "/Users/me/projects/office"), {
    path: "/Users/me/projects/office",
  });
  assert.deepEqual(await verifyProvider("vscode", "C:\\projects\\office"), {
    path: "C:\\projects\\office",
  });
  await assert.rejects(() => verifyProvider("vscode", "projects/office"), /절대 경로/);
});

test("Canva 검증은 프로필 이름을 돌려준다", async () => {
  const request = buildVerifyRequest("canva", "canva-access-token");
  const fakeFetch = async () => jsonResponse({ profile: { display_name: "서연" } });

  assert.equal(request.url, "https://api.canva.com/rest/v1/users/me/profile");
  assert.equal(request.options.headers.Authorization, "Bearer canva-access-token");
  assert.deepEqual(await verifyProvider("canva", "canva-access-token", fakeFetch), { account: "서연" });
});

test("부서용 채널 검증 요청이 각 규격에 맞는다", () => {
  const linear = buildVerifyRequest("linear", "lin_api_test");
  assert.equal(linear.url, "https://api.linear.app/graphql");
  assert.equal(linear.options.headers.Authorization, "lin_api_test");
  assert.match(linear.options.body, /viewer/);

  assert.equal(buildVerifyRequest("airtable", "pat123").url, "https://api.airtable.com/v0/meta/whoami");

  const trello = buildVerifyRequest("trello", "KEY, TOKEN");
  assert.match(trello.url, /key=KEY&token=TOKEN/);
  assert.throws(() => buildVerifyRequest("trello", "KEY만"), /쉼표로 이어서/);
});

test("부서용 채널 검증 응답에서 계정을 뽑는다", async () => {
  const linear = async () => jsonResponse({ data: { viewer: { name: "서연" } } });
  const linearFail = async () => jsonResponse({ errors: [{ message: "bad" }] });
  const airtable = async () => jsonResponse({ email: "s@example.com" });
  const trello = async () => jsonResponse({ fullName: "서연" });

  assert.deepEqual(await verifyProvider("linear", "lin_api_test", linear), { account: "서연" });
  await assert.rejects(() => verifyProvider("linear", "bad", linearFail), /키가 유효하지 않습니다/);
  assert.deepEqual(await verifyProvider("airtable", "pat", airtable), { account: "s@example.com" });
  assert.deepEqual(await verifyProvider("trello", "k,t", trello), { account: "서연" });
});

test("마케팅·영업·데이터 채널 검증 요청이 각 규격에 맞는다", () => {
  assert.equal(buildVerifyRequest("posthog", "phx_1").url, "https://app.posthog.com/api/users/@me/");
  assert.equal(buildVerifyRequest("posthog", "phx_1").options.headers.Authorization, "Bearer phx_1");
  assert.match(buildVerifyRequest("pipedrive", "tok en").url, /api_token=tok%20en/, "토큰을 주소에 안전하게 넣어야 합니다.");
});

test("새 채널 응답에서 계정을 뽑고 실패를 가려낸다", async () => {
  const posthog = async () => jsonResponse({ email: "s@example.com" });
  const pipedrive = async () => jsonResponse({ data: { name: "지훈" } });
  const pipedriveFail = async () => jsonResponse({ success: false });

  assert.deepEqual(await verifyProvider("posthog", "k", posthog), { account: "s@example.com" });
  assert.deepEqual(await verifyProvider("pipedrive", "k", pipedrive), { account: "지훈" });
  await assert.rejects(() => verifyProvider("pipedrive", "bad", pipedriveFail), /키가 유효하지 않습니다/);
});

test("Figma 검증은 계정을 돌려준다", async () => {
  const figmaFetch = async () => jsonResponse({ handle: "seoyeon", email: "s@example.com" });

  assert.deepEqual(await verifyProvider("figma", "figd-test", figmaFetch), { account: "seoyeon" });
});

test("LLM 검증은 사용 가능한 모델 목록을 돌려준다", async () => {
  const fakeFetch = async () => jsonResponse({ data: [{ id: "gpt-5" }, { id: "gpt-5-mini" }, { id: "whisper-1" }] });

  const detail = await verifyProvider("openai", "sk-test", fakeFetch);

  assert.deepEqual(detail, { modelCount: 2, models: ["gpt-5", "gpt-5-mini"] });
});

test("대화 완성 요청은 본문을 보내고 문장을 돌려받는다", async () => {
  let captured = null;
  const fakeFetch = async (url, options) => {
    captured = { url, options };
    return jsonResponse({ content: [{ type: "text", text: "절충안을 제안합니다." }] });
  };

  const result = await requestChatCompletion(
    "anthropic",
    "sk-ant-test",
    { model: "claude-sonnet-5", system: "지침", prompt: "안건" },
    fakeFetch,
  );

  assert.deepEqual(result, {
    content: "절충안을 제안합니다.",
    usage: {
      inputTokens: 0,
      outputTokens: 0,
      cachedInputTokens: 0,
      cacheCreationInputTokens: 0,
      cacheCreation5mInputTokens: 0,
      cacheCreation1hInputTokens: 0,
      cacheReadInputTokens: 0,
      totalTokens: 0,
    },
  });
  assert.equal(captured.options.method, "POST");
});

test("대화 완성 요청은 제공자 응답의 실제 토큰 사용량을 함께 돌려준다", async () => {
  const fakeFetch = async () => jsonResponse({
    choices: [{ message: { content: "완료했습니다." } }],
    usage: {
      prompt_tokens: 1_200,
      completion_tokens: 300,
      total_tokens: 1_500,
      prompt_tokens_details: { cached_tokens: 400 },
    },
  });

  const result = await requestChatCompletion(
    "openai",
    "sk-test",
    { model: "gpt-5", system: "지침", prompt: "업무" },
    fakeFetch,
  );

  assert.deepEqual(result, {
    content: "완료했습니다.",
    usage: {
      inputTokens: 1_200,
      outputTokens: 300,
      cachedInputTokens: 400,
      cacheCreationInputTokens: 0,
      cacheCreation5mInputTokens: 0,
      cacheCreation1hInputTokens: 0,
      cacheReadInputTokens: 0,
      totalTokens: 1_500,
    },
  });
});

test("Anthropic 대화 응답의 캐시 토큰을 포함한 실제 사용량을 돌려준다", async () => {
  const fakeFetch = async () => jsonResponse({
    content: [{ type: "text", text: "검토했습니다." }],
    usage: {
      input_tokens: 900,
      output_tokens: 100,
      cache_creation: {
        ephemeral_5m_input_tokens: 200,
        ephemeral_1h_input_tokens: 100,
      },
      cache_read_input_tokens: 300,
    },
  });

  const result = await requestChatCompletion(
    "anthropic",
    "sk-ant-test",
    { model: "claude-sonnet", system: "지침", prompt: "업무" },
    fakeFetch,
  );

  assert.deepEqual(result, {
    content: "검토했습니다.",
    usage: {
      inputTokens: 1_500,
      outputTokens: 100,
      cachedInputTokens: 600,
      cacheCreationInputTokens: 300,
      cacheCreation5mInputTokens: 200,
      cacheCreation1hInputTokens: 100,
      cacheReadInputTokens: 300,
      totalTokens: 1_600,
    },
  });
});

test("Google 대화 응답의 usageMetadata를 실제 사용량으로 돌려준다", async () => {
  const fakeFetch = async () => jsonResponse({
    candidates: [{ content: { parts: [{ text: "분석했습니다." }] } }],
    usageMetadata: {
      promptTokenCount: 700,
      candidatesTokenCount: 120,
      totalTokenCount: 820,
      cachedContentTokenCount: 250,
    },
  });

  const result = await requestChatCompletion(
    "google",
    "AIza-test",
    { model: "gemini-2.5-pro", system: "지침", prompt: "업무" },
    fakeFetch,
  );

  assert.deepEqual(result, {
    content: "분석했습니다.",
    usage: {
      inputTokens: 700,
      outputTokens: 120,
      cachedInputTokens: 250,
      cacheCreationInputTokens: 0,
      cacheCreation5mInputTokens: 0,
      cacheCreation1hInputTokens: 0,
      cacheReadInputTokens: 0,
      totalTokens: 820,
    },
  });
});
