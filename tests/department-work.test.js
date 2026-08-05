import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  addDepartmentReport,
  buildDepartmentPrompt,
  DEPARTMENT_APPS,
  DEPARTMENT_REPORT_LIMIT,
  departmentConfigOf,
  sanitizeDepartmentWork,
  setDepartmentPrompt,
  setDepartmentRepo,
  toggleDepartmentApp,
} from "../src/domain/department-work.js";
import { handleUiAction } from "../src/domain/app-controller.js";

test("부서 앱 목록에는 LLM 두뇌가 빠진다", () => {
  const ids = DEPARTMENT_APPS.map(({ id }) => id);

  assert.ok(ids.includes("vscode"));
  assert.ok(ids.includes("figma"));
  assert.ok(!ids.includes("openai"));
  assert.ok(!ids.includes("anthropic"));
  assert.ok(!ids.includes("google"));
});

test("지시 프롬프트가 부서별로 저장된다", () => {
  const configs = setDepartmentPrompt({}, "development", "인증 모듈 리팩터링");

  assert.equal(departmentConfigOf(configs, "development").prompt, "인증 모듈 리팩터링");
  assert.equal(departmentConfigOf(configs, "design").prompt, "");
});

test("앱 연결은 토글로 켜고 끈다", () => {
  let configs = toggleDepartmentApp({}, "development", "vscode");
  configs = toggleDepartmentApp(configs, "development", "github");
  assert.deepEqual(departmentConfigOf(configs, "development").apps, ["vscode", "github"]);

  configs = toggleDepartmentApp(configs, "development", "vscode");
  assert.deepEqual(departmentConfigOf(configs, "development").apps, ["github"]);

  assert.throws(() => toggleDepartmentApp(configs, "development", "openai"), /알 수 없는 앱/);
});

test("보고는 최신순으로 쌓이고 한도를 지킨다", () => {
  let reports = {};
  for (let index = 0; index < DEPARTMENT_REPORT_LIMIT + 5; index += 1) {
    reports = addDepartmentReport(reports, "design", {
      id: `r${index}`, employeeId: "minji", employeeName: "민지", status: "done", note: `${index}`, at: "T",
    });
  }

  assert.equal(reports.design.length, DEPARTMENT_REPORT_LIMIT);
  assert.equal(reports.design[0].note, `${DEPARTMENT_REPORT_LIMIT + 4}`);
});

test("저장본에서 깨진 설정과 보고를 걸러 낸다", () => {
  const clean = sanitizeDepartmentWork({
    configs: {
      development: { prompt: "일", apps: ["vscode", "openai", "없는앱"] },
      broken: null,
    },
    reports: {
      design: [
        { id: "r1", employeeName: "민지", note: "했습니다" },
        { id: 3, employeeName: "x", note: "y" },
        null,
      ],
      bad: "not-array",
    },
  });

  assert.deepEqual(clean.configs.development.apps, ["vscode"]);
  assert.equal(clean.configs.broken, undefined);
  assert.equal(clean.reports.design.length, 1);
  assert.equal(clean.reports.bad, undefined);
});

test("부서 프롬프트에 지시·도구·형식이 들어간다", () => {
  const { system, prompt } = buildDepartmentPrompt({
    employee: { name: "현우", role: "백엔드 개발자" },
    departmentName: "개발부",
    instruction: "인증 모듈을 리팩터링하세요.",
    apps: [
      { id: "vscode", label: "VSCode", connected: true },
      { id: "github", label: "GitHub", connected: false },
    ],
    priorReports: [{ employeeName: "민지", note: "설계 초안을 끝냈습니다." }],
    directiveBlock: "[사장 지시사항 - 최우선]\n- 보안 우선",
    lessonBlock: "[해고 사례 - 반드시 기억할 것]\n- 진우: 방치",
  });

  assert.match(system, /개발부/);
  assert.match(system, /사장 지시사항 - 최우선/);
  assert.match(system, /해고 사례/);
  assert.match(system, /\[상태\]/);
  assert.match(system, /\[산출물\]/);
  assert.match(prompt, /인증 모듈을 리팩터링하세요/);
  assert.match(prompt, /민지: 설계 초안을 끝냈습니다/);
});

test("연결된 도구만 알려 주고, 다룬 척하라고 시키지 않는다", () => {
  const { system } = buildDepartmentPrompt({
    employee: { name: "현우", role: "백엔드 개발자" },
    departmentName: "개발부",
    instruction: "인증 모듈을 리팩터링하세요.",
    apps: [
      { id: "vscode", label: "VSCode", connected: true },
      { id: "github", label: "GitHub", connected: false },
    ],
  });

  assert.match(system, /- VSCode/);
  assert.ok(!system.includes("GitHub"), "연결 안 된 도구는 언급하지 않아야 합니다.");
  assert.ok(!system.includes("다룬 것처럼"), "도구를 다룬 척하라는 지시가 남아 있습니다.");
  assert.match(system, /도구를 다뤘다고 쓰지 말고/);
});

test("지시가 비어 있으면 프롬프트를 만들지 않는다", () => {
  assert.throws(
    () => buildDepartmentPrompt({
      employee: { name: "현우", role: "개발자" },
      departmentName: "개발부",
      instruction: "  ",
      apps: [],
    }),
    /지시 프롬프트가 비어/,
  );
});

function baseState() {
  return {
    departmentWork: { configs: {}, reports: {}, running: [], error: null },
  };
}

test("컨트롤러: 프롬프트 저장과 앱 토글이 반영된다", () => {
  let { state } = handleUiAction(baseState(), {
    type: "set-department-prompt",
    departmentId: "development",
    prompt: "리팩터링",
  });
  assert.equal(state.departmentWork.configs.development.prompt, "리팩터링");

  ({ state } = handleUiAction(state, {
    type: "toggle-department-app",
    departmentId: "development",
    appId: "vscode",
  }));
  assert.deepEqual(state.departmentWork.configs.development.apps, ["vscode"]);
});

test("부서에 코드 올릴 저장소를 걸어 둔다", () => {
  const configs = setDepartmentRepo({}, "development", "  myname/office  ");
  assert.equal(departmentConfigOf(configs, "development").repo, "myname/office");

  // 지시 프롬프트와 앱 선택은 그대로 남아야 한다.
  const withPrompt = setDepartmentPrompt(configs, "development", "인증을 고치세요.");
  assert.equal(departmentConfigOf(withPrompt, "development").repo, "myname/office");
  assert.equal(departmentConfigOf(withPrompt, "development").prompt, "인증을 고치세요.");
});

test("저장본에서 저장소 값을 되살린다", () => {
  const restored = sanitizeDepartmentWork({
    configs: { development: { prompt: "고쳐", apps: ["github"], repo: " myname/office " } },
  });
  assert.equal(restored.configs.development.repo, "myname/office");

  const broken = sanitizeDepartmentWork({ configs: { development: { prompt: "고쳐", repo: 42 } } });
  assert.equal(broken.configs.development.repo, "");
});
