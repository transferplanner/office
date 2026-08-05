import test from "node:test";
import assert from "node:assert/strict";

import { commitOrganizationChange, handleUiAction } from "../src/domain/app-controller.js";
import { createInitialState, duplicateEmployee } from "../src/domain/office-state.js";
import {
  createEmployeeRoster,
  duplicateEmployeeRoster,
  renameEmployeeRoster,
  serializeEmployeeNames,
} from "../src/domain/organization.js";
import { departments, employees, projectTeams } from "../src/data/office-data.js";
import { createOrganizationStorage } from "../src/services/organization-storage.js";
import { createOfficeViewModel } from "../src/view/office-view-model.js";

function createFakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    map,
  };
}

test("원본 직원명을 바꾸면 같은 baseEmployeeId의 복제본 이름도 번호와 함께 바뀐다", () => {
  const roster = duplicateEmployeeRoster(createEmployeeRoster(employees), "hyunwoo");
  const renamed = renameEmployeeRoster(roster, "hyunwoo", "  개발 리드  ");

  assert.deepEqual(
    renamed
      .filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo")
      .map(({ id, baseName, name }) => [id, baseName, name]),
    [
      ["hyunwoo", "개발 리드", "개발 리드 1"],
      ["hyunwoo--2", "개발 리드", "개발 리드 2"],
    ],
  );
  assert.equal(roster.find(({ id }) => id === "hyunwoo").baseName, "현우");
});

test("복제본에서 이름을 바꿔도 baseEmployeeId 계보 전체에 적용된다", () => {
  const roster = duplicateEmployeeRoster(createEmployeeRoster(employees), "hyunwoo");
  const renamed = renameEmployeeRoster(roster, "hyunwoo--2", "백엔드 담당");

  assert.deepEqual(
    renamed.filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo").map(({ name }) => name),
    ["백엔드 담당 1", "백엔드 담당 2"],
  );
});

test("이름 변경 뒤 복제한 직원은 변경된 이름과 다음 번호를 이어받는다", () => {
  const once = duplicateEmployeeRoster(createEmployeeRoster(employees), "hyunwoo");
  const renamed = renameEmployeeRoster(once, "hyunwoo", "플랫폼");
  const duplicated = duplicateEmployeeRoster(renamed, "hyunwoo--2");

  assert.deepEqual(
    duplicated.filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo").map(({ name }) => name),
    ["플랫폼 1", "플랫폼 2", "플랫폼 3"],
  );
});

test("복제본이 없는 직원의 변경 이름에는 번호를 붙이지 않는다", () => {
  const renamed = renameEmployeeRoster(createEmployeeRoster(employees), "seoyeon", "서연 팀장");

  assert.equal(renamed.find(({ id }) => id === "seoyeon").name, "서연 팀장");
  assert.deepEqual(serializeEmployeeNames(renamed), { seoyeon: "서연 팀장" });
});

test("빈 이름, 과도하게 긴 이름, 없는 직원은 거부한다", () => {
  const roster = createEmployeeRoster(employees);

  assert.throws(() => renameEmployeeRoster(roster, "seoyeon", "  "), /직원 이름/);
  assert.throws(() => renameEmployeeRoster(roster, "seoyeon", "가".repeat(31)), /직원 이름/);
  assert.throws(() => renameEmployeeRoster(roster, "ghost", "유령"), /존재하지 않는 직원/);
  assert.throws(() => renameEmployeeRoster(roster, "seoyeon", null), /직원 이름/);
});

test("저장된 baseEmployeeId별 이름을 복제 번호와 함께 복원한다", () => {
  const roster = createEmployeeRoster(
    employees,
    [{ id: "hyunwoo--2", baseEmployeeId: "hyunwoo", instanceIndex: 2 }],
    { hyunwoo: "플랫폼", ghost: "무시" },
  );

  assert.deepEqual(
    roster.filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo").map(({ name }) => name),
    ["플랫폼 1", "플랫폼 2"],
  );
  assert.equal(roster.some(({ name }) => name === "무시"), false);
});

test("조직 저장소가 직원명 맵을 저장하고 이전 스냅샷에는 빈 맵을 보완한다", () => {
  const fake = createFakeStorage();
  const storage = createOrganizationStorage(fake);
  const snapshot = {
    assignments: {},
    clones: [],
    employeeNames: { hyunwoo: "플랫폼" },
    departments,
    projectTeams,
  };

  assert.equal(storage.save(snapshot), true);
  assert.deepEqual(storage.load(), snapshot);

  const previous = createOrganizationStorage(createFakeStorage({
    "office.organization.v3": JSON.stringify({ assignments: {}, clones: [], teamNames: {} }),
  }));
  assert.deepEqual(previous.load(), {
    assignments: {},
    clones: [],
    employeeNames: {},
    departments,
    projectTeams,
  });
});

test("저장소에서 불러온 직원명은 앱 재시작 시 직원과 복제본에 적용된다", () => {
  const fake = createFakeStorage();
  const storage = createOrganizationStorage(fake);
  storage.save({
    assignments: { hyunwoo: "development", "hyunwoo--2": "development" },
    clones: [{ id: "hyunwoo--2", baseEmployeeId: "hyunwoo", instanceIndex: 2 }],
    employeeNames: { hyunwoo: "플랫폼" },
    departments,
    projectTeams,
  });

  const restarted = createInitialState({ organizationSnapshot: storage.load() });

  assert.deepEqual(
    restarted.employees
      .filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo")
      .map(({ name }) => name),
    ["플랫폼 1", "플랫폼 2"],
  );
});

test("상세 패널의 이름 변경 동작이 선택 직원과 같은 계보를 갱신한다", () => {
  const duplicated = duplicateEmployee(createInitialState(), "hyunwoo");
  const selected = { ...duplicated, selectedEmployeeId: "hyunwoo--2" };
  const result = handleUiAction(selected, {
    type: "rename-employee",
    employeeId: "hyunwoo--2",
    name: "플랫폼",
  });
  const viewModel = createOfficeViewModel(result.state);

  assert.equal(viewModel.employeePanel.employee.name, "플랫폼 2");
  assert.deepEqual(
    result.state.employees
      .filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo")
      .map(({ name }) => name),
    ["플랫폼 1", "플랫폼 2"],
  );
});

test("직원명 변경을 포함한 조직 스냅샷을 저장한다", () => {
  const previous = createInitialState();
  const renamed = handleUiAction(previous, {
    type: "rename-employee",
    employeeId: "seoyeon",
    name: "대표 서연",
  }).state;
  let savedSnapshot = null;

  const committed = commitOrganizationChange(previous, renamed, (snapshot) => {
    savedSnapshot = snapshot;
    return true;
  });

  assert.deepEqual(savedSnapshot.employeeNames, { seoyeon: "대표 서연" });
  assert.equal(committed.organizationError, null);
});
