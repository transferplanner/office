import test from "node:test";
import assert from "node:assert/strict";

import { handleUiAction } from "../src/domain/app-controller.js";
import {
  beginTeamRename,
  cancelTeamRename,
  clearProjectTeamFilter,
  createInitialState,
  renameProjectTeam,
  selectProjectTeam,
} from "../src/domain/office-state.js";
import { applyTeamNames, serializeTeamNames } from "../src/domain/organization.js";
import { createOfficeViewModel } from "../src/view/office-view-model.js";

test("프로젝트 팀을 선택하고 해제할 수 있다", () => {
  const state = createInitialState();
  const selected = selectProjectTeam(state, "alpha");
  const cleared = clearProjectTeamFilter(selected);

  assert.equal(state.activeProjectTeamId, null);
  assert.equal(selected.activeProjectTeamId, "alpha");
  assert.equal(selectProjectTeam(selected, "alpha"), selected);
  assert.equal(cleared.activeProjectTeamId, null);
  assert.throws(() => selectProjectTeam(state, "ghost"), /존재하지 않는 프로젝트 팀/);
});

test("팀 이름을 검증하며 바꾼다", () => {
  const state = beginTeamRename(createInitialState(), "alpha");
  const renamed = renameProjectTeam(state, "alpha", "  오딘 합격 설계  ");
  const rejected = renameProjectTeam(state, "alpha", "   ");
  const tooLong = renameProjectTeam(state, "alpha", "가".repeat(31));

  assert.equal(state.editingTeamId, "alpha");
  assert.equal(renamed.projectTeams.find(({ id }) => id === "alpha").name, "오딘 합격 설계");
  assert.equal(renamed.editingTeamId, null);
  assert.equal(renamed.organizationError, null);
  assert.notEqual(renamed.projectTeams, state.projectTeams);
  assert.equal(state.projectTeams.find(({ id }) => id === "alpha").name, "프로젝트 알파");

  assert.equal(rejected.projectTeams, state.projectTeams);
  assert.equal(rejected.editingTeamId, "alpha");
  assert.match(rejected.organizationError, /1~30자/);
  assert.match(tooLong.organizationError, /1~30자/);
  assert.throws(() => renameProjectTeam(state, "ghost", "이름"), /존재하지 않는 프로젝트 팀/);
});

test("이름 수정을 취소하면 편집 상태와 오류가 사라진다", () => {
  const editing = beginTeamRename(createInitialState(), "beta");
  const cancelled = cancelTeamRename(renameProjectTeam(editing, "beta", ""));

  assert.equal(cancelled.editingTeamId, null);
  assert.equal(cancelled.organizationError, null);
});

test("저장된 팀 이름은 알려진 팀에만 적용된다", () => {
  const teams = [
    { id: "alpha", name: "프로젝트 알파" },
    { id: "beta", name: "프로젝트 베타" },
  ];
  const applied = applyTeamNames(teams, {
    alpha: "  합격 설계  ",
    beta: "   ",
    ghost: "무시",
  });

  assert.equal(applied[0].name, "합격 설계");
  assert.equal(applied[1].name, "프로젝트 베타");
  assert.equal(applyTeamNames(teams, null), teams);
  assert.deepEqual(serializeTeamNames(applied), { alpha: "합격 설계", beta: "프로젝트 베타" });
});

test("저장 스냅샷의 팀 이름이 초기 상태에 반영된다", () => {
  const defaults = createInitialState();
  const state = createInitialState({
    organizationSnapshot: {
      assignments: defaults.departmentAssignments,
      clones: [],
      employeeNames: {},
      departments: defaults.departments,
      projectTeams: defaults.projectTeams.map((team) => (
        team.id === "alpha" ? { ...team, name: "합격 설계" } : team
      )),
    },
  });

  assert.equal(state.projectTeams.find(({ id }) => id === "alpha").name, "합격 설계");
});

test("팀을 누르면 회사 현황으로 이동하고 그 멤버만 보인다", () => {
  const result = handleUiAction(createInitialState(), {
    type: "view-project-team",
    teamId: "alpha",
  });
  const viewModel = createOfficeViewModel(result.state);

  assert.equal(result.state.activeScene, "office");
  assert.equal(result.state.activeProjectTeamId, "alpha");
  assert.deepEqual(viewModel.scene.characters.map(({ id }) => id), ["jinwoo"]);
  assert.equal(viewModel.scene.teamFilter.name, "프로젝트 알파");
  assert.equal(viewModel.teamPanel.title, "프로젝트 알파");
  assert.equal(viewModel.teamPanel.count, 1);
});

test("전체 보기를 누르면 모든 직원이 다시 보인다", () => {
  const filtered = handleUiAction(createInitialState(), {
    type: "view-project-team",
    teamId: "beta",
  });
  const cleared = handleUiAction(filtered.state, { type: "clear-team-filter" });
  const viewModel = createOfficeViewModel(cleared.state);

  assert.equal(cleared.state.activeProjectTeamId, null);
  assert.equal(viewModel.scene.characters.length, cleared.state.employees.length);
  assert.equal(viewModel.scene.teamFilter, null);
  assert.equal(viewModel.teamPanel.title, "전체 인원");
});
