import { strict as assert } from "node:assert";
import { test } from "node:test";

import { createInitialState, deleteDepartment } from "../src/domain/office-state.js";
import { commitOrganizationChange } from "../src/domain/app-controller.js";
import { departments } from "../src/data/office-data.js";

// 예전 저장본에는 영업부가 없다. 그때 저장한 사장의 조직을 흉내 낸다.
function oldSnapshot() {
  const state = createInitialState();
  return {
    assignments: state.departmentAssignments,
    clones: [],
    employeeNames: {},
    departments: state.departments.filter(({ id }) => id !== "sales"),
    projectTeams: state.projectTeams,
    idCounters: state.organizationIdCounters,
  };
}

test("저장본에 없는 새 기본 부서는 다음 실행 때 합쳐진다", () => {
  const restored = createInitialState({ organizationSnapshot: oldSnapshot() });

  assert.ok(restored.departments.some(({ id }) => id === "sales"), "영업부가 합쳐져야 합니다.");
  assert.equal(restored.departments.length, departments.length);
  assert.equal(restored.departments.at(-1).id, "sales", "새 부서는 뒤에 붙습니다.");
});

test("사장이 고친 부서 이름은 합치기로 덮이지 않는다", () => {
  const snapshot = oldSnapshot();
  snapshot.departments = snapshot.departments.map((department) => (
    department.id === "planning" ? { ...department, name: "전략본부" } : department
  ));

  const restored = createInitialState({ organizationSnapshot: snapshot });

  assert.equal(restored.departments.find(({ id }) => id === "planning").name, "전략본부");
});

test("사장이 지운 기본 부서는 되살아나지 않는다", () => {
  const state = createInitialState();
  const deleted = deleteDepartment(state, "sales");

  assert.deepEqual(deleted.removedDepartmentIds, ["sales"]);

  let saved = null;
  commitOrganizationChange(state, deleted, (snapshot) => { saved = snapshot; return true; });
  assert.deepEqual(saved.removedDepartmentIds, ["sales"], "삭제 기록이 저장돼야 합니다.");

  const restored = createInitialState({ organizationSnapshot: saved });
  assert.ok(!restored.departments.some(({ id }) => id === "sales"), "지운 부서가 되살아났습니다.");
});

test("여러 부서를 지워도 각각 기억한다", () => {
  const state = createInitialState();
  const deleted = deleteDepartment(deleteDepartment(state, "sales"), "support");

  assert.deepEqual([...deleted.removedDepartmentIds].sort(), ["sales", "support"]);
});
