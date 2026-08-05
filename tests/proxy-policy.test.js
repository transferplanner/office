import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  API_ALLOWLIST,
  isBlockedHost,
  isOwner,
  normalizeMethod,
  pickForwardHeaders,
  resolveTarget,
} from "../functions/proxy-policy.js";

const OWNER = "seoyeon.4507@gmail.com";

test("사장 계정만 함수를 쓸 수 있다", () => {
  assert.equal(isOwner({ email: OWNER, email_verified: true }, OWNER), true);
  assert.equal(isOwner({ email: " SEOYEON.4507@Gmail.com ", email_verified: true }, OWNER), true);
  assert.equal(isOwner({ email: "남남@gmail.com", email_verified: true }, OWNER), false,
    "다른 구글 계정으로 매출을 보면 안 됩니다.");
});

test("메일 인증이 안 된 계정은 사장으로 안 본다", () => {
  assert.equal(isOwner({ email: OWNER, email_verified: false }, OWNER), false);
  assert.equal(isOwner({ email: OWNER }, OWNER), false);
});

test("사장 주소가 비어 있으면 아무도 통과 못 한다", () => {
  assert.equal(isOwner({ email: OWNER, email_verified: true }, ""), false);
  assert.equal(isOwner({ email: OWNER, email_verified: true }, undefined), false);
  assert.equal(isOwner(null, OWNER), false);
});

test("허용 목록에 있는 주소만 중계한다", () => {
  assert.equal(
    resolveTarget("https://api.notion.com/v1/users/me"),
    "https://api.notion.com/v1/users/me",
  );
  assert.throws(() => resolveTarget("https://evil.example.com/steal"), /중계 목록에 없는/);
});

test("허용 목록은 하위 도메인까지만 열고 비슷한 이름은 막는다", () => {
  assert.ok(resolveTarget("https://us1.api.mailchimp.com/3.0/ping"));
  assert.throws(() => resolveTarget("https://api.notion.com.evil.io/x"), /중계 목록에 없는/);
  assert.throws(() => resolveTarget("https://notapi.notion.comx/x"), /중계 목록에 없는/);
});

test("내부망과 메타데이터 주소는 어떤 방식으로도 막는다", () => {
  for (const host of [
    "localhost", "127.0.0.1", "10.0.0.5", "192.168.1.1", "172.16.0.1",
    "169.254.169.254", "metadata.google.internal", "db.internal", "printer.local", "::1",
  ]) {
    assert.equal(isBlockedHost(host), true, `${host}가 열려 있습니다.`);
  }
  assert.equal(isBlockedHost("api.notion.com"), false);
  assert.equal(isBlockedHost(""), true);
});

test("페이지 읽기도 내부망은 못 뚫는다", () => {
  assert.throws(() => resolveTarget("https://169.254.169.254/latest/meta-data", { mode: "page" }), /내부망/);
  assert.throws(() => resolveTarget("https://localhost:8080/admin", { mode: "page" }), /내부망/);
});

test("페이지 읽기는 허용 목록 밖도 열지만 https만 받는다", () => {
  assert.equal(
    resolveTarget("https://example.com/pricing", { mode: "page" }),
    "https://example.com/pricing",
  );
  assert.throws(() => resolveTarget("http://example.com", { mode: "page" }), /https 주소만/);
  assert.throws(() => resolveTarget("file:///etc/passwd", { mode: "page" }), /https 주소만/);
  assert.throws(() => resolveTarget("그냥말", { mode: "page" }), /형식/);
});

test("브라우저가 보낸 헤더 중 필요한 것만 넘긴다", () => {
  const picked = pickForwardHeaders({
    authorization: "Bearer t",
    "notion-version": "2022-06-28",
    cookie: "session=비밀",
    host: "office-9a4d4.web.app",
    "x-forwarded-for": "1.2.3.4",
  });

  assert.deepEqual(Object.keys(picked).sort(), ["authorization", "notion-version"]);
  assert.ok(!("cookie" in picked), "쿠키를 남의 서버로 넘기면 안 됩니다.");
});

test("페이지 읽기는 언제나 GET으로 고정한다", () => {
  assert.equal(normalizeMethod("DELETE", { mode: "page" }), "GET");
  assert.equal(normalizeMethod("POST", { mode: "api" }), "POST");
  assert.throws(() => normalizeMethod("TRACE", { mode: "api" }), /쓸 수 없는 방식/);
});

test("허용 목록에는 브라우저에서 막히던 곳들이 들어 있다", () => {
  for (const host of ["api.notion.com", "api.atlassian.com", "api.zendesk.com"]) {
    assert.ok(API_ALLOWLIST.includes(host), `${host}가 목록에 없습니다.`);
  }
});
