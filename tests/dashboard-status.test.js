import { strict as assert } from "node:assert";
import { test } from "node:test";

import { countAssignments, createDashboardMetrics, systemStatus } from "../src/domain/metrics.js";

const workdays = {
  "t1::": {
    assignments: [
      { id: "a1", status: "working" },
      { id: "a2", status: "todo" },
      { id: "a3", status: "done" },
    ],
  },
  "t2::": {
    assignments: [
      { id: "a1", status: "blocked" },
      { id: "a2", status: "done" },
    ],
  },
};

test("오늘 지시를 상태별로 센다", () => {
  const counted = countAssignments(workdays);

  assert.equal(counted.total, 5);
  assert.equal(counted.byStatus["진행 중"], 1);
  assert.equal(counted.byStatus["대기"], 1);
  assert.equal(counted.byStatus["막힘"], 1);
  assert.equal(counted.byStatus["완료"], 2);
  // 아직 손대야 할 것
  assert.equal(counted.open, 3);
});

test("지시가 없으면 0으로 센다", () => {
  assert.deepEqual(countAssignments({}), { total: 0, open: 0, byStatus: {} });
  assert.deepEqual(countAssignments(null), { total: 0, open: 0, byStatus: {} });
});

test("진행 업무는 프로젝트 팀이 아니라 실제 지시 수를 보여준다", () => {
  const metrics = createDashboardMetrics({
    employees: [{ id: "e1" }, { id: "e2" }],
    workdays,
    runningIds: [],
    todayUsage: null,
    budgetKrw: 10000,
  });

  const work = metrics.find(({ label }) => label === "진행 업무");
  assert.equal(work.value, "5건");
  assert.match(work.detail, /진행 중 1/);
  assert.match(work.detail, /막힘 1/);
});

test("아무 지시도 없으면 그렇게 적는다", () => {
  const metrics = createDashboardMetrics({
    employees: [{ id: "e1" }],
    workdays: {},
    runningIds: [],
    todayUsage: null,
    budgetKrw: 10000,
  });

  const work = metrics.find(({ label }) => label === "진행 업무");
  assert.equal(work.value, "0건");
  assert.equal(work.detail, "받은 지시 없음");
});

test("활동 직원 설명은 지금 일하는 사람 수를 보여준다", () => {
  const idle = createDashboardMetrics({
    employees: [{ id: "e1" }, { id: "e2" }],
    workdays: {},
    runningIds: [],
    todayUsage: null,
    budgetKrw: 10000,
  });
  assert.equal(idle[0].value, "2명");
  assert.equal(idle[0].detail, "모두 쉬는 중");

  const busy = createDashboardMetrics({
    employees: [{ id: "e1" }, { id: "e2" }],
    workdays: {},
    runningIds: ["t1::a1", "t1::a2"],
    todayUsage: null,
    budgetKrw: 10000,
  });
  assert.equal(busy[0].detail, "2명 작업 중");
});

test("오류가 없으면 시스템 정상이다", () => {
  const status = systemStatus({ errors: [], employeeCount: 10, runningCount: 0 });

  assert.equal(status.label, "시스템 정상");
  assert.equal(status.tone, "ok");
  assert.equal(status.detail, "10명 연결됨");
});

test("일하는 중이면 그렇게 보여준다", () => {
  const status = systemStatus({ errors: [], employeeCount: 10, runningCount: 3 });

  assert.equal(status.label, "작업 중");
  assert.equal(status.tone, "busy");
  assert.equal(status.detail, "3명 작업 중");
});

test("오류가 있으면 건수를 보여준다", () => {
  const status = systemStatus({
    errors: ["모델이 연결되어 있지 않습니다.", null, "", "다른 오류"],
    employeeCount: 10,
    runningCount: 0,
  });

  assert.equal(status.label, "오류 2건");
  assert.equal(status.tone, "error");
  // 첫 오류를 그대로 보여 준다. 무슨 일인지 알아야 하니까.
  assert.equal(status.detail, "모델이 연결되어 있지 않습니다.");
});

test("오류가 일하는 중보다 먼저다", () => {
  const status = systemStatus({ errors: ["문제 발생"], employeeCount: 5, runningCount: 2 });

  assert.equal(status.tone, "error");
});
