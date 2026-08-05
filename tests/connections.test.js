import test from "node:test";
import assert from "node:assert/strict";

import {
  beginVerification,
  completeVerification,
  createConnectionsState,
  disconnectProvider,
  failVerification,
  isProviderConnected,
  providerCatalog,
  providerIdForEmployee,
} from "../src/domain/connections.js";

test("초기 연결 상태는 모든 제공자가 미연결이다", () => {
  const connections = createConnectionsState();
  const ids = providerCatalog.map(({ id }) => id);

  assert.deepEqual(ids, ["openai", "anthropic", "google", "github", "gitlab", "figma", "vscode", "seedance", "canva", "linear", "airtable", "trello", "posthog", "pipedrive"]);
  for (const id of ids) {
    assert.deepEqual(connections[id], { status: "disconnected", detail: null, error: null });
  }
});

test("검증 시작과 완료를 불변성을 유지하며 반영한다", () => {
  const initial = createConnectionsState();
  const verifying = beginVerification(initial, "github");
  const connected = completeVerification(verifying, "github", { account: "seoyeon" });

  assert.equal(initial.github.status, "disconnected");
  assert.equal(verifying.github.status, "verifying");
  assert.equal(connected.github.status, "connected");
  assert.deepEqual(connected.github.detail, { account: "seoyeon" });
  assert.equal(connected.openai, initial.openai);
  assert.equal(isProviderConnected(connected, "github"), true);
  assert.equal(isProviderConnected(connected, "openai"), false);
});

test("검증 실패는 오류를 저장하고 해제는 초기 상태로 되돌린다", () => {
  const failed = failVerification(createConnectionsState(), "openai", "키가 유효하지 않습니다.");
  const reset = disconnectProvider(failed, "openai");

  assert.equal(failed.openai.status, "failed");
  assert.equal(failed.openai.error, "키가 유효하지 않습니다.");
  assert.deepEqual(reset.openai, { status: "disconnected", detail: null, error: null });
});

test("알 수 없는 제공자는 거부한다", () => {
  const connections = createConnectionsState();

  assert.throws(() => beginVerification(connections, "notion"), /지원하지 않는 제공자/);
  assert.throws(() => isProviderConnected(connections, "notion"), /지원하지 않는 제공자/);
});

test("직원의 제공자 이름을 연결 식별자로 변환한다", () => {
  assert.equal(providerIdForEmployee({ provider: "OpenAI" }), "openai");
  assert.equal(providerIdForEmployee({ provider: "Anthropic" }), "anthropic");
  assert.equal(providerIdForEmployee({ provider: "Google" }), "google");
  assert.equal(providerIdForEmployee({ provider: "Unknown" }), null);
  assert.equal(providerIdForEmployee(null), null);
});
