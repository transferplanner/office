import test from "node:test";
import assert from "node:assert/strict";

import {
  countActiveWork,
  createDashboardMetrics,
} from "../src/domain/metrics.js";

test("완료된 프로젝트를 제외한 진행 업무 건수와 상태별 건수를 계산한다", () => {
  const summary = countActiveWork([
    { id: "alpha", status: "진행 중" },
    { id: "beta", status: "검토" },
    { id: "gamma", status: "진행 중" },
    { id: "delta", status: "완료" },
  ]);

  assert.deepEqual(summary, {
    total: 3,
    byStatus: {
      "진행 중": 2,
      검토: 1,
    },
  });
});

test("프로젝트 팀이 없으면 진행 업무를 0건으로 계산한다", () => {
  assert.deepEqual(countActiveWork([]), { total: 0, byStatus: {} });
  assert.deepEqual(countActiveWork(null), { total: 0, byStatus: {} });
});

test("상태가 비어 있거나 잘못된 프로젝트 팀 항목은 미분류로 집계한다", () => {
  const summary = countActiveWork([
    { id: "empty", status: "   " },
    { id: "missing" },
    null,
  ]);

  assert.deepEqual(summary, {
    total: 3,
    byStatus: { 미분류: 3 },
  });
});

test("대시보드 지표는 직원 수, 오늘 받은 지시, 오늘 실제 비용에서 만들어진다", () => {
  const metrics = createDashboardMetrics({
    employees: [{ id: "a" }, { id: "b" }, { id: "c" }],
    workdays: {
      "t1::": {
        assignments: [
          { id: "a1", status: "working" },
          { id: "a2", status: "working" },
          { id: "a3", status: "done" },
        ],
      },
    },
    runningIds: ["t1::a1"],
    todayUsage: { costKrw: 4_820 },
    budgetKrw: 20_000,
  });

  assert.deepEqual(metrics, [
    { label: "활동 직원", value: "3명", detail: "1명 작업 중" },
    { label: "진행 업무", value: "3건", detail: "진행 중 2 · 완료 1" },
    { label: "오늘 사용량", value: "₩4,820", detail: "예산의 24%" },
  ]);
});

test("비용과 예산의 경계값을 안전하게 표시한다", () => {
  const zero = createDashboardMetrics({
    employees: [],
    workdays: {},
    runningIds: [],
    todayUsage: null,
    budgetKrw: 20_000,
  });
  const overBudget = createDashboardMetrics({
    employees: [],
    workdays: {},
    runningIds: [],
    todayUsage: { costKrw: 25_001.4 },
    budgetKrw: 20_000,
  });

  assert.deepEqual(zero[2], {
    label: "오늘 사용량",
    value: "₩0",
    detail: "예산의 0%",
  });
  assert.deepEqual(overBudget[2], {
    label: "오늘 사용량",
    value: "₩25,001",
    detail: "예산의 125%",
  });
});
