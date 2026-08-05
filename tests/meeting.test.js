import test from "node:test";
import assert from "node:assert/strict";

import { meetings } from "../src/data/office-data.js";
import { advanceMeeting, startMeeting } from "../src/domain/meeting.js";

test("회의를 시작하면 첫 발언이 활성화된다", () => {
  const meeting = startMeeting("auth-strategy", meetings);

  assert.equal(meeting.status, "running");
  assert.equal(meeting.currentTurnIndex, 0);
  assert.equal(meeting.visibleTurns.length, 1);
  assert.equal(meeting.visibleTurns[0].speakerId, "hyunwoo");
});

test("회의는 주장과 반박을 순서대로 공개하고 종료된다", () => {
  const first = startMeeting("auth-strategy", meetings);
  const second = advanceMeeting(first);
  const final = Array.from({ length: first.turns.length - 1 }, () => null).reduce(
    (meeting) => advanceMeeting(meeting),
    first,
  );

  assert.equal(second.visibleTurns.length, 2);
  assert.equal(second.visibleTurns[1].stance, "oppose");
  assert.equal(second.visibleTurns[1].replyTo, "hyunwoo");
  assert.equal(final.status, "completed");
  assert.equal(final.visibleTurns.length, final.turns.length);
  assert.equal(advanceMeeting(final), final);
});

test("발언이 하나뿐인 회의는 첫 발언을 공개하면서 완료된다", () => {
  const meeting = startMeeting("single", [{
    id: "single",
    turns: [{ speakerId: "seoyeon", content: "결정했습니다." }],
  }]);

  assert.equal(meeting.status, "completed");
  assert.equal(meeting.visibleTurns.length, 1);
});

test("빈 대본은 즉시 종료하고 없는 회의를 거부한다", () => {
  const emptyMeeting = startMeeting("empty", [{ id: "empty", turns: [] }]);

  assert.equal(emptyMeeting.status, "completed");
  assert.equal(emptyMeeting.visibleTurns.length, 0);
  assert.throws(() => startMeeting("missing", meetings), /존재하지 않는 회의/);
});
