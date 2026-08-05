import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  isServerProvider,
  SERVER_PROVIDER_IDS,
  verifyServerProvider,
} from "../src/services/server-providers.js";

function recorder(responses) {
  const calls = [];
  const call = async (providerId, request) => {
    calls.push({ providerId, ...request });
    return responses.shift() ?? {};
  };
  return { calls, call };
}

test("서버 열쇠를 쓰는 채널만 골라낸다", () => {
  assert.equal(isServerProvider("github"), true);
  assert.equal(isServerProvider("openai"), false, "대화 열쇠는 브라우저에 남는다.");
  assert.equal(isServerProvider("canva"), false, "Canva는 OAuth라 결이 다르다.");
  assert.equal(isServerProvider("vscode"), false, "VSCode는 열쇠가 아니라 로컬 경로다.");
  assert.equal(SERVER_PROVIDER_IDS.length, 9);
});


test("확인 요청에 열쇠가 실리지 않는다", async () => {
  const { calls, call } = recorder([{ login: "seoyeon" }, [{ name: "office" }]]);
  await verifyServerProvider("github", call);

  assert.deepEqual(calls.map(({ path }) => path), [
    "/user",
    "/user/repos?per_page=5&sort=updated",
  ]);
  for (const sent of calls) {
    assert.ok(!JSON.stringify(sent).includes("ghp_"), "브라우저가 열쇠를 보내면 안 됩니다.");
  }
});

test("계정과 목록을 함께 받는 채널은 두 번 부른다", async () => {
  const { call } = recorder([{ login: "seoyeon" }, [{ name: "office" }, { name: "planner" }]]);
  assert.deepEqual(await verifyServerProvider("github", call), {
    account: "seoyeon",
    repos: ["office", "planner"],
  });

  const gitlab = recorder([{ username: "seoyeon" }, [{ name: "odin" }]]);
  assert.deepEqual(await verifyServerProvider("gitlab", gitlab.call), {
    account: "seoyeon",
    repos: ["odin"],
  });
  assert.equal(gitlab.calls.length, 2);
});

test("한 번만 부르면 되는 채널은 한 번만 부른다", async () => {
  const { calls, call } = recorder([{ handle: "서연" }]);
  assert.deepEqual(await verifyServerProvider("figma", call), { account: "서연" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, "/v1/me");
});

test("Linear는 POST로 질의를 보낸다", async () => {
  const { calls, call } = recorder([{ data: { viewer: { name: "서연" } } }]);
  assert.deepEqual(await verifyServerProvider("linear", call), { account: "서연" });
  assert.equal(calls[0].method, "POST");
  assert.match(calls[0].body.query, /viewer/);
});

test("응답이 실패를 말하면 연결로 치지 않는다", async () => {
  const linear = recorder([{ errors: [{ message: "bad" }] }]);
  await assert.rejects(() => verifyServerProvider("linear", linear.call), /키가 유효하지 않습니다/);

  const pipedrive = recorder([{ success: false }]);
  await assert.rejects(() => verifyServerProvider("pipedrive", pipedrive.call), /키가 유효하지 않습니다/);
});

test("모르는 채널은 확인하지 않는다", async () => {
  const { call } = recorder([]);
  await assert.rejects(() => verifyServerProvider("openai", call), /다루지 않는 채널/);
});
