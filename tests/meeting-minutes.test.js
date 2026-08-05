import test from "node:test";
import assert from "node:assert/strict";

import { buildGmailRawMessage, buildMeetingMinutes, isValidEmail } from "../src/domain/meeting-minutes.js";
import { createInitialState } from "../src/domain/office-state.js";
import { startMeeting } from "../src/domain/meeting.js";

function decodeBase64Url(value) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/");
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

test("회의록은 제목, 안건, 발언, 최종 결정을 담는다", () => {
  const state = createInitialState();
  const meeting = startMeeting("auth-strategy", state.meetings);
  const minutes = buildMeetingMinutes(meeting, state.employees, "2026년 8월 3일 오후 3:00");

  assert.equal(minutes.subject, "[회의록] 인증 구조 결정 회의");
  assert.ok(minutes.body.includes("안건: 외부 AI 직원 연결"));
  assert.ok(minutes.body.includes("일시: 2026년 8월 3일 오후 3:00"));
  assert.ok(minutes.body.includes("현우 (제안):"));
  assert.ok(minutes.body.includes("진우 (반대):"));
  assert.ok(minutes.body.includes("최종 결정: 절충안을 채택합니다."));
  assert.throws(() => buildMeetingMinutes({ turns: [] }, state.employees, ""), /회의 내용이 없어/);
});

test("Gmail 원문 메시지는 UTF-8 제목과 본문을 안전하게 담는다", () => {
  const raw = buildGmailRawMessage({
    to: "seoyeon@example.com",
    subject: "[회의록] 인증 구조 결정 회의",
    body: "안건: 인증 방식 결정\n최종 결정: 절충안",
  });

  assert.match(raw, /^[\w-]+$/);
  const decoded = decodeBase64Url(raw);
  assert.ok(decoded.startsWith("To: seoyeon@example.com\r\n"));
  assert.ok(decoded.includes("Subject: =?UTF-8?B?"));
  assert.ok(decoded.includes('Content-Type: text/plain; charset="UTF-8"'));
  const bodyBase64 = decoded.split("\r\n\r\n")[1];
  assert.ok(Buffer.from(bodyBase64, "base64").toString("utf8").includes("최종 결정: 절충안"));
});

test("이메일 주소 형식을 검증한다", () => {
  assert.equal(isValidEmail("seoyeon@example.com"), true);
  assert.equal(isValidEmail(" user@domain.co "), true);
  assert.equal(isValidEmail("broken@"), false);
  assert.equal(isValidEmail(""), false);
  assert.equal(isValidEmail(null), false);
  assert.throws(() => buildGmailRawMessage({ to: "broken@", subject: "s", body: "b" }), /이메일 주소를 확인/);
});
