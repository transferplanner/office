import { strict as assert } from "node:assert";
import { test } from "node:test";

import { deliverableFileName } from "../src/domain/deliverable.js";

test("사람과 할 일을 붙여 나중에 알아볼 수 있게 짓는다", () => {
  assert.equal(deliverableFileName(["수아", "인스타 카피"], "짧은 글"), "수아 인스타 카피.txt");
});

test("파일 이름에 못 쓰는 글자를 걷어낸다", () => {
  const name = deliverableFileName(["지아", "로그인/회원가입 API: 1차"], "글");
  assert.ok(!/[\\/:*?"<>|]/.test(name), `${name} 에 못 쓰는 글자가 남았습니다.`);
  assert.equal(name, "지아 로그인 회원가입 API 1차.txt");
});

test("코드나 제목이 있으면 마크다운으로 저장한다", () => {
  assert.match(deliverableFileName(["현우", "인증"], "```js\nconst a = 1;\n```"), /\.md$/);
  assert.match(deliverableFileName(["유진", "기획"], "# 제목\n본문"), /\.md$/);
  assert.match(deliverableFileName(["유진", "기획"], "- 첫째\n- 둘째"), /\.md$/);
  assert.match(deliverableFileName(["유진", "기획"], "그냥 한 문단입니다."), /\.txt$/);
});

test("이름이 비어도 파일은 만들어진다", () => {
  assert.equal(deliverableFileName([null, "  "], "글"), "산출물.txt");
  assert.equal(deliverableFileName([], ""), "산출물.txt");
});

test("이름이 너무 길면 잘라 낸다", () => {
  const name = deliverableFileName(["서연", "가".repeat(200)], "글");
  assert.ok(name.length <= 64, `${name.length}자로 너무 깁니다.`);
});
