import test from "node:test";
import assert from "node:assert/strict";

import { createInitialState } from "../src/domain/office-state.js";
import { createOfficeViewModel } from "../src/view/office-view-model.js";
import { renderOffice } from "../src/view/render-office.js";

test("프로젝트 메뉴 대신 조직도와 부서 이동 화면을 렌더링한다", () => {
  const root = { innerHTML: "" };
  renderOffice(root, createOfficeViewModel({ ...createInitialState(), activeScene: "organization" }));

  assert.match(root.innerHTML, /data-scene="organization"/);
  assert.match(root.innerHTML, /aria-current="page"/);
  assert.match(root.innerHTML, />조직도</);
  assert.doesNotMatch(root.innerHTML, /data-scene="project"/);
  assert.match(root.innerHTML, /기획부/);
  assert.match(root.innerHTML, /미배치/);
  assert.match(root.innerHTML, /data-action="move-department"/);
  assert.match(root.innerHTML, /data-action="duplicate-employee"/);
  assert.match(root.innerHTML, /class="organization-list mode-functional"/);
});

test("로그인 상태에서도 인증 오류를 표시한다", () => {
  const root = { innerHTML: "" };
  const state = {
    ...createInitialState(),
    authConfigured: true,
    authUser: { uid: "user-1", name: "대표", email: "ceo@example.com", photoUrl: null },
    authError: "로그아웃에 실패했습니다.",
  };

  renderOffice(root, createOfficeViewModel(state));

  assert.match(root.innerHTML, /로그아웃에 실패했습니다/);
  assert.match(root.innerHTML, /class="auth-error"/);
});

test("직원 상세 화면에 저장 가능한 직원명 입력을 렌더링한다", () => {
  const root = { innerHTML: "" };
  const state = { ...createInitialState(), selectedEmployeeId: "hyunwoo" };

  renderOffice(root, createOfficeViewModel(state));

  assert.match(root.innerHTML, /class="employee-name-input"/);
  assert.match(root.innerHTML, /data-action="save-employee-name"/);
  assert.match(root.innerHTML, /value="현우"/);
});

function elementWithAction(html, action, tag = "(?:button|form)") {
  return html.match(new RegExp(`<${tag}\\b[^>]*data-action="${action}"[^>]*>`))?.[0] ?? "";
}

test("기능 조직에 접근 가능한 부서 추가·수정·삭제 버튼과 폼을 렌더링한다", () => {
  const root = { innerHTML: "" };
  const state = { ...createInitialState(), activeScene: "organization", organizationMode: "functional" };
  renderOffice(root, createOfficeViewModel(state));

  assert.match(root.innerHTML, /<form\b[^>]*(?:data-action="add-department"|data-form="add-department")[^>]*>/);
  assert.match(root.innerHTML, /aria-label="[^"]*부서 이름[^"]*"/);
  assert.match(root.innerHTML, /aria-label="[^"]*부서 설명[^"]*"/);
  assert.match(root.innerHTML, /type="color"/);
  assert.match(root.innerHTML, /data-action="add-department"/);
  assert.match(elementWithAction(root.innerHTML, "add-department", "button"), /type="submit"/);

  const updateButton = elementWithAction(root.innerHTML, "update-department", "button");
  const deleteButton = elementWithAction(root.innerHTML, "delete-department", "button");
  assert.match(updateButton, /aria-label="[^"]+"/);
  assert.match(deleteButton, /aria-label="[^"]+"/);
  assert.match(root.innerHTML, /회계부/);
  assert.match(root.innerHTML, /고객지원부/);
});

test("프로젝트 조직에 접근 가능한 팀 추가·수정·삭제 폼과 복수 멤버 선택을 렌더링한다", () => {
  const root = { innerHTML: "" };
  const state = { ...createInitialState(), activeScene: "organization", organizationMode: "project" };
  renderOffice(root, createOfficeViewModel(state));

  assert.match(root.innerHTML, /<form\b[^>]*(?:data-action="add-project-team"|data-form="add-project-team")[^>]*>/);
  assert.match(root.innerHTML, /aria-label="[^"]*팀 이름[^"]*"/);
  assert.match(root.innerHTML, /aria-label="[^"]*팀 설명[^"]*"/);
  assert.match(root.innerHTML, /aria-label="[^"]*팀 상태[^"]*"/);
  assert.match(root.innerHTML, /type="checkbox"/);
  assert.match(root.innerHTML, /value="jinwoo"/);
  assert.match(root.innerHTML, /value="doyoon"/);
  assert.match(root.innerHTML, /data-action="add-project-team"/);
  assert.match(elementWithAction(root.innerHTML, "add-project-team", "button"), /type="submit"/);

  const updateButton = elementWithAction(root.innerHTML, "update-project-team", "button");
  const deleteButton = elementWithAction(root.innerHTML, "delete-project-team", "button");
  assert.match(updateButton, /aria-label="[^"]+"/);
  assert.match(deleteButton, /aria-label="[^"]+"/);
  assert.doesNotMatch(root.innerHTML, /<button\b[^>]*>\s*<h3>/);
  // 프로젝트 모드는 회사에서 뻗어나가는 조직도 나무로 그린다.
  assert.match(root.innerHTML, /class="org-tree"/);
  assert.match(root.innerHTML, /class="tree-node is-company"/);
  assert.match(root.innerHTML, /class="tree-team-name"[^>]*data-action="view-project-team"/);
  assert.match(root.innerHTML, /aria-label="[^"]*세부 팀 이름[^"]*"/);
});
