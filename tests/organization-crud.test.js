import test from "node:test";
import assert from "node:assert/strict";

import {
  addDepartment,
  addProjectTeam,
  createInitialState,
  deleteDepartment,
  deleteProjectTeam,
  updateDepartment,
  updateProjectTeam,
} from "../src/domain/office-state.js";

test("기본 조직에 회계부와 고객지원부를 두고 진우와 도윤을 각각 배치한다", () => {
  const state = createInitialState();

  assert.deepEqual(
    state.departments.map(({ id, name }) => [id, name]),
    [
      ["planning", "기획부"],
      ["development", "개발부"],
      ["design", "디자인부"],
      ["marketing", "마케팅부"],
      ["accounting", "회계부"],
      ["support", "고객지원부"],
      ["sales", "영업부"],
    ],
  );
  assert.equal(state.departmentAssignments.jinwoo, "accounting");
  assert.equal(state.departmentAssignments.doyoon, "support");
  assert.equal(state.employees.find(({ id }) => id === "jinwoo").department, "회계부");
  assert.equal(state.employees.find(({ id }) => id === "doyoon").department, "고객지원부");
});

test("부서를 추가하고 이름, 설명, 색상을 불변성을 유지하며 수정한다", () => {
  const initial = createInitialState();
  const added = addDepartment(initial, {
    name: "  법무부  ",
    description: "  계약과 법률 위험을 관리합니다.  ",
    accent: "#345678",
  });
  const updated = updateDepartment(added, "department-1", {
    name: "준법지원부",
    description: "정책과 준법 위험을 관리합니다.",
    accent: "#123456",
  });

  assert.deepEqual(added.departments.at(-1), {
    id: "department-1",
    name: "법무부",
    description: "계약과 법률 위험을 관리합니다.",
    accent: "#345678",
  });
  assert.deepEqual(updated.departments.at(-1), {
    id: "department-1",
    name: "준법지원부",
    description: "정책과 준법 위험을 관리합니다.",
    accent: "#123456",
  });
  assert.equal(initial.departments.length, 7);
  assert.equal(added.departments.at(-1).name, "법무부");
  assert.notEqual(updated.departments, added.departments);
});

test("부서를 삭제하면 그 부서 직원만 미배치하며 다른 조직 상태는 보존한다", () => {
  const initial = createInitialState();
  const deleted = deleteDepartment(initial, "accounting");

  assert.equal(deleted.departments.some(({ id }) => id === "accounting"), false);
  assert.equal(deleted.departmentAssignments.jinwoo, null);
  assert.equal(deleted.employees.find(({ id }) => id === "jinwoo").department, "미배치");
  assert.equal(deleted.departmentAssignments.doyoon, "support");
  assert.equal(deleted.projectTeams, initial.projectTeams);
  assert.equal(initial.departmentAssignments.jinwoo, "accounting");
});

test("프로젝트 팀을 추가하고 모든 편집 가능 필드를 수정한다", () => {
  const initial = createInitialState();
  const added = addProjectTeam(initial, {
    name: "  프로젝트 감마  ",
    description: "  결제 자동화  ",
    status: "준비 중",
    memberIds: ["jinwoo", "doyoon"],
  });
  const teamId = added.projectTeams.at(-1).id;
  const updated = updateProjectTeam(added, teamId, {
    name: "프로젝트 결제",
    description: "결제와 정산 자동화",
    status: "진행 중",
    memberIds: ["seoyeon", "jinwoo", "doyoon"],
  });

  assert.deepEqual(added.projectTeams.at(-1), {
    id: teamId,
    name: "프로젝트 감마",
    description: "결제 자동화",
    status: "준비 중",
    memberIds: ["jinwoo", "doyoon"],
  });
  assert.deepEqual(updated.projectTeams.at(-1), {
    id: teamId,
    name: "프로젝트 결제",
    description: "결제와 정산 자동화",
    status: "진행 중",
    memberIds: ["seoyeon", "jinwoo", "doyoon"],
  });
  assert.notEqual(updated.projectTeams, added.projectTeams);
  assert.equal(added.projectTeams.at(-1).name, "프로젝트 감마");
});

test("한 직원은 여러 프로젝트 팀에 동시에 참여할 수 있다", () => {
  const initial = createInitialState();
  const added = addProjectTeam(initial, {
    name: "공동 프로젝트",
    description: "부서 간 협업",
    status: "진행 중",
    memberIds: ["jinwoo", "doyoon"],
  });
  const teamId = added.projectTeams.at(-1).id;
  const updated = updateProjectTeam(added, teamId, {
    name: "공동 프로젝트",
    description: "부서 간 협업",
    status: "진행 중",
    memberIds: ["jinwoo", "doyoon", "jinwoo"],
  });

  assert.deepEqual(updated.projectTeams.find(({ id }) => id === "alpha").memberIds, ["jinwoo"]);
  assert.deepEqual(updated.projectTeams.find(({ id }) => id === "beta").memberIds, ["doyoon"]);
  assert.deepEqual(updated.projectTeams.find(({ id }) => id === teamId).memberIds, ["jinwoo", "doyoon"]);
});

test("프로젝트 팀 삭제 시 화면의 팀 참조를 정리하되 저장소 파일 삭제를 요청하지 않는다", () => {
  const initial = createInitialState();
  const repositoryFiles = [{ path: "teams/alpha/spec.md", name: "spec.md" }];
  const state = {
    ...initial,
    activeProjectTeamId: "alpha",
    editingTeamId: "alpha",
    repository: {
      ...initial.repository,
      teamId: "alpha",
      status: "ready",
      files: repositoryFiles,
      viewer: { path: "teams/alpha/spec.md", name: "spec.md", content: "계약" },
    },
  };
  const deleted = deleteProjectTeam(state, "alpha");

  assert.equal(deleted.projectTeams.some(({ id }) => id === "alpha"), false);
  assert.equal(deleted.activeProjectTeamId, null);
  assert.equal(deleted.editingTeamId, null);
  assert.equal(deleted.repository.teamId, null);
  assert.equal(deleted.repository.status, "idle");
  assert.deepEqual(deleted.repository.files, []);
  assert.equal(deleted.repository.viewer, null);
  assert.equal(state.repository.files, repositoryFiles);
  assert.equal(state.repository.files[0].path, "teams/alpha/spec.md");
});

test("삭제한 팀과 무관한 활성, 편집, 저장소 참조는 그대로 둔다", () => {
  const initial = createInitialState();
  const state = {
    ...initial,
    activeProjectTeamId: "beta",
    editingTeamId: "beta",
    repository: { ...initial.repository, teamId: "beta" },
  };
  const deleted = deleteProjectTeam(state, "alpha");

  assert.equal(deleted.activeProjectTeamId, "beta");
  assert.equal(deleted.editingTeamId, "beta");
  assert.equal(deleted.repository, state.repository);
});

test("삭제한 부서와 프로젝트 팀의 식별자는 다시 사용하지 않는다", () => {
  const initial = createInitialState();
  const departmentAdded = addDepartment(initial, {
    name: "법무부",
    description: "법률 업무를 담당합니다.",
    accent: "#345678",
  });
  const departmentDeleted = deleteDepartment(departmentAdded, "department-1");
  const departmentAddedAgain = addDepartment(departmentDeleted, {
    name: "인사부",
    description: "인사 업무를 담당합니다.",
    accent: "#456789",
  });

  const teamAdded = addProjectTeam(initial, {
    name: "프로젝트 감마",
    description: "첫 번째 임시 프로젝트",
    status: "준비 중",
    memberIds: ["jinwoo"],
  });
  const firstTeamId = teamAdded.projectTeams.at(-1).id;
  const teamDeleted = deleteProjectTeam(teamAdded, firstTeamId);
  const teamAddedAgain = addProjectTeam(teamDeleted, {
    name: "프로젝트 델타",
    description: "두 번째 임시 프로젝트",
    status: "준비 중",
    memberIds: ["doyoon"],
  });

  assert.equal(departmentAddedAgain.departments.at(-1).id, "department-2");
  assert.match(firstTeamId, /^project-1-[0-9a-f-]{36}$/);
  assert.match(teamAddedAgain.projectTeams.at(-1).id, /^project-2-[0-9a-f-]{36}$/);
  assert.notEqual(teamAddedAgain.projectTeams.at(-1).id, firstTeamId);

  const restored = createInitialState({
    organizationSnapshot: {
      assignments: teamAddedAgain.departmentAssignments,
      clones: [],
      employeeNames: {},
      departments: departmentAddedAgain.departments,
      projectTeams: teamAddedAgain.projectTeams,
      idCounters: {
        department: departmentAddedAgain.organizationIdCounters.department,
        project: teamAddedAgain.organizationIdCounters.project,
      },
    },
  });
  assert.equal(addDepartment(restored, {
    name: "총무부",
    description: "총무 업무를 담당합니다.",
    accent: "#56789a",
  }).departments.at(-1).id, "department-3");
  assert.match(addProjectTeam(restored, {
    name: "프로젝트 엡실론",
    description: "세 번째 임시 프로젝트",
    status: "준비 중",
    memberIds: [],
  }).projectTeams.at(-1).id, /^project-3-[0-9a-f-]{36}$/);
});
