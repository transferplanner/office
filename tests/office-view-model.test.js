import test from "node:test";
import assert from "node:assert/strict";

import { createInitialState, selectEmployee, switchOrganization } from "../src/domain/office-state.js";
import { duplicateEmployee } from "../src/domain/office-state.js";
import { startMeeting } from "../src/domain/meeting.js";
import { meetings } from "../src/data/office-data.js";
import { createOfficeViewModel } from "../src/view/office-view-model.js";

test("초기 화면 자료에 사무실과 열 캐릭터가 포함된다", () => {
  const viewModel = createOfficeViewModel(createInitialState());

  assert.equal(viewModel.scene.background, "assets/office-room.jpg");
  // 빈 방 위에 가구, 그 위에 서랍 순으로 덮는다.
  assert.deepEqual(viewModel.scene.layers, ["assets/office-furniture.png", "assets/offic_drawer.png"]);
  assert.equal(viewModel.scene.characters.length, 10);
  assert.ok(viewModel.scene.characters.every(({ id, name, role, sprite, position }) => (
    id && name && role && sprite && Number.isFinite(position.x) && Number.isFinite(position.y)
  )));
  assert.deepEqual(viewModel.scene.characters.map(({ allocation }) => allocation), [100, 80, 90, 100, 70, 60, 80, 85, 90, 85]);
  assert.equal(viewModel.metrics.length, 3);
  // 진행 업무는 프로젝트 팀 수가 아니라 오늘 받은 지시 수다. 시작 전에는 0건이다.
  assert.deepEqual(viewModel.metrics.map(({ value }) => value), ["10명", "0건", "₩0"]);
  assert.equal(viewModel.employeePanel.visible, false);
});

test("오늘 누적 USD 비용은 최신 저장 환율로 원화 지표에 반영된다", () => {
  const state = createInitialState({
    todayUsage: { costUsd: 0.01, costKrw: 13 },
    exchangeRate: { date: "2026-08-02", rate: 1_400 },
  });
  const viewModel = createOfficeViewModel(state);

  assert.deepEqual(viewModel.metrics[2], {
    label: "오늘 사용량",
    value: "₩14",
    detail: "예산의 0%",
  });
});

test("조직도는 기능 조직과 프로젝트 팀을 구분한다", () => {
  const functionalView = createOfficeViewModel({ ...createInitialState(), activeScene: "organization" });
  const projectView = createOfficeViewModel(switchOrganization(createInitialState(), "project"));

  assert.deepEqual(functionalView.organization.groups.map(({ name, count }) => [name, count]), [
    ["기획부", 2], ["개발부", 2], ["디자인부", 1], ["마케팅부", 1],
    ["회계부", 2], ["고객지원부", 1], ["영업부", 1], ["미배치", 0],
  ]);
  assert.deepEqual(projectView.organization.groups.map(({ name, count }) => [name, count]), [
    ["프로젝트 알파", 1], ["프로젝트 베타", 1],
  ]);
  assert.equal(projectView.organizationLabel, "프로젝트 팀");
});

test("선택 직원과 회의 상태를 화면 자료로 변환한다", () => {
  const selectedState = selectEmployee(createInitialState(), "seoyeon");
  const meetingState = {
    ...selectedState,
    activeScene: "meeting",
    meeting: startMeeting("auth-strategy", meetings),
  };
  const viewModel = createOfficeViewModel(meetingState);

  assert.equal(viewModel.employeePanel.visible, true);
  assert.equal(viewModel.employeePanel.employee.name, "서연");
  assert.equal(viewModel.meeting.visible, true);
  assert.equal(viewModel.meeting.currentSpeakerId, "hyunwoo");
  assert.match(viewModel.meeting.currentContent, /인증/);
});

test("복제 후 모든 화면 자료에 번호 이름과 동적 인원수가 반영된다", () => {
  const viewModel = createOfficeViewModel(duplicateEmployee(createInitialState(), "hyunwoo"));

  assert.equal(viewModel.employeeCount, 11);
  assert.deepEqual(
    viewModel.scene.characters.filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo").map(({ name }) => name),
    ["현우 1", "현우 2"],
  );
  assert.deepEqual(
    viewModel.organization.groups.find(({ id }) => id === "development").members
      .filter(({ baseEmployeeId }) => baseEmployeeId === "hyunwoo")
      .map(({ name }) => name),
    ["현우 1", "현우 2"],
  );
});
