import { strict as assert } from "node:assert";
import { test } from "node:test";

import { fetchFileText } from "../src/services/repository-service.js";

const ok = (body) => ({ ok: true, status: 200, text: async () => body });
const status = (code) => ({ ok: false, status: code, text: async () => "" });

test("정상 응답은 본문을 그대로 돌려준다", async () => {
  assert.equal(await fetchFileText("u", async () => ok("파일 내용")), "파일 내용");
});

test("한 번 실패하면 다시 받아 본다", async () => {
  let calls = 0;
  const flaky = async () => {
    calls += 1;
    if (calls === 1) throw new TypeError("Load failed");
    return ok("두 번째에 성공");
  };

  assert.equal(await fetchFileText("u", flaky), "두 번째에 성공");
  assert.equal(calls, 2);
});

test("계속 막히면 무엇을 해야 하는지 알려 준다", async () => {
  const blocked = async () => { throw new TypeError("Load failed"); };

  await assert.rejects(() => fetchFileText("u", blocked), (error) => {
    assert.match(error.message, /CORS 설정/);
    assert.match(error.message, /Load failed/, "원래 오류도 함께 남겨야 합니다.");
    return true;
  });
});

test("HTTP 오류는 상태에 맞는 안내를 준다", async () => {
  await assert.rejects(() => fetchFileText("u", async () => status(403)), /권한이 없습니다/);
  await assert.rejects(() => fetchFileText("u", async () => status(404)), /저장소에 없습니다/);
  await assert.rejects(() => fetchFileText("u", async () => status(500)), /HTTP 500/);
});
