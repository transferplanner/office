import test from "node:test";
import assert from "node:assert/strict";

import {
  createInitialState,
  duplicateEmployee,
  moveEmployeeDepartment,
  selectEmployee,
  switchOrganization,
  updateOrganizationError,
} from "../src/domain/office-state.js";

test("초기 상태는 열 직원과 기본 조직을 제공한다", () => {
  const state = createInitialState();

  assert.equal(state.organizationMode, "functional");
  assert.equal(state.selectedEmployeeId, null);
  assert.equal(state.meeting.status, "idle");
  assert.equal(state.employees.length, 10);
  assert.equal(new Set(state.employees.map(({ id }) => id)).size, 10);
});

test("조직 모드를 불변성을 유지하며 전환한다", () => {
  const state = createInitialState();
  const nextState = switchOrganization(state, "project");

  assert.notEqual(nextState, state);
  assert.equal(nextState.organizationMode, "project");
  assert.equal(state.organizationMode, "functional");
  assert.equal(nextState.employees, state.employees);
  assert.equal(switchOrganization(nextState, "project"), nextState);
  assert.throws(() => switchOrganization(state, "unknown"), /지원하지 않는 조직 모드/);
});

test("저장된 배치를 복원하고 부서 이동 시 다른 상태를 보존한다", () => {
  const state = createInitialState({ departmentAssignments: { jinwoo: "planning" } });
  const moved = moveEmployeeDepartment(state, "doyoon", "development");

  assert.equal(state.employees.find(({ id }) => id === "jinwoo").department, "기획부");
  assert.equal(moved.employees.find(({ id }) => id === "doyoon").department, "개발부");
  assert.equal(moved.authUser, state.authUser);
  assert.equal(moved.connections, state.connections);
  assert.equal(moved.modelSelections, state.modelSelections);
  assert.equal(moved.meeting, state.meeting);
});

test("직원을 선택하고 잘못된 식별자를 거부한다", () => {
  const state = createInitialState();
  const firstSelection = selectEmployee(state, "seoyeon");
  const secondSelection = selectEmployee(firstSelection, "hyunwoo");

  assert.equal(firstSelection.selectedEmployeeId, "seoyeon");
  assert.equal(secondSelection.selectedEmployeeId, "hyunwoo");
  assert.equal(state.selectedEmployeeId, null);
  assert.throws(() => selectEmployee(state, "missing"), /존재하지 않는 직원/);
  assert.throws(() => selectEmployee(state, null), /유효한 직원/);
});

test("조직 저장 오류를 상태에 반영하고 해제한다", () => {
  const state = createInitialState();
  const failed = updateOrganizationError(state, "저장 실패");

  assert.equal(failed.organizationError, "저장 실패");
  assert.equal(updateOrganizationError(failed, null).organizationError, null);
});

test("복제 직원은 같은 부서에서 시작하고 이후 독립적으로 이동한다", () => {
  const state = createInitialState();
  const duplicated = duplicateEmployee(state, "hyunwoo");
  const clone = duplicated.employees.find(({ id }) => id === "hyunwoo--2");
  const moved = moveEmployeeDepartment(duplicated, clone.id, "planning");

  assert.equal(duplicated.employees.length, 11);
  assert.equal(duplicated.departmentAssignments[clone.id], "development");
  assert.equal(moved.departmentAssignments[clone.id], "planning");
  assert.equal(moved.departmentAssignments.hyunwoo, "development");
  assert.equal(moved.meetings, state.meetings);
});

test("복제 직원과 배치를 새 상태에서 복원한다", () => {
  const restored = createInitialState({
    organizationSnapshot: {
      assignments: { "hyunwoo--2": "planning" },
      clones: [{ id: "hyunwoo--2", baseEmployeeId: "hyunwoo", instanceIndex: 2 }],
    },
  });

  assert.equal(restored.employees.find(({ id }) => id === "hyunwoo--2").name, "현우 2");
  assert.equal(restored.employees.find(({ id }) => id === "hyunwoo--2").department, "기획부");
});
