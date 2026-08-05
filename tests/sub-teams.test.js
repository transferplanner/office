import test from "node:test";
import assert from "node:assert/strict";

import { handleUiAction } from "../src/domain/app-controller.js";
import { createInitialState } from "../src/domain/office-state.js";
import {
  addSubTeam,
  assignSubTeamMember,
  collectSubTreeMemberIds,
  deleteSubTeam,
  findSubTeam,
  flattenSubTeams,
  renameSubTeam,
  sanitizeSubTeams,
  setSubTeamLeader,
  leaderTitleForDepth,
  findSuperiorLeader,
  collectLeaderChain,
} from "../src/domain/sub-teams.js";
import { createOfficeViewModel } from "../src/view/office-view-model.js";

function teamWithMembers() {
  const state = createInitialState();
  const projectTeams = state.projectTeams.map((entry) => (
    entry.id === "alpha"
      ? { ...entry, memberIds: ["jinwoo", "seoyeon", "minji"] }
      : entry
  ));
  return { ...state, projectTeams };
}

const alphaOf = (state) => state.projectTeams.find(({ id }) => id === "alpha");

test("세부 팀을 팀 아래에 추가하고 이름을 검증한다", () => {
  const base = teamWithMembers();
  const added = addSubTeam(base, "alpha", null, "  설계조  ");
  const rejected = addSubTeam(base, "alpha", null, "   ");

  assert.equal(alphaOf(added).subTeams.length, 1);
  assert.equal(alphaOf(added).subTeams[0].name, "설계조");
  assert.deepEqual(alphaOf(added).subTeams[0].children, []);
  assert.equal(alphaOf(base).subTeams, undefined);
  assert.match(rejected.organizationError, /1~30자/);
  assert.throws(() => addSubTeam(base, "ghost", null, "설계조"), /존재하지 않는 프로젝트 팀/);
});

test("세부 팀 아래에 하위 가지를 여러 단계로 붙인다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", designId, "1소대");
  const squadId = alphaOf(state).subTeams[0].children[0].id;
  state = addSubTeam(state, "alpha", squadId, "선봉조");

  const flat = flattenSubTeams(alphaOf(state).subTeams);
  assert.deepEqual(flat.map(({ name }) => name), ["설계조", "1소대", "선봉조"]);
  assert.deepEqual(flat.map(({ depth }) => depth), [0, 1, 2]);
  assert.deepEqual(flat.at(-1).path, ["설계조", "1소대", "선봉조"]);
  assert.equal(new Set(flat.map(({ id }) => id)).size, 3);
  assert.throws(() => addSubTeam(state, "alpha", "없음", "가지"), /존재하지 않는 세부 팀/);
});

test("이름 변경과 삭제는 하위 가지까지 함께 처리한다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", designId, "1소대");
  state = assignSubTeamMember(state, "alpha", "seoyeon", designId);

  const renamed = renameSubTeam(state, "alpha", designId, "검증조");
  assert.equal(alphaOf(renamed).subTeams[0].name, "검증조");

  const deleted = deleteSubTeam(state, "alpha", designId);
  assert.deepEqual(alphaOf(deleted).subTeams, []);
  assert.throws(() => renameSubTeam(state, "alpha", "없음", "이름"), /존재하지 않는 세부 팀/);
});

test("직원은 나무 전체에서 한 자리에만 속한다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", designId, "1소대");
  const squadId = alphaOf(state).subTeams[0].children[0].id;

  state = assignSubTeamMember(state, "alpha", "jinwoo", designId);
  assert.deepEqual(alphaOf(state).subTeams[0].memberIds, ["jinwoo"]);

  state = assignSubTeamMember(state, "alpha", "jinwoo", squadId);
  assert.deepEqual(alphaOf(state).subTeams[0].memberIds, []);
  assert.deepEqual(alphaOf(state).subTeams[0].children[0].memberIds, ["jinwoo"]);

  state = assignSubTeamMember(state, "alpha", "jinwoo", null);
  assert.deepEqual(alphaOf(state).subTeams[0].children[0].memberIds, []);
  assert.throws(() => assignSubTeamMember(state, "alpha", "doyoon", squadId), /멤버가 아닙니다/);
});

test("상위 가지 인원 집계는 하위 가지를 모두 포함한다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", designId, "1소대");
  const squadId = alphaOf(state).subTeams[0].children[0].id;
  state = assignSubTeamMember(state, "alpha", "seoyeon", designId);
  state = assignSubTeamMember(state, "alpha", "minji", squadId);

  assert.deepEqual(collectSubTreeMemberIds(alphaOf(state).subTeams[0]).sort(), ["minji", "seoyeon"]);
});

test("저장된 나무는 잘못된 항목과 중복 배정을 걸러낸다", () => {
  const cleaned = sanitizeSubTeams([
    {
      id: "s1",
      name: "설계조",
      memberIds: ["jinwoo", "ghost", "seoyeon"],
      children: [{ id: "s1-1", name: "1소대", memberIds: ["jinwoo", "minji"] }],
    },
    { id: "s1", name: "중복 아이디", memberIds: [] },
    { id: "s2", name: "   ", memberIds: [] },
  ], ["jinwoo", "seoyeon", "minji"]);

  assert.deepEqual(cleaned.map(({ id }) => id), ["s1"]);
  assert.deepEqual(cleaned[0].memberIds, ["jinwoo", "seoyeon"]);
  assert.deepEqual(cleaned[0].children[0].memberIds, ["minji"]);
  assert.deepEqual(sanitizeSubTeams(null, ["jinwoo"]), []);
});

test("세부 팀을 고르면 하위 가지 인원까지 참석하는 회의가 열린다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", designId, "1소대");
  const squadId = alphaOf(state).subTeams[0].children[0].id;
  state = assignSubTeamMember(state, "alpha", "seoyeon", designId);
  state = assignSubTeamMember(state, "alpha", "minji", squadId);

  const result = handleUiAction(state, { type: "start-meeting", teamId: "alpha", subTeamId: designId });
  const speakers = new Set(result.state.meeting.turns.map(({ speakerId }) => speakerId));

  assert.equal(result.state.meeting.custom, true);
  assert.match(result.state.meeting.title, /설계조 회의/);
  assert.deepEqual([...speakers].sort(), ["minji", "seoyeon"]);
  assert.equal(result.state.meeting.turns.at(-1).stance, "decision");
});

test("세부 팀 없이 시작하면 기존 전체 회의가 열린다", () => {
  const result = handleUiAction(createInitialState(), { type: "start-meeting" });

  assert.equal(result.state.meeting.custom, undefined);
  assert.equal(result.state.meeting.id, "auth-strategy");
});

test("조직도와 회의 화면에 나무 구조가 반영된다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", designId, "1소대");
  const squadId = alphaOf(state).subTeams[0].children[0].id;
  state = assignSubTeamMember(state, "alpha", "seoyeon", designId);
  state = assignSubTeamMember(state, "alpha", "minji", squadId);
  state = { ...state, organizationMode: "project" };

  const viewModel = createOfficeViewModel(state);
  const group = viewModel.organization.groups.find(({ id }) => id === "alpha");

  assert.equal(group.subTeams[0].name, "설계조");
  assert.deepEqual(group.subTeams[0].members.map(({ id }) => id), ["seoyeon"]);
  assert.deepEqual(group.subTeams[0].children[0].members.map(({ id }) => id), ["minji"]);
  assert.deepEqual(group.unassignedMembers.map(({ id }) => id), ["jinwoo"]);
  assert.deepEqual(group.subTeamOptions.map(({ label }) => label), ["설계조", "설계조 › 1소대"]);
  assert.ok(viewModel.meeting.units.some((unit) => unit.label.includes("설계조 › 1소대 (1명)")));
  assert.ok(viewModel.meeting.units.some((unit) => unit.value === `alpha::${squadId}`));
});

test("나무 구조는 저장 후 다시 불러도 유지된다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", designId, "1소대");
  const squadId = alphaOf(state).subTeams[0].children[0].id;
  state = assignSubTeamMember(state, "alpha", "minji", squadId);

  const restored = createInitialState({
    organizationSnapshot: {
      assignments: state.departmentAssignments,
      clones: [],
      employeeNames: {},
      departments: state.departments,
      projectTeams: state.projectTeams,
    },
  });

  const located = findSubTeam(restored.projectTeams, "alpha", squadId);
  assert.ok(located);
  assert.equal(located.subTeam.name, "1소대");
  assert.deepEqual(located.subTeam.memberIds, ["minji"]);
});

test("팀장은 그 조직 소속 직원만 지정할 수 있다", () => {
  const base = teamWithMembers();
  const elected = setSubTeamLeader(base, "alpha", null, "jinwoo");

  assert.equal(alphaOf(elected).leaderId, "jinwoo");
  assert.equal(alphaOf(base).leaderId, undefined);
  assert.equal(alphaOf(setSubTeamLeader(elected, "alpha", null, null)).leaderId, null);
  assert.throws(() => setSubTeamLeader(base, "alpha", null, "doyoon"), /멤버가 아닙니다/);
});

test("세부 팀 팀장은 그 가지 멤버 중에서만 뽑는다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = assignSubTeamMember(state, "alpha", "seoyeon", designId);

  const elected = setSubTeamLeader(state, "alpha", designId, "seoyeon");
  assert.equal(alphaOf(elected).subTeams[0].leaderId, "seoyeon");
  assert.throws(() => setSubTeamLeader(state, "alpha", designId, "jinwoo"), /속한 직원만/);
});

test("팀장이 다른 가지로 옮기면 팀장직에서 내려온다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "설계조");
  state = addSubTeam(state, "alpha", null, "검증조");
  const [design, verify] = alphaOf(state).subTeams;
  state = assignSubTeamMember(state, "alpha", "seoyeon", design.id);
  state = setSubTeamLeader(state, "alpha", design.id, "seoyeon");

  const moved = assignSubTeamMember(state, "alpha", "seoyeon", verify.id);

  assert.equal(alphaOf(moved).subTeams[0].leaderId, null);
  assert.deepEqual(alphaOf(moved).subTeams[1].memberIds, ["seoyeon"]);
});

test("팀장 정보가 조직도 화면에 나온다", () => {
  let state = setSubTeamLeader(teamWithMembers(), "alpha", null, "jinwoo");
  state = addSubTeam(state, "alpha", null, "설계조");
  const designId = alphaOf(state).subTeams[0].id;
  state = assignSubTeamMember(state, "alpha", "minji", designId);
  state = setSubTeamLeader(state, "alpha", designId, "minji");
  state = { ...state, organizationMode: "project" };

  const group = createOfficeViewModel(state).organization.groups.find(({ id }) => id === "alpha");

  assert.equal(group.leaderName, "진우");
  assert.equal(group.subTeams[0].leaderName, "민지");
});

test("깊이가 깊어질수록 낮은 직위를 받는다", () => {
  assert.equal(leaderTitleForDepth(0), "본부장");
  assert.equal(leaderTitleForDepth(1), "팀장");
  assert.equal(leaderTitleForDepth(2), "파트장");
  assert.equal(leaderTitleForDepth(9), "반장");
});

test("하위 가지 팀장의 상급자는 가장 가까운 상위 팀장이다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "오딘 플래너");
  const odinId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", odinId, "편입 플래너");
  const transferId = alphaOf(state).subTeams[0].children[0].id;

  state = assignSubTeamMember(state, "alpha", "seoyeon", odinId);
  state = assignSubTeamMember(state, "alpha", "minji", transferId);
  state = setSubTeamLeader(state, "alpha", null, "jinwoo");
  state = setSubTeamLeader(state, "alpha", odinId, "seoyeon");
  state = setSubTeamLeader(state, "alpha", transferId, "minji");

  const team = alphaOf(state);
  assert.equal(findSuperiorLeader(team, transferId).employeeId, "seoyeon");
  assert.equal(findSuperiorLeader(team, odinId).employeeId, "jinwoo");
  assert.equal(findSuperiorLeader(team, null), null);

  // 중간 팀장이 없으면 그 위 팀장이 상급자가 된다
  const noMiddle = setSubTeamLeader(state, "alpha", odinId, null);
  assert.equal(findSuperiorLeader(alphaOf(noMiddle), transferId).employeeId, "jinwoo");
});

test("지휘 계통은 직위가 높은 순으로 정렬된다", () => {
  let state = addSubTeam(teamWithMembers(), "alpha", null, "오딘 플래너");
  const odinId = alphaOf(state).subTeams[0].id;
  state = addSubTeam(state, "alpha", odinId, "편입 플래너");
  const transferId = alphaOf(state).subTeams[0].children[0].id;
  state = assignSubTeamMember(state, "alpha", "seoyeon", odinId);
  state = assignSubTeamMember(state, "alpha", "minji", transferId);
  state = setSubTeamLeader(state, "alpha", transferId, "minji");
  state = setSubTeamLeader(state, "alpha", odinId, "seoyeon");
  state = setSubTeamLeader(state, "alpha", null, "jinwoo");

  const chain = collectLeaderChain(alphaOf(state));
  assert.deepEqual(chain.map(({ employeeId }) => employeeId), ["jinwoo", "seoyeon", "minji"]);
  assert.deepEqual(chain.map(({ depth }) => depth), [0, 1, 2]);

  const group = createOfficeViewModel({ ...state, organizationMode: "project" })
    .organization.groups.find(({ id }) => id === "alpha");
  assert.deepEqual(group.leaderChain.map(({ title }) => title), ["본부장", "팀장", "파트장"]);
  assert.equal(group.subTeams[0].children[0].superiorName, "서연");
  assert.equal(group.subTeams[0].children[0].superiorTitle, "팀장");
});
