import test from "node:test";
import assert from "node:assert/strict";

import { createInitialState } from "../src/domain/office-state.js";
import {
  commitOrganizationChange,
  handleUiAction,
  resolveFocusWrap,
} from "../src/domain/app-controller.js";

test("회의실 진입은 회의를 시작하지 않고 시작 동작과 분리된다", () => {
  const initial = createInitialState();
  const entered = handleUiAction(initial, { type: "scene", scene: "meeting" });
  const started = handleUiAction(entered.state, { type: "start-meeting" });

  assert.equal(entered.state.activeScene, "meeting");
  assert.equal(entered.state.meeting.status, "idle");
  assert.equal(started.state.meeting.status, "running");
  assert.equal(started.focusSelector, '[data-action="advance-meeting"]');
});

test("회의를 마지막 발언까지 진행하면 다시 회의하기로 초점을 옮긴다", () => {
  let result = handleUiAction(createInitialState(), { type: "start-meeting" });

  while (result.state.meeting.status === "running") {
    result = handleUiAction(result.state, { type: "advance-meeting" });
  }

  assert.equal(result.state.meeting.visibleTurns.length, 4);
  assert.equal(result.focusSelector, '[data-action="restart-meeting"]');
});

test("직원 서랍은 실제 호출 버튼의 고유 위치로 초점을 복귀시킨다", () => {
  const opened = handleUiAction(createInitialState(), {
    type: "employee",
    employeeId: "seoyeon",
    invokerKey: "team-seoyeon",
  });
  const closed = handleUiAction(opened.state, { type: "close-employee" });

  assert.equal(opened.state.selectedEmployeeId, "seoyeon");
  assert.equal(opened.state.employeeInvokerKey, "team-seoyeon");
  assert.equal(opened.focusSelector, ".drawer-close");
  assert.equal(closed.state.selectedEmployeeId, null);
  assert.equal(closed.focusSelector, '[data-invoker-key="team-seoyeon"]');
});

test("서랍 안의 Tab 이동은 양 끝에서만 순환한다", () => {
  assert.equal(resolveFocusWrap({ shiftKey: true, activeIndex: 0, focusableCount: 2 }), 1);
  assert.equal(resolveFocusWrap({ shiftKey: false, activeIndex: 1, focusableCount: 2 }), 0);
  assert.equal(resolveFocusWrap({ shiftKey: false, activeIndex: 0, focusableCount: 2 }), null);
});

test("조직도 보기와 부서 이동 동작을 처리한다", () => {
  const initial = createInitialState();
  const entered = handleUiAction(initial, { type: "scene", scene: "organization" });
  const projects = handleUiAction(entered.state, { type: "organization", mode: "project" });
  const moved = handleUiAction(projects.state, {
    type: "move-department",
    employeeId: "jinwoo",
    departmentId: "planning",
  });

  assert.equal(entered.state.activeScene, "organization");
  assert.equal(projects.state.organizationMode, "project");
  assert.equal(moved.state.departmentAssignments.jinwoo, "planning");
  assert.equal(moved.focusSelector, '[data-action="move-department"][data-employee-id="jinwoo"]');
});

test("조직 저장 실패 시 이동 전 상태로 롤백하고 오류를 남긴다", () => {
  const previous = createInitialState();
  const moved = handleUiAction(previous, {
    type: "move-department",
    employeeId: "jinwoo",
    departmentId: "planning",
  }).state;
  const failed = commitOrganizationChange(previous, moved, () => false);
  const saved = commitOrganizationChange(previous, moved, () => true);

  assert.equal(failed.departmentAssignments.jinwoo, "accounting");
  assert.equal(failed.employees.find(({ id }) => id === "jinwoo").department, "회계부");
  assert.match(failed.organizationError, /저장하지 못했습니다/);
  assert.equal(saved.departmentAssignments.jinwoo, "planning");
  assert.equal(saved.organizationError, null);
});

test("직원 복제 동작은 새 독립 직원을 만들고 원래 버튼으로 초점을 돌린다", () => {
  const initial = createInitialState();
  const result = handleUiAction(initial, { type: "duplicate-employee", employeeId: "hyunwoo" });

  assert.equal(result.state.employees.length, 11);
  assert.equal(result.state.employees.find(({ id }) => id === "hyunwoo").name, "현우 1");
  assert.equal(result.state.employees.find(({ id }) => id === "hyunwoo--2").name, "현우 2");
  assert.equal(result.focusSelector, '[data-action="duplicate-employee"][data-employee-id="hyunwoo"]');
});

test("조직 CRUD UI 동작을 상태 함수에 연결한다", () => {
  let state = createInitialState();

  state = handleUiAction(state, {
    type: "add-department",
    input: { name: "법무부", description: "계약 관리", accent: "#345678" },
  }).state;
  assert.equal(state.departments.at(-1).id, "department-1");

  state = handleUiAction(state, {
    type: "update-department",
    departmentId: "department-1",
    input: { name: "준법지원부", description: "준법 관리", accent: "#123456" },
  }).state;
  assert.equal(state.departments.at(-1).name, "준법지원부");

  state = handleUiAction(state, {
    type: "add-project-team",
    input: {
      name: "공동 프로젝트",
      description: "협업",
      status: "진행 중",
      memberIds: ["jinwoo", "doyoon"],
    },
  }).state;
  const projectTeamId = state.projectTeams.at(-1).id;
  assert.match(projectTeamId, /^project-1-[0-9a-f-]{36}$/);

  state = handleUiAction(state, {
    type: "update-project-team",
    teamId: projectTeamId,
    input: {
      name: "정산 프로젝트",
      description: "정산 협업",
      status: "완료",
      memberIds: ["jinwoo"],
    },
  }).state;
  assert.equal(state.projectTeams.at(-1).status, "완료");

  state = handleUiAction(state, { type: "delete-department", departmentId: "department-1" }).state;
  state = handleUiAction(state, { type: "delete-project-team", teamId: projectTeamId }).state;
  assert.equal(state.departments.some(({ id }) => id === "department-1"), false);
  assert.equal(state.projectTeams.some(({ id }) => id === projectTeamId), false);
});

test("조직 변경 저장 스냅샷은 v4 컬렉션을 포함하고 이전 teamNames를 쓰지 않는다", () => {
  const previous = createInitialState();
  const next = handleUiAction(previous, {
    type: "add-department",
    input: { name: "법무부", description: "계약 관리", accent: "#345678" },
  }).state;
  let savedSnapshot = null;

  const committed = commitOrganizationChange(previous, next, (snapshot) => {
    savedSnapshot = snapshot;
    return true;
  });

  assert.equal(committed.departments.at(-1).name, "법무부");
  assert.equal(savedSnapshot.departments, next.departments);
  assert.equal(savedSnapshot.projectTeams, next.projectTeams);
  assert.deepEqual(savedSnapshot.assignments, next.departmentAssignments);
  assert.deepEqual(savedSnapshot.clones, []);
  assert.deepEqual(savedSnapshot.employeeNames, {});
  assert.deepEqual(savedSnapshot.idCounters, next.organizationIdCounters);
  assert.equal("teamNames" in savedSnapshot, false);
});

test("부서 및 프로젝트 팀 저장 실패 시 CRUD 전 상태와 모든 참조로 롤백한다", () => {
  const previous = {
    ...createInitialState(),
    activeProjectTeamId: "alpha",
    editingTeamId: "alpha",
    repository: {
      teamId: "alpha",
      status: "ready",
      files: [{ path: "teams/alpha/spec.md" }],
      error: null,
      busy: false,
      viewer: null,
    },
  };
  const deleted = handleUiAction(previous, { type: "delete-project-team", teamId: "alpha" }).state;
  const failed = commitOrganizationChange(previous, deleted, () => false);

  assert.equal(failed.projectTeams, previous.projectTeams);
  assert.equal(failed.activeProjectTeamId, "alpha");
  assert.equal(failed.editingTeamId, "alpha");
  assert.equal(failed.repository, previous.repository);
  assert.match(failed.organizationError, /저장하지 못했습니다/);
});

test("프로젝트 팀 삭제 동작은 외부 저장소 파일 삭제 함수를 호출하지 않는다", () => {
  let externalDeleteCalls = 0;
  const result = handleUiAction(createInitialState(), {
    type: "delete-project-team",
    teamId: "alpha",
    deleteExternalFiles: () => { externalDeleteCalls += 1; },
  });

  assert.equal(externalDeleteCalls, 0);
  assert.equal(result.state.projectTeams.some(({ id }) => id === "alpha"), false);
});
