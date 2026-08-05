import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  assertFilePath,
  assertFiles,
  branchName,
  parseRepo,
  pullRequestBody,
} from "../functions/github-pr.js";

test("저장소는 소유자/이름으로만 받는다", () => {
  assert.deepEqual(parseRepo("myname/office"), { owner: "myname", repo: "office" });
  assert.deepEqual(parseRepo("  https://github.com/myname/office.git "), { owner: "myname", repo: "office" });

  assert.throws(() => parseRepo("office"), /소유자\/이름/);
  assert.throws(() => parseRepo("myname/office/extra"), /소유자\/이름/);
  assert.throws(() => parseRepo(""), /소유자\/이름/);
});

test("브랜치 이름은 office 아래로 만들고 쓸 수 없는 글자를 걷어낸다", () => {
  const name = branchName("로그인 API: 1차 수정!", "20260805123000");
  assert.match(name, /^office\/[^\s:!]+$/);
  assert.ok(name.includes("20260805123000"));

  // 이름이 통째로 걸러져도 브랜치는 만들어져야 한다.
  assert.match(branchName("!!!", "1"), /^office\/change-1$/);
});

test("저장소 밖으로 새는 경로를 막는다", () => {
  assert.equal(assertFilePath("src/auth/token.js"), "src/auth/token.js");
  assert.equal(assertFilePath("./src/app.js"), "src/app.js");

  assert.throws(() => assertFilePath("/etc/passwd"), /상대 경로/);
  assert.throws(() => assertFilePath("~/.ssh/id_rsa"), /상대 경로/);
  assert.throws(() => assertFilePath("../../secrets.js"), /쓸 수 없는 경로/);
  assert.throws(() => assertFilePath(".git/config"), /쓸 수 없는 경로/);
  assert.throws(() => assertFilePath(""), /상대 경로/);
});

test("한 번에 올릴 수 있는 양을 제한한다", () => {
  const many = Array.from({ length: 21 }, (unused, i) => ({ path: `a${i}.js`, content: "x" }));
  assert.throws(() => assertFiles(many), /20개까지만/);
  assert.throws(() => assertFiles([]), /올릴 파일이 없습니다/);
  assert.throws(() => assertFiles([{ path: "a.js", content: "" }]), /빈 파일/);
  assert.throws(
    () => assertFiles([{ path: "a.js", content: "가".repeat(100_000) }]),
    /너무 큽니다/,
    "한글은 글자당 3바이트라 20만 바이트를 넘습니다.",
  );

  assert.deepEqual(assertFiles([{ path: "./src/a.js", content: "const a = 1;" }]), [
    { path: "src/a.js", content: "const a = 1;" },
  ]);
});

test("PR 본문에 누가 무엇을 왜 바꿨는지 담는다", () => {
  const body = pullRequestBody({
    author: "현우",
    summary: "만료된 토큰이 갱신되지 않던 문제를 고쳤습니다.",
    changes: ["refreshToken 만료 검사 추가", "재시도 한도를 3회로 제한"],
  });

  assert.match(body, /현우/);
  assert.match(body, /- refreshToken 만료 검사 추가/);
  assert.match(body, /- 재시도 한도를 3회로 제한/);
  assert.match(body, /병합 전에 코드를 확인/);
});

test("설명이 비어도 본문은 만들어진다", () => {
  const body = pullRequestBody({});
  assert.match(body, /\(설명 없음\)/);
});
