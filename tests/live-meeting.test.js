import test from "node:test";
import assert from "node:assert/strict";

import { meetings, employees } from "../src/data/office-data.js";
import { startMeeting } from "../src/domain/meeting.js";
import {
  applyTurnContent,
  buildTurnPrompt,
  clearTurnPending,
  markTurnPending,
} from "../src/domain/live-meeting.js";

const startedMeeting = () => startMeeting("auth-strategy", meetings);

test("발언 대기 표시는 turns와 visibleTurns 양쪽에 반영된다", () => {
  const meeting = startedMeeting();
  const pending = markTurnPending(meeting, "turn-1");

  assert.equal(pending.turns[0].pending, true);
  assert.equal(pending.visibleTurns[0].pending, true);
  assert.equal(meeting.turns[0].pending, undefined);
});

test("생성된 발언은 내용을 교체하고 실시간 표시를 남긴다", () => {
  const pending = markTurnPending(startedMeeting(), "turn-1");
  const applied = applyTurnContent(pending, "turn-1", "  세션 기반 인증을 제안합니다.  ");

  assert.equal(applied.turns[0].content, "세션 기반 인증을 제안합니다.");
  assert.equal(applied.visibleTurns[0].content, "세션 기반 인증을 제안합니다.");
  assert.equal(applied.turns[0].pending, false);
  assert.equal(applied.turns[0].live, true);
  assert.equal(pending.turns[0].live, undefined);
  assert.throws(() => applyTurnContent(pending, "turn-1", "   "), /발언 내용이 비어/);
});

test("대기 해제는 기존 대본 내용을 유지한다", () => {
  const meeting = startedMeeting();
  const scripted = meeting.turns[0].content;
  const cleared = clearTurnPending(markTurnPending(meeting, "turn-1"), "turn-1");

  assert.equal(cleared.turns[0].pending, false);
  assert.equal(cleared.turns[0].content, scripted);
  assert.equal(cleared.turns[0].live, undefined);
});

test("발언 프롬프트에 안건, 화자, 입장, 이전 발언이 담긴다", () => {
  const meeting = startedMeeting();
  const speaker = employees.find(({ id }) => id === "jinwoo");
  const { system, prompt } = buildTurnPrompt({
    meeting,
    turn: meeting.turns[1],
    speaker,
    priorTurns: [meeting.turns[0]],
    employees,
  });

  assert.match(system, /진우/);
  assert.match(system, /데이터 분석가/);
  assert.match(prompt, /인증 구조 결정 회의/);
  assert.match(prompt, /외부 AI 직원 연결/);
  assert.match(prompt, /현우: /);
  assert.match(prompt, /반대/);
});

test("첫 발언 프롬프트는 이전 발언이 없음을 알린다", () => {
  const meeting = startedMeeting();
  const speaker = employees.find(({ id }) => id === "hyunwoo");
  const { prompt } = buildTurnPrompt({
    meeting,
    turn: meeting.turns[0],
    speaker,
    priorTurns: [],
    employees,
  });

  assert.match(prompt, /아직 발언이 없습니다/);
});
