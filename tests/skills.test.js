import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";

import {
  buildCoreSkillBlock,
  buildSkillMenu,
  CORE_SKILLS,
  coreSkillsFor,
  findSkill,
  resolveDepartmentKey,
  skillFilePath,
} from "../src/domain/skills.js";
import { skillIndex } from "../src/data/skill-index.js";
import { findTool } from "../src/domain/tools.js";
import { createToolRunner } from "../src/services/tool-runner.js";

test("스킬 목록이 실제 파일과 맞아떨어진다", () => {
  assert.ok(skillIndex.length >= 140, `스킬이 너무 적습니다: ${skillIndex.length}`);
  for (const { name } of skillIndex.slice(0, 20)) {
    assert.ok(existsSync(skillFilePath(name)), `${name} 본문 파일이 없습니다.`);
  }
});

test("여덟 직무의 핵심 스킬이 전부 실존한다", () => {
  const keys = Object.keys(CORE_SKILLS);

  assert.deepEqual(keys, ["planning", "development", "design", "marketing", "data", "support", "accounting", "sales"]);
  for (const key of keys) {
    assert.equal(coreSkillsFor(key).length, 3, `${key} 핵심이 3개가 아닙니다.`);
    for (const skill of coreSkillsFor(key)) {
      assert.ok(findSkill(skill.name), `${key}의 ${skill.name}이 목록에 없습니다.`);
    }
  }
});

test("새로 만든 부서도 이름으로 직무를 알아본다", () => {
  assert.equal(resolveDepartmentKey({ id: "department-7", name: "데이터부" }), "data");
  assert.equal(resolveDepartmentKey({ id: "department-8", name: "고객상담팀" }), "support");
  assert.equal(resolveDepartmentKey({ id: "department-9", name: "미지의부서" }), null);
  assert.equal(resolveDepartmentKey("development"), "development");
});

test("메뉴에는 핵심을 뺀 나머지가 짧은 설명과 함께 실린다", () => {
  const menu = buildSkillMenu("development");

  assert.match(menu, /read_skill 도구로 본문을 꺼내 읽으세요/);
  assert.match(menu, /- security-review:/);
  assert.ok(!menu.includes("- coding-standards:"), "핵심 스킬은 메뉴에서 빠져야 합니다.");
  for (const line of menu.split("\n").filter((entry) => entry.startsWith("- "))) {
    assert.ok(line.length < 140, `메뉴 줄이 너무 깁니다: ${line.slice(0, 60)}`);
  }
});

test("핵심 스킬 본문이 부서 기본 지침으로 묶인다", () => {
  const block = buildCoreSkillBlock("marketing", (name) => `${name} 본문`);

  assert.match(block, /\[우리 부서 기본 지침\]/);
  assert.match(block, /--- seo ---/);
  assert.match(block, /--- content-engine ---/);
  assert.equal(buildCoreSkillBlock("marketing", () => ""), "");
});

test("read_skill 도구가 목록에 있고 본문을 돌려준다", async () => {
  assert.ok(findTool("read_skill"));

  const run = createToolRunner({
    listFiles: async () => [],
    readFile: async () => "",
    saveFile: async () => {},
    searchArchive: async () => [],
    readReports: async () => [],
    readSkill: async (name) => {
      if (name !== "seo") throw new Error(`없는 문서입니다: ${name}`);
      return "SEO 지침 본문";
    },
  });

  assert.equal(await run("read_skill", { name: "seo" }), "SEO 지침 본문");
  await assert.rejects(() => run("read_skill", { name: "없는것" }), /없는 문서/);
  await assert.rejects(() => run("read_skill", { name: " " }), /제목이 없습니다/);
});

test("가져온 스킬 본문에 명령 실행 경고가 붙어 있다", () => {
  const emailOps = readFileSync(skillFilePath("email-ops"), "utf-8");

  assert.match(emailOps, /명령 실행 절차는 참고만/);
});
