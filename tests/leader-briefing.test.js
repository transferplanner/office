import test from "node:test";
import assert from "node:assert/strict";

import {
  briefingKey,
  buildBriefingPrompt,
  formatBriefingTime,
  isBriefingDue,
  isValidDailyTime,
  sanitizeBriefingSchedules,
  splitBriefing,
  toDateKey,
  BRIEFING_STATUS,
  isApprovalStatus,
} from "../src/domain/leader-briefing.js";
import { handleUiAction } from "../src/domain/app-controller.js";
import { createInitialState } from "../src/domain/office-state.js";

test("시각 형식을 검증한다", () => {
  assert.equal(isValidDailyTime("09:30"), true);
  assert.equal(isValidDailyTime("23:59"), true);
  assert.equal(isValidDailyTime("24:00"), false);
  assert.equal(isValidDailyTime("9:30"), false);
  assert.equal(isValidDailyTime(null), false);
});

test("정한 시각이 지났고 오늘 아직 안 돌았으면 실행 대상이다", () => {
  const now = new Date(2026, 7, 3, 10, 0, 0);

  assert.equal(isBriefingDue({ time: "09:00", lastRunDate: null }, now), true);
  assert.equal(isBriefingDue({ time: "11:00", lastRunDate: null }, now), false);
  assert.equal(isBriefingDue({ time: "09:00", lastRunDate: "2026-08-03" }, now), false);
  assert.equal(isBriefingDue({ time: "09:00", lastRunDate: "2026-08-02" }, now), true);
  assert.equal(isBriefingDue(null, now), false);
});

test("시각 표기와 날짜 키를 만든다", () => {
  assert.equal(formatBriefingTime("09:05"), "오전 9:05");
  assert.equal(formatBriefingTime("13:00"), "오후 1:00");
  assert.equal(formatBriefingTime("00:30"), "오전 12:30");
  assert.equal(toDateKey(new Date(2026, 7, 3)), "2026-08-03");
  assert.equal(briefingKey("alpha", null), "alpha::");
  assert.equal(briefingKey("alpha", "sub-1"), "alpha::sub-1");
});

test("저장된 일정에서 잘못된 항목을 걸러낸다", () => {
  const cleaned = sanitizeBriefingSchedules({
    "alpha::": { time: "09:00", lastRunDate: "2026-08-02" },
    "alpha::bad": { time: "25:00" },
    "beta::": { time: "18:00", lastRunDate: 5 },
  });

  assert.deepEqual(Object.keys(cleaned), ["alpha::", "beta::"]);
  assert.equal(cleaned["beta::"].lastRunDate, null);
  assert.deepEqual(sanitizeBriefingSchedules(null), {});
});

test("보고 프롬프트에 팀원과 자료가 들어간다", () => {
  const { system, prompt } = buildBriefingPrompt({
    leader: { name: "서연", role: "리더" },
    unitName: "오딘 플래너",
    title: "팀장",
    members: [{ name: "진우", role: "분석가" }],
    knowledge: "[spec.md]\n핵심 자료",
    previousPlan: "- 진우: 자료 정리",
    dateLabel: "2026년 8월 3일",
  });

  assert.ok(system.includes('"오딘 플래너"'));
  assert.ok(system.includes('팀장 "서연"'));
  assert.ok(prompt.includes("진우 (분석가)"));
  assert.ok(prompt.includes("어제 계획"));
  assert.ok(prompt.includes("핵심 자료"));
});

test("생성된 글을 네 항목으로 나눈다", () => {
  const split = splitBriefing([
    "[지난 결과]", "어제 자료를 정리했습니다.", "",
    "[문제점]", "- 자료가 흩어져 있습니다.", "",
    "[해결방안]", "- 저장소를 한곳으로 모읍니다.", "",
    "[오늘 계획]", "- 진우: 자료 이관",
  ].join("\n"));

  assert.equal(split.results, "어제 자료를 정리했습니다.");
  assert.equal(split.problems, "- 자료가 흩어져 있습니다.");
  assert.equal(split.solutions, "- 저장소를 한곳으로 모읍니다.");
  assert.equal(split.plan, "- 진우: 자료 이관");
  assert.equal(splitBriefing("형식 없는 글").results, "형식 없는 글");
  assert.equal(splitBriefing("형식 없는 글").plan, "");
  assert.throws(() => splitBriefing("   "), /비어 있습니다/);
});

test("승인 상태 이름을 제공한다", () => {
  assert.equal(BRIEFING_STATUS.pending, "승인 대기");
  assert.equal(BRIEFING_STATUS.approved, "승인됨");
  assert.equal(BRIEFING_STATUS.revision, "부분 수정 요청");
  assert.equal(BRIEFING_STATUS.rejected, "거절됨");
  assert.equal(isApprovalStatus("approved"), true);
  assert.equal(isApprovalStatus("없음"), false);
});

test("수정 요청은 프롬프트에 반영된다", () => {
  const { prompt } = buildBriefingPrompt({
    leader: { name: "서연", role: "리더" },
    unitName: "오딘 플래너",
    title: "팀장",
    members: [],
    knowledge: null,
    previousPlan: null,
    revisionNote: "일정을 더 구체적으로",
    dateLabel: "2026년 8월 3일",
  });

  assert.ok(prompt.includes("대표의 수정 요청"));
  assert.ok(prompt.includes("일정을 더 구체적으로"));
});

test("승인·부분수정·거절이 보고 상태에 반영된다", () => {
  const base = createInitialState();
  const withResult = {
    ...base,
    briefings: {
      ...base.briefings,
      results: {
        "alpha::": { dateLabel: "8월 3일", results: "A", problems: "B", solutions: "C", plan: "D", status: "pending" },
      },
    },
  };

  const approved = handleUiAction(withResult, {
    type: "review-briefing", key: "alpha::", status: "approved",
  }).state;
  assert.equal(approved.briefings.results["alpha::"].status, "approved");

  const revised = handleUiAction(withResult, {
    type: "review-briefing", key: "alpha::", status: "revision", note: "일정 구체화",
  }).state;
  assert.equal(revised.briefings.results["alpha::"].status, "revision");
  assert.equal(revised.briefings.results["alpha::"].revisionNote, "일정 구체화");

  const rejected = handleUiAction(withResult, {
    type: "review-briefing", key: "alpha::", status: "rejected",
  }).state;
  assert.equal(rejected.briefings.results["alpha::"].status, "rejected");
  assert.equal(rejected.briefings.results["alpha::"].revisionNote, "");

  assert.equal(withResult.briefings.results["alpha::"].status, "pending");
  assert.throws(() => handleUiAction(withResult, {
    type: "review-briefing", key: "alpha::", status: "없음",
  }), /알 수 없는 승인 상태/);
});
