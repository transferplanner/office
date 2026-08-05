import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  efficiencyBoard,
  efficiencyGrade,
  recordEmployeeActivity,
  recordEmployeeTokens,
  sanitizeEmployeeStats,
  formatTokenCount,
} from "../src/domain/employee-stats.js";
import {
  createDismissal,
  dismissedEmployeeIds,
  formatLessonBlock,
  removeEmployeeFromState,
  sanitizeDismissals,
} from "../src/domain/dismissal.js";
import { buildAssignmentPrompt } from "../src/domain/workday.js";
import { buildBriefingPrompt } from "../src/domain/leader-briefing.js";
import { handleUiAction } from "../src/domain/app-controller.js";

test("토큰과 호출 횟수가 직원별로 쌓인다", () => {
  let stats = recordEmployeeTokens({}, "minji", { inputTokens: 100, outputTokens: 40 });
  stats = recordEmployeeTokens(stats, "minji", { inputTokens: 50, outputTokens: 10 });

  assert.equal(stats.minji.tokensIn, 150);
  assert.equal(stats.minji.tokensOut, 50);
  assert.equal(stats.minji.calls, 2);
});

test("활동 종류별로 집계된다", () => {
  let stats = recordEmployeeActivity({}, "minji", "done");
  stats = recordEmployeeActivity(stats, "minji", "blocked");
  stats = recordEmployeeActivity(stats, "minji", "meetingTurn");
  stats = recordEmployeeActivity(stats, "minji", "briefing");

  assert.equal(stats.minji.done, 1);
  assert.equal(stats.minji.blocked, 1);
  assert.equal(stats.minji.meetingTurns, 1);
  assert.equal(stats.minji.briefings, 1);
  assert.throws(() => recordEmployeeActivity(stats, "minji", "??"), /활동 종류/);
});

test("직원 없는 호출은 지표를 바꾸지 않는다", () => {
  assert.deepEqual(recordEmployeeTokens({}, null, { inputTokens: 10 }), {});
  assert.deepEqual(recordEmployeeActivity({}, "", "done"), {});
});

test("저장본에서 깨진 지표를 걸러 낸다", () => {
  const clean = sanitizeEmployeeStats({
    minji: { tokensIn: 10, tokensOut: "x", calls: -3, done: 2 },
    bad: null,
  });

  assert.equal(clean.minji.tokensIn, 10);
  assert.equal(clean.minji.tokensOut, 0);
  assert.equal(clean.minji.calls, 0);
  assert.equal(clean.minji.done, 2);
  assert.equal(clean.bad, undefined);
});

test("능률은 완료율이 기본이고 토큰 가성비로 보정된다", () => {
  const stats = {
    // 완료율 100%, 완료당 100토큰 (평균보다 저렴 → 가산)
    cheap: { tokensIn: 80, tokensOut: 20, calls: 2, done: 2, blocked: 0, working: 0, meetingTurns: 0, briefings: 0 },
    // 완료율 100%, 완료당 900토큰 (평균보다 비쌈 → 감산)
    pricey: { tokensIn: 800, tokensOut: 100, calls: 2, done: 1, blocked: 0, working: 0, meetingTurns: 0, briefings: 0 },
    // 완료율 0%
    stuck: { tokensIn: 10, tokensOut: 10, calls: 1, done: 0, blocked: 2, working: 0, meetingTurns: 0, briefings: 0 },
    // 기록 없음
    idle: { tokensIn: 0, tokensOut: 0, calls: 0, done: 0, blocked: 0, working: 0, meetingTurns: 0, briefings: 0 },
  };
  const { scoreOf } = efficiencyBoard(stats);

  assert.equal(scoreOf(stats.cheap), 100);
  assert.ok(scoreOf(stats.pricey) < 100);
  assert.ok(scoreOf(stats.pricey) >= 85);
  assert.ok(scoreOf(stats.stuck) <= 15);
  assert.equal(scoreOf(stats.idle), null);
});

test("등급이 점수 구간대로 갈린다", () => {
  assert.equal(efficiencyGrade(85).label, "높음");
  assert.equal(efficiencyGrade(50).label, "보통");
  assert.equal(efficiencyGrade(10).label, "낮음");
  assert.equal(efficiencyGrade(null).label, "데이터 없음");
});

test("토큰 수가 읽기 쉬운 단위로 줄어든다", () => {
  assert.equal(formatTokenCount(999), "999");
  assert.equal(formatTokenCount(1500), "1.5k");
  assert.equal(formatTokenCount(2_400_000), "2.4M");
});

test("해고 기록은 사유가 없으면 만들 수 없다", () => {
  assert.throws(
    () => createDismissal({ id: "f1", employeeId: "minji", name: "민지", role: "디자이너", reason: " " }),
    /해고 사유/,
  );
  const record = createDismissal({
    id: "f1", employeeId: "minji", name: "민지", role: "디자이너",
    reason: "반복된 마감 미준수", firedAt: "2026-08-04T10:00:00.000Z",
  });
  assert.equal(record.reason, "반복된 마감 미준수");
});

test("해고 사유가 남은 직원의 교훈 블록이 된다", () => {
  const block = formatLessonBlock([
    { name: "민지", role: "디자이너", reason: "반복된 마감 미준수" },
  ]);

  assert.match(block, /해고 사례/);
  assert.match(block, /같은 실수를 반복하면 안 됩니다/);
  assert.match(block, /민지 \(디자이너\): 반복된 마감 미준수/);
  assert.equal(formatLessonBlock([]), "");
});

test("교훈 블록이 업무·브리핑 프롬프트에 들어간다", () => {
  const lessonBlock = formatLessonBlock([{ name: "민지", role: "디자이너", reason: "마감 미준수" }]);

  const assignment = buildAssignmentPrompt({
    employee: { name: "진우", role: "분석가" },
    unitName: "알파", leaderTitle: "팀장", leaderName: "서연",
    task: "일", knowledge: null, priorNote: "", lessonBlock,
  });
  assert.match(assignment.system, /해고 사례/);

  const briefing = buildBriefingPrompt({
    leader: { name: "서연", role: "리더" },
    unitName: "알파", title: "본부장", members: [],
    knowledge: null, previousPlan: null, revisionNote: null,
    dateLabel: "8월 4일", lessonBlock,
  });
  assert.match(briefing.system, /해고 사례/);
});

function stateWithEmployee() {
  return {
    activeScene: "management",
    selectedEmployeeId: "minji",
    employees: [
      { id: "minji", name: "민지", role: "디자이너", department: "디자인" },
      { id: "jinwoo", name: "진우", role: "분석가", department: "데이터" },
    ],
    departmentAssignments: { minji: "design", jinwoo: "data" },
    projectTeams: [{
      id: "alpha",
      name: "알파",
      leaderId: "minji",
      memberIds: ["minji", "jinwoo"],
      subTeams: [{
        id: "s1", name: "파트", leaderId: "minji", memberIds: ["minji"],
        children: [{ id: "s2", name: "조", leaderId: null, memberIds: ["minji", "jinwoo"], children: [] }],
      }],
    }],
    management: { stats: {}, dismissals: [], dismissingId: "minji", sort: "efficiency", error: null },
  };
}

test("해고하면 조직 어디에도 남지 않는다", () => {
  const next = removeEmployeeFromState(stateWithEmployee(), "minji");

  assert.deepEqual(next.employees.map(({ id }) => id), ["jinwoo"]);
  assert.equal(next.departmentAssignments.minji, undefined);
  assert.equal(next.projectTeams[0].leaderId, null);
  assert.deepEqual(next.projectTeams[0].memberIds, ["jinwoo"]);
  assert.equal(next.projectTeams[0].subTeams[0].leaderId, null);
  assert.deepEqual(next.projectTeams[0].subTeams[0].memberIds, []);
  assert.deepEqual(next.projectTeams[0].subTeams[0].children[0].memberIds, ["jinwoo"]);
  assert.equal(next.selectedEmployeeId, null);
});

test("컨트롤러: 해고가 명단에 남고 직원이 사라진다", () => {
  const { state } = handleUiAction(stateWithEmployee(), {
    type: "dismiss-employee",
    id: "f1",
    employeeId: "minji",
    reason: "능률 저하가 반복되었습니다.",
    firedAt: "2026-08-04T10:00:00.000Z",
  });

  assert.equal(state.employees.length, 1);
  assert.equal(state.management.dismissals.length, 1);
  assert.equal(state.management.dismissals[0].name, "민지");
  assert.equal(state.management.dismissingId, null);
});

test("컨트롤러: 사유 없는 해고는 막힌다", () => {
  const { state } = handleUiAction(stateWithEmployee(), {
    type: "dismiss-employee",
    id: "f1",
    employeeId: "minji",
    reason: "  ",
    firedAt: "2026-08-04T10:00:00.000Z",
  });

  assert.equal(state.employees.length, 2);
  assert.match(state.management.error, /해고 사유/);
});

test("저장된 해고 명단을 복원하고 깨진 항목을 버린다", () => {
  const restored = sanitizeDismissals([
    { id: "f1", employeeId: "minji", name: "민지", reason: "사유" },
    { id: "f2", employeeId: "x", name: "y", reason: "  " },
    null,
  ]);

  assert.equal(restored.length, 1);
  assert.deepEqual(dismissedEmployeeIds(restored), ["minji"]);
});
