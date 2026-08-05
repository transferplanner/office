import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  parseProviderKeys,
  resolveProviderRequest,
  SERVER_PROVIDER_IDS,
} from "../functions/provider-registry.js";

const KEYS = {
  github: "ghp_test",
  gitlab: "glpat_test",
  trello: "KEY, TOKEN",
  pipedrive: "pd_test",
  linear: "lin_api_test",
};

test("서버가 다루는 채널은 부서 채널 아홉이다", () => {
  assert.deepEqual([...SERVER_PROVIDER_IDS].sort(), [
    "airtable", "figma", "github", "gitlab", "linear",
    "pipedrive", "posthog", "seedance", "trello",
  ]);
});

test("LLM 열쇠는 서버에 두지 않는다", () => {
  // 대화는 브라우저가 직접 부른다. 함수를 거치면 느리고 시간 제한에 걸린다.
  for (const id of ["openai", "anthropic", "google"]) {
    assert.throws(() => resolveProviderRequest(id, "/v1/models", { [id]: "k" }), /다루지 않는 채널/);
  }
});


test("채널마다 정해진 주소와 인증 방식으로 요청을 만든다", () => {
  const github = resolveProviderRequest("github", "/user", KEYS);
  assert.equal(github.url, "https://api.github.com/user");
  assert.equal(github.headers.Authorization, "Bearer ghp_test");

  const gitlab = resolveProviderRequest("gitlab", "/user", KEYS);
  assert.equal(gitlab.url, "https://gitlab.com/api/v4/user");
  assert.equal(gitlab.headers["PRIVATE-TOKEN"], "glpat_test");

  const linear = resolveProviderRequest("linear", "/graphql", KEYS);
  assert.equal(linear.headers.Authorization, "lin_api_test", "Linear는 Bearer를 붙이지 않는다.");
});

test("주소에 열쇠를 넣는 채널은 질의 문자열로 붙인다", () => {
  const trello = new URL(resolveProviderRequest("trello", "/1/members/me", KEYS).url);
  assert.equal(trello.searchParams.get("key"), "KEY");
  assert.equal(trello.searchParams.get("token"), "TOKEN");

  const pipedrive = new URL(resolveProviderRequest("pipedrive", "/v1/users/me", KEYS).url);
  assert.equal(pipedrive.searchParams.get("api_token"), "pd_test");

  assert.throws(() => resolveProviderRequest("trello", "/1/members/me", { trello: "키만" }), /키,토큰/);
});

test("브라우저가 준 경로로 다른 서버에 갈 수 없다", () => {
  assert.throws(() => resolveProviderRequest("github", "//evil.example.com/steal", KEYS), /\/로 시작/);
  assert.throws(() => resolveProviderRequest("github", "/../../evil", KEYS), /경로 형식/);
  assert.throws(() => resolveProviderRequest("github", "https://evil.example.com", KEYS), /\/로 시작/);
  // GitLab은 /api/v4 아래로만 나갈 수 있어야 한다.
  assert.throws(() => resolveProviderRequest("gitlab", "/../../admin", KEYS), /경로 형식/);
});

test("서버에 열쇠가 없는 채널은 분명히 알린다", () => {
  assert.throws(() => resolveProviderRequest("figma", "/v1/me", KEYS), /열쇠가 서버에 없습니다/);
  assert.throws(() => resolveProviderRequest("figma", "/v1/me", { figma: "  " }), /열쇠가 서버에 없습니다/);
});

test("모르는 채널은 아예 받지 않는다", () => {
  assert.throws(() => resolveProviderRequest("evil", "/x", KEYS), /다루지 않는 채널/);
});

test("열쇠 묶음이 비었거나 깨졌을 때를 구분한다", () => {
  assert.deepEqual(parseProviderKeys(""), {});
  assert.deepEqual(parseProviderKeys(undefined), {});
  assert.equal(parseProviderKeys('{"github":"x"}').github, "x");
  assert.throws(() => parseProviderKeys("깨진 값"), /형식이 아닙니다/);
  assert.throws(() => parseProviderKeys("[1,2]"), /형식이 아닙니다/);
});
