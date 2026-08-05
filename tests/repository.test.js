import test from "node:test";
import assert from "node:assert/strict";

import { handleUiAction } from "../src/domain/app-controller.js";
import { buildTurnPrompt } from "../src/domain/live-meeting.js";
import { createInitialState, setRepositoryTeam, updateRepository } from "../src/domain/office-state.js";
import {
  buildTeamKnowledge,
  fileKind,
  findEmployeeTeam,
  formatFileSize,
  isAllowedFileSize,
  KNOWLEDGE_FILE_CHAR_LIMIT,
  MAX_FILE_SIZE_BYTES,
  selectKnowledgeFiles,
  sortRepositoryFiles,
} from "../src/domain/repository.js";
import { addSubTeam, subTeamAncestors } from "../src/domain/sub-teams.js";
import { createOfficeViewModel } from "../src/view/office-view-model.js";

test("파일 종류를 이름과 형식으로 판별한다", () => {
  assert.equal(fileKind("photo.png", "image/png"), "image");
  assert.equal(fileKind("readme.md", "text/markdown"), "text");
  assert.equal(fileKind("app.js", "application/octet-stream"), "text");
  assert.equal(fileKind("data.json", "application/json"), "text");
  assert.equal(fileKind("archive.zip", "application/zip"), "other");
  assert.equal(fileKind("Makefile", ""), "other");
});

test("파일 크기 제한과 표시 형식을 지킨다", () => {
  assert.equal(isAllowedFileSize(1024), true);
  assert.equal(isAllowedFileSize(MAX_FILE_SIZE_BYTES), true);
  assert.equal(isAllowedFileSize(MAX_FILE_SIZE_BYTES + 1), false);
  assert.equal(isAllowedFileSize(0), false);
  assert.equal(formatFileSize(512), "512B");
  assert.equal(formatFileSize(2048), "2.0KB");
  assert.equal(formatFileSize(3 * 1024 * 1024), "3.0MB");
});

test("파일 목록은 최신순으로 정렬된다", () => {
  const sorted = sortRepositoryFiles([
    { name: "old.txt", updatedAt: "2026-08-01T00:00:00Z" },
    { name: "new.txt", updatedAt: "2026-08-03T00:00:00Z" },
  ]);

  assert.deepEqual(sorted.map(({ name }) => name), ["new.txt", "old.txt"]);
});

test("지식용 파일은 텍스트 계열만 골라 담는다", () => {
  const files = [
    { name: "spec.md", contentType: "text/markdown", size: 100 },
    { name: "logo.png", contentType: "image/png", size: 100 },
    { name: "huge.md", contentType: "text/markdown", size: 200 * 1024 },
  ];

  assert.deepEqual(selectKnowledgeFiles(files).map(({ name }) => name), ["spec.md"]);
});

test("팀 지식은 파일별, 전체 글자 수 한도를 지킨다", () => {
  const knowledge = buildTeamKnowledge([
    { name: "a.md", content: "가".repeat(KNOWLEDGE_FILE_CHAR_LIMIT + 500) },
    { name: "b.md", content: "핵심 지식" },
    { name: "empty.md", content: "   " },
  ]);

  assert.ok(knowledge.includes("[a.md]"));
  assert.ok(knowledge.includes("[b.md]"));
  assert.ok(!knowledge.includes("empty.md"));
  assert.ok(knowledge.length <= KNOWLEDGE_FILE_CHAR_LIMIT + 500);
  assert.equal(buildTeamKnowledge([]), null);
});

test("직원이 속한 프로젝트 팀을 찾는다", () => {
  const state = createInitialState();

  assert.equal(findEmployeeTeam(state.projectTeams, "jinwoo").id, "alpha");
  assert.equal(findEmployeeTeam(state.projectTeams, "seoyeon"), null);
});

test("회의 프롬프트에 저장소 지식이 들어간다", () => {
  const state = createInitialState();
  const meeting = { title: "회의", agenda: "안건" };
  const turn = { stance: "propose" };
  const speaker = state.employees[0];
  const base = { meeting, turn, speaker, priorTurns: [], employees: state.employees };

  const withKnowledge = buildTurnPrompt({ ...base, knowledge: "[spec.md]\n핵심 지식", teamName: "알파" });
  const withoutKnowledge = buildTurnPrompt(base);

  assert.ok(withKnowledge.prompt.includes('소속 팀 "알파" 저장소 자료:'));
  assert.ok(withKnowledge.prompt.includes("핵심 지식"));
  assert.ok(!withoutKnowledge.prompt.includes("저장소 자료"));
});

test("저장소 팀을 전환하면 목록이 초기화된다", () => {
  const state = setRepositoryTeam(createInitialState(), "alpha");
  const loaded = updateRepository(state, { status: "ready", files: [{ name: "a.md" }] });
  const switched = setRepositoryTeam(loaded, "beta");

  assert.equal(switched.repository.teamId, "beta");
  assert.equal(switched.repository.status, "idle");
  assert.deepEqual(switched.repository.files, []);
  assert.equal(setRepositoryTeam(switched, "beta"), switched);
  assert.throws(() => setRepositoryTeam(state, "ghost"), /존재하지 않는 프로젝트 팀/);
});

test("조직도에서 저장소 버튼을 누르면 그 팀 저장소로 이동한다", () => {
  const result = handleUiAction(createInitialState(), {
    type: "open-team-repository",
    teamId: "beta",
  });

  assert.equal(result.state.activeScene, "repository");
  assert.equal(result.state.repository.teamId, "beta");
});

test("저장소 화면에 처음 들어가면 첫 팀이 기본 선택된다", () => {
  const result = handleUiAction(createInitialState(), { type: "scene", scene: "repository" });
  const viewModel = createOfficeViewModel(result.state);

  assert.equal(result.state.repository.teamId, "alpha");
  assert.equal(viewModel.repository.teams.find(({ active }) => active).teamId, "alpha");
  assert.equal(viewModel.repository.signedIn, false);
});

test("세부 팀마다 저장소 탭이 따로 생기고 전환된다", () => {
  const base = createInitialState();
  const withMembers = {
    ...base,
    projectTeams: base.projectTeams.map((team) => (
      team.id === "alpha" ? { ...team, memberIds: ["jinwoo", "seoyeon"] } : team
    )),
  };
  const added = addSubTeam(withMembers, "alpha", null, "설계조");
  const designId = added.projectTeams.find(({ id }) => id === "alpha").subTeams[0].id;
  const nested = addSubTeam(added, "alpha", designId, "1소대");
  const squadId = nested.projectTeams.find(({ id }) => id === "alpha")
    .subTeams[0].children[0].id;

  const opened = handleUiAction(nested, {
    type: "open-team-repository",
    teamId: "alpha",
    subTeamId: squadId,
  });
  const viewModel = createOfficeViewModel(opened.state);
  const active = viewModel.repository.teams.find(({ active: isActive }) => isActive);

  assert.equal(opened.state.repository.teamId, "alpha");
  assert.equal(opened.state.repository.subTeamId, squadId);
  assert.equal(active.subTeamId, squadId);
  assert.equal(active.depth, 2);
  assert.match(viewModel.repository.teamName, /설계조 › 1소대/);
  assert.ok(viewModel.repository.teams.some(({ key }) => key === designId));
  assert.ok(viewModel.repository.teams.some(({ key }) => key === "alpha"));
});

test("팀 저장소와 세부 팀 저장소는 서로 다른 목록을 쓴다", () => {
  const base = createInitialState();
  const teamLevel = setRepositoryTeam(base, "alpha");
  const loaded = updateRepository(teamLevel, { status: "ready", files: [{ name: "team.md" }] });
  const subLevel = setRepositoryTeam(loaded, "alpha", "alpha-sub-1");

  assert.equal(subLevel.repository.subTeamId, "alpha-sub-1");
  assert.equal(subLevel.repository.status, "idle");
  assert.deepEqual(subLevel.repository.files, []);
  assert.equal(setRepositoryTeam(subLevel, "alpha", "alpha-sub-1"), subLevel);
});

test("세부 팀의 상위 조직 경로를 위에서부터 찾는다", () => {
  const base = createInitialState();
  const added = addSubTeam(base, "alpha", null, "설계조");
  const designId = added.projectTeams.find(({ id }) => id === "alpha").subTeams[0].id;
  const nested = addSubTeam(added, "alpha", designId, "1소대");
  const alpha = nested.projectTeams.find(({ id }) => id === "alpha");
  const squadId = alpha.subTeams[0].children[0].id;

  assert.deepEqual(subTeamAncestors(alpha.subTeams, squadId).map(({ name }) => name), ["설계조"]);
  assert.deepEqual(subTeamAncestors(alpha.subTeams, designId), []);
  assert.equal(subTeamAncestors(alpha.subTeams, "없음"), null);
});

test("상속 자료는 별도 목록으로 표시된다", () => {
  const state = updateRepository(setRepositoryTeam(createInitialState(), "alpha", "alpha-sub-1"), {
    status: "ready",
    files: [{ name: "own.md", size: 10, updatedAt: "2026-08-03T00:00:00Z" }],
    inheritedFiles: [{ name: "team.md", size: 20, updatedAt: "2026-08-02T00:00:00Z", inheritedFrom: "프로젝트 알파" }],
  });
  const viewModel = createOfficeViewModel(state);

  assert.deepEqual(viewModel.repository.files.map(({ name }) => name), ["own.md"]);
  assert.deepEqual(viewModel.repository.inheritedFiles.map(({ name }) => name), ["team.md"]);
  assert.equal(viewModel.repository.inheritedFiles[0].inheritedFrom, "프로젝트 알파");
});
