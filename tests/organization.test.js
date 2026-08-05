import test from "node:test";
import assert from "node:assert/strict";

import { departments, employees, initialDepartmentAssignments } from "../src/data/office-data.js";
import {
  applyDepartmentAssignments,
  createDepartmentAssignments,
  createEmployeeRoster,
  duplicateEmployeeRoster,
  moveEmployeeToDepartment,
} from "../src/domain/organization.js";

test("저장 자료를 초기 배치에 안전하게 병합한다", () => {
  const assignments = createDepartmentAssignments(
    { jinwoo: "planning", ghost: "development", sua: "unknown" },
    employees,
    departments,
    initialDepartmentAssignments,
  );

  assert.equal(assignments.jinwoo, "planning");
  assert.equal(assignments.sua, "marketing");
  assert.equal("ghost" in assignments, false);
});

test("미배치 직원을 부서로 이동하며 원본을 변경하지 않는다", () => {
  const assignments = createDepartmentAssignments({ jinwoo: null }, employees, departments, initialDepartmentAssignments);
  const moved = moveEmployeeToDepartment(assignments, "jinwoo", "planning", employees, departments);

  assert.notEqual(moved, assignments);
  assert.equal(assignments.jinwoo, null);
  assert.equal(moved.jinwoo, "planning");
  assert.equal(moveEmployeeToDepartment(moved, "jinwoo", "planning", employees, departments), moved);
});

test("없는 직원과 부서로 이동할 수 없다", () => {
  const assignments = createDepartmentAssignments({}, employees, departments, initialDepartmentAssignments);

  assert.throws(() => moveEmployeeToDepartment(assignments, "ghost", "planning", employees, departments), /존재하지 않는 직원/);
  assert.throws(() => moveEmployeeToDepartment(assignments, "jinwoo", "unknown", employees, departments), /존재하지 않는 부서/);
  assert.throws(() => moveEmployeeToDepartment(assignments, "jinwoo", null, employees, departments), /유효한 부서/);
});

test("배치를 직원 소속명에 반영하되 원본 직원을 변경하지 않는다", () => {
  const assignments = createDepartmentAssignments({}, employees, departments, initialDepartmentAssignments);
  const effectiveEmployees = applyDepartmentAssignments(employees, assignments, departments);

  assert.equal(effectiveEmployees.find(({ id }) => id === "seoyeon").department, "기획부");
  assert.equal(effectiveEmployees.find(({ id }) => id === "jinwoo").department, "회계부");
  assert.equal(employees.find(({ id }) => id === "seoyeon").department, "전략기획부");
});

test("직원을 복제하면 고유 ID와 안정적인 번호 이름을 부여한다", () => {
  const roster = createEmployeeRoster(employees, []);
  const duplicated = duplicateEmployeeRoster(roster, "hyunwoo");
  const original = duplicated.find(({ id }) => id === "hyunwoo");
  const clone = duplicated.find(({ id }) => id !== "hyunwoo" && id.startsWith("hyunwoo--"));

  assert.equal(duplicated.length, roster.length + 1);
  assert.equal(new Set(duplicated.map(({ id }) => id)).size, duplicated.length);
  assert.equal(original.name, "현우 1");
  assert.equal(clone.name, "현우 2");
  assert.equal(clone.baseEmployeeId, "hyunwoo");
  assert.equal(clone.role, original.role);
  assert.equal(clone.sprite, original.sprite);
  assert.equal(clone.model, original.model);
  assert.notEqual(clone.defaultPosition, original.defaultPosition);
  assert.equal(roster.find(({ id }) => id === "hyunwoo").name, "현우");
});

test("복제본을 다시 복제해도 같은 계보에서 다음 번호를 사용한다", () => {
  const twice = duplicateEmployeeRoster(
    duplicateEmployeeRoster(createEmployeeRoster(employees, []), "hyunwoo"),
    "hyunwoo--2",
  );

  assert.deepEqual(
    twice.filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo").map(({ name }) => name),
    ["현우 1", "현우 2", "현우 3"],
  );
  assert.throws(() => duplicateEmployeeRoster(twice, "missing"), /존재하지 않는 직원/);
});

test("저장된 복제 직원을 같은 ID와 번호로 복원한다", () => {
  const restored = createEmployeeRoster(employees, [
    { id: "hyunwoo--2", baseEmployeeId: "hyunwoo", instanceIndex: 2 },
  ]);

  assert.deepEqual(
    restored.filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo").map(({ id, name }) => [id, name]),
    [["hyunwoo", "현우 1"], ["hyunwoo--2", "현우 2"]],
  );
});

test("저장된 복제 정보가 계보 규칙과 다르면 복원하지 않는다", () => {
  const restored = createEmployeeRoster(employees, [
    { id: "arbitrary-id", baseEmployeeId: "hyunwoo", instanceIndex: 2 },
    { id: "ghost--2", baseEmployeeId: "ghost", instanceIndex: 2 },
    {
      id: "hyunwoo--9007199254740992",
      baseEmployeeId: "hyunwoo",
      instanceIndex: 9007199254740992,
    },
  ]);

  assert.equal(restored.length, employees.length);
  assert.equal(restored.some(({ isClone }) => isClone), false);
});

test("복제 번호가 안전 정수 최댓값이면 다음 복제를 거부한다", () => {
  const maximumIndex = Number.MAX_SAFE_INTEGER;
  const roster = createEmployeeRoster(employees, [{
    id: `hyunwoo--${maximumIndex}`,
    baseEmployeeId: "hyunwoo",
    instanceIndex: maximumIndex,
  }]);

  assert.throws(() => duplicateEmployeeRoster(roster, "hyunwoo"), /더 이상 복제할 수 없습니다/);
});
