import test from "node:test";
import assert from "node:assert/strict";

import { departments, projectTeams } from "../src/data/office-data.js";
import { createOrganizationStorage } from "../src/services/organization-storage.js";

function createFakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    map,
  };
}

const emptySnapshot = () => ({
  assignments: {},
  clones: [],
  employeeNames: {},
  departments,
  projectTeams,
});

test("조직 전체를 v4 전용 키에 저장하고 복원한다", () => {
  const fake = createFakeStorage();
  const storage = createOrganizationStorage(fake);
  const snapshot = {
    assignments: { seoyeon: "planning", jinwoo: null, "hyunwoo--2": "development" },
    clones: [{ id: "hyunwoo--2", baseEmployeeId: "hyunwoo", instanceIndex: 2 }],
    employeeNames: {},
    departments: [...departments, {
      id: "department-1",
      name: "법무부",
      description: "계약을 관리합니다.",
      accent: "#345678",
    }],
    projectTeams: projectTeams.map((team) => (
      team.id === "alpha" ? { ...team, name: "합격 설계", status: "진행 중" } : team
    )),
  };

  assert.equal(storage.save(snapshot), true);
  assert.deepEqual(storage.load(), snapshot);
  assert.ok(fake.map.has("office.organization.v4"));
});

test("저장값이 없거나 v4가 손상되면 기본 조직 스냅샷을 반환한다", () => {
  assert.deepEqual(createOrganizationStorage(createFakeStorage()).load(), emptySnapshot());
  assert.deepEqual(createOrganizationStorage(createFakeStorage({ "office.organization.v4": "{" })).load(), emptySnapshot());
  assert.deepEqual(createOrganizationStorage(createFakeStorage({ "office.organization.v4": "[]" })).load(), emptySnapshot());
});

test("v4가 손상되었지만 유효한 v3가 남아 있으면 이전 조직을 복구한다", () => {
  const storage = createOrganizationStorage(createFakeStorage({
    "office.organization.v4": "{",
    "office.organization.v3": JSON.stringify({
      assignments: { jinwoo: "planning" },
      clones: [],
      employeeNames: { jinwoo: "진우 선임" },
      teamNames: { alpha: "복구 프로젝트" },
    }),
  }));

  const restored = storage.load();
  assert.equal(restored.assignments.jinwoo, "planning");
  assert.equal(restored.employeeNames.jinwoo, "진우 선임");
  assert.equal(restored.projectTeams.find(({ id }) => id === "alpha").name, "복구 프로젝트");
});

test("저장소 오류가 앱을 중단시키지 않는다", () => {
  const broken = {
    getItem: () => { throw new Error("접근 불가"); },
    setItem: () => { throw new Error("접근 불가"); },
  };
  const storage = createOrganizationStorage(broken);

  assert.deepEqual(storage.load(), emptySnapshot());
  assert.equal(storage.save({ seoyeon: "planning" }), false);
});

test("기존 v2 부서 배치를 기본 부서와 프로젝트 팀을 포함한 v4 형식으로 마이그레이션한다", () => {
  const storage = createOrganizationStorage(createFakeStorage({
    "office.organization.v2": JSON.stringify({ jinwoo: "planning" }),
  }));

  assert.deepEqual(storage.load(), {
    assignments: { jinwoo: "planning" },
    clones: [],
    employeeNames: {},
    departments,
    projectTeams,
  });
});

test("기존 v3의 팀 이름과 직원 정보를 v4 조직 컬렉션으로 마이그레이션한다", () => {
  const storage = createOrganizationStorage(createFakeStorage({
    "office.organization.v3": JSON.stringify({
      assignments: { jinwoo: "planning" },
      clones: [{ id: "hyunwoo--2", baseEmployeeId: "hyunwoo", instanceIndex: 2 }],
      teamNames: { alpha: "합격 설계", ghost: "무시" },
      employeeNames: { hyunwoo: "개발자" },
    }),
  }));

  const migrated = storage.load();
  assert.deepEqual(migrated.assignments, { jinwoo: "planning" });
  assert.deepEqual(migrated.clones, [{ id: "hyunwoo--2", baseEmployeeId: "hyunwoo", instanceIndex: 2 }]);
  assert.deepEqual(migrated.employeeNames, { hyunwoo: "개발자" });
  assert.deepEqual(migrated.departments, departments);
  assert.equal(migrated.projectTeams.find(({ id }) => id === "alpha").name, "합격 설계");
  assert.equal(migrated.projectTeams.find(({ id }) => id === "beta").name, "프로젝트 베타");
  assert.equal(migrated.projectTeams.some(({ id }) => id === "ghost"), false);
  assert.equal("teamNames" in migrated, false);
});

test("v4 저장은 부서와 프로젝트 팀 컬렉션이 빠진 스냅샷을 거부한다", () => {
  const fake = createFakeStorage();
  const storage = createOrganizationStorage(fake);

  assert.equal(storage.save({ assignments: {}, clones: [], employeeNames: {} }), false);
  assert.equal(fake.map.has("office.organization.v4"), false);
});

test("v4 저장은 잘못된 복제 직원과 중복되거나 존재하지 않는 팀원을 거부한다", () => {
  const storage = createOrganizationStorage(createFakeStorage());
  const valid = emptySnapshot();

  assert.equal(storage.save({
    ...valid,
    clones: [{ id: "ghost--2", baseEmployeeId: "ghost", instanceIndex: 2 }],
  }), false);
  assert.equal(storage.save({
    ...valid,
    projectTeams: [{ ...projectTeams[0], memberIds: ["jinwoo", "jinwoo"] }],
  }), false);
  assert.equal(storage.save({
    ...valid,
    projectTeams: [{ ...projectTeams[0], memberIds: ["ghost"] }],
  }), false);
  assert.equal(storage.save({
    ...valid,
    clones: [{ id: "hyunwoo--2", baseEmployeeId: "hyunwoo", instanceIndex: 2 }],
    employeeNames: { "hyunwoo--2": "플랫폼 개발자" },
  }), false);
});
