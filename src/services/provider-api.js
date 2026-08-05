import { normalizeUsage } from "../domain/metrics.js";
import {
  decodeToolCalls,
  encodeAssistantTurn,
  encodeToolResults,
  encodeTools,
  supportsTools,
} from "../domain/tool-protocol.js";
import { clipToolResult, MAX_TOOL_ROUNDS } from "../domain/tools.js";

const GITHUB_API = "https://api.github.com";
const GITLAB_API = "https://gitlab.com/api/v4";
// 추론형 모델은 답을 쓰기 전 속으로 생각한 분량까지 이 한도에서 깎아 간다.
// 빠듯하게 주면 생각만 하다 본문이 빈 채로 돌아온다.
const MAX_COMPLETION_TOKENS = 4000;
const REPO_PREVIEW_COUNT = 5;

// 계정 확인 뒤에 한 번 더 받는 목록. 서버 경유 검증도 같은 경로를 쓴다.
export const REPO_LIST_PATH = Object.freeze({
  github: `/user/repos?per_page=${REPO_PREVIEW_COUNT}&sort=updated`,
  gitlab: `/projects?membership=true&order_by=last_activity_at&per_page=${REPO_PREVIEW_COUNT}`,
});

const defaultFetch = (...args) => fetch(...args);

function anthropicHeaders(key) {
  return {
    "x-api-key": key,
    "anthropic-version": "2023-06-01",
    "anthropic-dangerous-direct-browser-access": "true",
  };
}

function githubHeaders(key) {
  return {
    Authorization: `Bearer ${key}`,
    Accept: "application/vnd.github+json",
  };
}

export function buildVerifyRequest(providerId, key) {
  if (providerId === "openai") {
    return {
      url: "https://api.openai.com/v1/models",
      options: { headers: { Authorization: `Bearer ${key}` } },
    };
  }
  if (providerId === "anthropic") {
    return {
      url: "https://api.anthropic.com/v1/models",
      options: { headers: anthropicHeaders(key) },
    };
  }
  if (providerId === "google") {
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/models",
      options: { headers: { "x-goog-api-key": key } },
    };
  }
  if (providerId === "github") {
    return {
      url: `${GITHUB_API}/user`,
      options: { headers: githubHeaders(key) },
    };
  }
  if (providerId === "gitlab") {
    return {
      url: `${GITLAB_API}/user`,
      options: { headers: { "PRIVATE-TOKEN": key } },
    };
  }
  if (providerId === "figma") {
    return {
      url: "https://api.figma.com/v1/me",
      options: { headers: { "X-Figma-Token": key } },
    };
  }
  if (providerId === "seedance") {
    return {
      url: "https://seegen.ai/api/v1/models",
      options: { headers: { Authorization: `Bearer ${key}` } },
    };
  }
  if (providerId === "canva") {
    return {
      url: "https://api.canva.com/rest/v1/users/me/profile",
      options: { headers: { Authorization: `Bearer ${key}` } },
    };
  }
  if (providerId === "linear") {
    return {
      url: "https://api.linear.app/graphql",
      options: {
        method: "POST",
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify({ query: "{ viewer { name email } }" }),
      },
    };
  }
  if (providerId === "airtable") {
    return {
      url: "https://api.airtable.com/v0/meta/whoami",
      options: { headers: { Authorization: `Bearer ${key}` } },
    };
  }
  if (providerId === "trello") {
    const [apiKey, token] = String(key).split(",").map((part) => part.trim());
    if (!apiKey || !token) {
      throw new Error("Trello는 키와 토큰을 쉼표로 이어서 넣어 주세요. 예: 키,토큰");
    }
    return {
      url: `https://api.trello.com/1/members/me?key=${encodeURIComponent(apiKey)}&token=${encodeURIComponent(token)}`,
      options: { headers: {} },
    };
  }
  if (providerId === "posthog") {
    return {
      url: "https://app.posthog.com/api/users/@me/",
      options: { headers: { Authorization: `Bearer ${key}` } },
    };
  }
  if (providerId === "pipedrive") {
    return {
      url: `https://api.pipedrive.com/v1/users/me?api_token=${encodeURIComponent(key)}`,
      options: { headers: {} },
    };
  }
  throw new Error(`지원하지 않는 제공자입니다: ${providerId}`);
}

const ABSOLUTE_PATH_PATTERN = /^(\/|~\/|[A-Za-z]:[\\/])/;

export function buildChatRequest(providerId, key, { model, system, prompt, maxTokens, tools, history = [] }) {
  const budget = Number.isFinite(maxTokens) && maxTokens > 0 ? maxTokens : MAX_COMPLETION_TOKENS;
  const toolBlock = encodeTools(providerId, tools) ?? {};

  if (providerId === "openai") {
    return {
      url: "https://api.openai.com/v1/chat/completions",
      options: {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_completion_tokens: budget,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
            ...history,
          ],
          ...toolBlock,
        }),
      },
    };
  }
  if (providerId === "anthropic") {
    return {
      url: "https://api.anthropic.com/v1/messages",
      options: {
        method: "POST",
        headers: { ...anthropicHeaders(key), "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_tokens: budget,
          system,
          messages: [{ role: "user", content: prompt }, ...history],
          ...toolBlock,
        }),
      },
    };
  }
  if (providerId === "google") {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      options: {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }, ...history],
          generationConfig: { maxOutputTokens: budget },
          ...toolBlock,
        }),
      },
    };
  }
  throw new Error(`대화를 지원하지 않는 제공자입니다: ${providerId}`);
}

// 본문이 비었을 때, 한도에 걸린 것인지 안전 필터에 걸린 것인지 구분해 알려 준다.
function emptyResponseReason(providerId, payload) {
  if (providerId === "openai" && payload?.choices?.[0]?.finish_reason === "length") return "length";
  if (providerId === "anthropic" && payload?.stop_reason === "max_tokens") return "length";
  if (providerId === "google") {
    const reason = payload?.candidates?.[0]?.finishReason;
    if (reason === "MAX_TOKENS") return "length";
    if (reason === "SAFETY" || reason === "PROHIBITED_CONTENT") return "safety";
  }
  return null;
}

export function parseChatResponse(providerId, payload) {
  let text = null;

  if (providerId === "openai") {
    text = payload?.choices?.[0]?.message?.content;
  } else if (providerId === "anthropic") {
    text = payload?.content
      ?.filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
  } else if (providerId === "google") {
    text = payload?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("");
  } else {
    throw new Error(`대화를 지원하지 않는 제공자입니다: ${providerId}`);
  }

  if (typeof text !== "string" || text.trim().length === 0) {
    const reason = emptyResponseReason(providerId, payload);
    if (reason === "length") {
      throw new Error("모델이 생각하는 데 응답 한도를 다 써서 본문을 내지 못했습니다. 추론을 적게 하는 모델로 바꾸거나 다시 시도해 주세요.");
    }
    if (reason === "safety") {
      throw new Error("모델이 안전 필터로 응답을 막았습니다. 지시 내용을 바꿔 다시 시도해 주세요.");
    }
    throw new Error("응답에서 발언 내용을 찾지 못했습니다.");
  }
  return text.trim();
}

// chat/completions로 부를 수 없는 것들. -pro와 deep-research 계열은 창구가 다르다.
const excludedOpenAiPattern = /(embedding|whisper|tts|audio|realtime|image|dall-e|moderation|transcribe|search|instruct|deep-research|computer-use|-pro$|-pro-)/;

export function parseModelList(providerId, payload) {
  if (providerId === "openai") {
    return (payload?.data ?? [])
      .map(({ id }) => id)
      .filter((id) => /^(gpt|o\d|chatgpt)/.test(id) && !excludedOpenAiPattern.test(id))
      .sort();
  }
  if (providerId === "anthropic") {
    return (payload?.data ?? []).map(({ id }) => id).sort();
  }
  if (providerId === "google") {
    return (payload?.models ?? [])
      .filter((model) => model.supportedGenerationMethods?.includes("generateContent"))
      .map(({ name }) => name.replace(/^models\//, ""))
      .sort();
  }
  return [];
}

// 429는 두 가지다: 잠깐 몰린 것(재시도 의미 있음)과 잔액·할당량 소진(재시도 무의미).
const QUOTA_EXHAUSTED_PATTERN = /insufficient_quota|exceeded your current quota|billing|credit balance|quota exceeded/i;

function isQuotaExhausted(detail) {
  return typeof detail === "string" && QUOTA_EXHAUSTED_PATTERN.test(detail);
}

function extractErrorDetail(payload) {
  if (!payload || typeof payload !== "object") return "";
  const error = payload.error ?? payload;
  const parts = [error.message, error.code, error.type, error.status]
    .filter((value) => typeof value === "string");
  return parts.join(" | ");
}

function describeHttpError(status, detail = "") {
  if (status === 401) return "키가 유효하지 않습니다.";
  if (status === 403) return "접근 권한이 없습니다. 키의 권한 범위를 확인해 주세요.";
  if (status === 429) {
    return isQuotaExhausted(detail)
      ? `사용 가능한 잔액이나 할당량이 없습니다. 제공자 콘솔에서 결제·한도를 확인해 주세요. (${detail})`
      : `요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.${detail ? ` (${detail})` : ""}`;
  }
  return `요청이 실패했습니다. (HTTP ${status})${detail ? ` ${detail}` : ""}`;
}

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// 요청 한도(429)는 잠시 기다렸다 다시 시도한다.
async function requestJson({ url, options }, fetchImpl, attempt = 0) {
  let response;
  try {
    response = await fetchImpl(url, options);
  } catch {
    throw new Error("네트워크 요청에 실패했습니다. 연결 상태를 확인해 주세요.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const detail = extractErrorDetail(payload);

    if (response.status === 429 && attempt < 3 && !isQuotaExhausted(detail)) {
      const retryAfter = Number(response.headers?.get?.("retry-after"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : 1500 * (2 ** attempt);
      await wait(delay);
      return requestJson({ url, options }, fetchImpl, attempt + 1);
    }
    throw new Error(describeHttpError(response.status, detail));
  }
  return response.json();
}

export async function verifyProvider(providerId, key, fetchImpl = defaultFetch) {
  if (providerId === "vscode") {
    if (!ABSOLUTE_PATH_PATTERN.test(key)) {
      throw new Error("절대 경로를 입력해 주세요. 예: /Users/me/projects/office");
    }
    return { path: key };
  }

  const payload = await requestJson(buildVerifyRequest(providerId, key), fetchImpl);

  // 계정 말고 목록을 한 번 더 받아야 하는 곳들.
  let extra = null;
  if (providerId === "github") {
    extra = await requestJson(
      {
        url: `${GITHUB_API}${REPO_LIST_PATH.github}`,
        options: { headers: githubHeaders(key) },
      },
      fetchImpl,
    );
  }
  if (providerId === "gitlab") {
    extra = await requestJson(
      {
        url: `${GITLAB_API}${REPO_LIST_PATH.gitlab}`,
        options: { headers: { "PRIVATE-TOKEN": key } },
      },
      fetchImpl,
    );
  }

  return interpretVerifyPayload(providerId, payload, extra);
}

// 응답에서 화면에 보일 값을 뽑는다. 열쇠가 브라우저에 있든 서버에 있든 같은 해석을 쓴다.
export function interpretVerifyPayload(providerId, payload, extra = null) {
  if (providerId === "github") {
    return { account: payload.login, repos: (extra ?? []).map(({ name }) => name) };
  }

  if (providerId === "gitlab") {
    return { account: payload.username, repos: (extra ?? []).map(({ name }) => name) };
  }

  if (providerId === "figma") {
    return { account: payload.handle ?? payload.email };
  }


  if (providerId === "seedance") {
    const models = payload?.data ?? payload?.models ?? [];
    return { modelCount: Array.isArray(models) ? models.length : 0 };
  }

  if (providerId === "canva") {
    return { account: payload.profile?.display_name ?? "Canva 사용자" };
  }
  if (providerId === "linear") {
    if (payload.errors?.length) {
      throw new Error("키가 유효하지 않습니다.");
    }
    return { account: payload.data?.viewer?.name ?? payload.data?.viewer?.email ?? "Linear 사용자" };
  }
  if (providerId === "airtable") {
    return { account: payload.email ?? payload.id ?? "Airtable 사용자" };
  }
  if (providerId === "trello") {
    return { account: payload.fullName ?? payload.username ?? "Trello 사용자" };
  }
  if (providerId === "posthog") {
    return { account: payload.email ?? payload.first_name ?? "PostHog 사용자" };
  }
  if (providerId === "pipedrive") {
    if (payload.success === false) {
      throw new Error("키가 유효하지 않습니다.");
    }
    return { account: payload.data?.name ?? payload.data?.email ?? "Pipedrive 사용자" };
  }

  const models = parseModelList(providerId, payload);
  return { modelCount: models.length, models };
}

function usageOf(providerId, payload) {
  return normalizeUsage(providerId, providerId === "google" ? payload.usageMetadata : payload.usage);
}

function addUsage(total, next) {
  return {
    inputTokens: total.inputTokens + (next.inputTokens ?? 0),
    outputTokens: total.outputTokens + (next.outputTokens ?? 0),
    cachedInputTokens: total.cachedInputTokens + (next.cachedInputTokens ?? 0),
    cacheCreationInputTokens: total.cacheCreationInputTokens + (next.cacheCreationInputTokens ?? 0),
    cacheCreation5mInputTokens: total.cacheCreation5mInputTokens + (next.cacheCreation5mInputTokens ?? 0),
    cacheCreation1hInputTokens: total.cacheCreation1hInputTokens + (next.cacheCreation1hInputTokens ?? 0),
    cacheReadInputTokens: total.cacheReadInputTokens + (next.cacheReadInputTokens ?? 0),
    totalTokens: total.totalTokens + (next.totalTokens ?? 0),
  };
}

// 열쇠 없이 요청 뼈대만 만든다. 인증은 서버가 붙인다.
export function buildServerChatRequest(providerId, params) {
  const { url, options } = buildChatRequest(providerId, "", params);
  const target = new URL(url);
  return {
    path: `${target.pathname}${target.search}`,
    method: "POST",
    body: JSON.parse(options.body),
  };
}

// 열쇠가 브라우저에 있으면 직접, 서버에 있으면 서버를 거쳐 부른다.
function askModel(providerId, key, params, { fetchImpl, serverCall }) {
  if (serverCall) {
    return serverCall(providerId, buildServerChatRequest(providerId, params));
  }
  return requestJson(buildChatRequest(providerId, key, params), fetchImpl);
}

export async function requestChatCompletion(
  providerId,
  key,
  params,
  fetchImpl = defaultFetch,
  { serverCall = null } = {},
) {
  const payload = await askModel(providerId, key, params, { fetchImpl, serverCall });
  return { content: parseChatResponse(providerId, payload), usage: usageOf(providerId, payload) };
}

// 모델이 도구를 부르면 실행해 결과를 돌려주고, 최종 답이 나올 때까지 이어 붙인다.
export async function requestWithTools(
  providerId,
  key,
  params,
  {
    tools = [], runTool, maxRounds = MAX_TOOL_ROUNDS,
    fetchImpl = defaultFetch, serverCall = null,
  } = {},
) {
  if (tools.length === 0 || typeof runTool !== "function" || !supportsTools(providerId)) {
    const single = await requestChatCompletion(providerId, key, params, fetchImpl, { serverCall });
    return { ...single, toolCalls: [] };
  }

  const history = [];
  const performed = [];
  let usage = normalizeUsage(providerId, {});

  for (let round = 0; round < maxRounds; round += 1) {
    const payload = await askModel(
      providerId, key, { ...params, tools, history }, { fetchImpl, serverCall },
    );
    usage = addUsage(usage, usageOf(providerId, payload));

    const calls = decodeToolCalls(providerId, payload);
    if (calls.length === 0) {
      return { content: parseChatResponse(providerId, payload), usage, toolCalls: performed };
    }

    const results = [];
    for (const call of calls) {
      let output;
      let failed = false;
      try {
        output = clipToolResult(await runTool(call.name, call.args));
      } catch (error) {
        failed = true;
        output = `도구 실행 실패: ${error instanceof Error ? error.message : "알 수 없는 오류"}`;
      }
      performed.push({ name: call.name, args: call.args, failed });
      results.push({ id: call.id, name: call.name, output, failed });
    }

    history.push(
      ...encodeAssistantTurn(providerId, payload, calls),
      ...encodeToolResults(providerId, results),
    );
  }

  // 왕복 한도까지 갔으면 도구 없이 한 번 더 물어 마무리 답을 받는다.
  const finalPayload = await askModel(
    providerId, key, { ...params, history }, { fetchImpl, serverCall },
  );
  usage = addUsage(usage, usageOf(providerId, finalPayload));
  return { content: parseChatResponse(providerId, finalPayload), usage, toolCalls: performed };
}
