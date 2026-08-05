import test from "node:test";
import assert from "node:assert/strict";

import {
  departments,
  employees,
  initialDepartmentAssignments,
  projectTeams,
} from "../src/data/office-data.js";

test("기능 조직과 프로젝트 팀의 초기 구성이 정확하다", () => {
  assert.deepEqual(departments.map(({ name }) => name), ["기획부", "개발부", "디자인부", "마케팅부", "회계부", "고객지원부", "영업부"]);
  assert.deepEqual(initialDepartmentAssignments, {
    seoyeon: "planning",
    jinwoo: "accounting",
    minji: "design",
    hyunwoo: "development",
    sua: "marketing",
    doyoon: "support",
    junho: "accounting",
    yujin: "planning",
    jia: "development",
    jihoon: "sales",
  });
  assert.deepEqual(projectTeams.map(({ name, memberIds }) => [name, [...memberIds]]), [
    ["프로젝트 알파", ["jinwoo"]],
    ["프로젝트 베타", ["doyoon"]],
  ]);
});

test("조직이 참조하는 모든 직원과 식별자가 유효하다", () => {
  const employeeIds = new Set(employees.map(({ id }) => id));

  assert.equal(new Set(departments.map(({ id }) => id)).size, departments.length);
  assert.equal(new Set(projectTeams.map(({ id }) => id)).size, projectTeams.length);
  assert.ok(Object.keys(initialDepartmentAssignments).every((id) => employeeIds.has(id)));
  assert.ok(projectTeams.flatMap(({ memberIds }) => memberIds).every((id) => employeeIds.has(id)));
});
