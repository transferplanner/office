import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  addTaskforce,
  addTaskforceReport,
  buildTaskforceMeeting,
  buildTaskforcePrompt,
  createTaskforce,
  isTaskforceReady,
  parseTaskforceReport,
  pendingMembers,
  pruneTaskforces,
  removeTaskforce,
  sanitizeTaskforces,
  taskforceMembers,
} from "../src/domain/taskforce.js";
import { handleUiAction } from "../src/domain/app-controller.js";

const employees = [
  { id: "sua", name: "수아", role: "콘텐츠 마케터" },
  { id: "jinwoo", name: "진우", role: "데이터 분석가" },
  { id: "jihoon", name: "지훈", role: "영업 담당" },
  { id: "junho", name: "준호", role: "회계 담당" },
];

function make(overrides = {}) {
  return createTaskforce({
    id: overrides.id ?? "tf1",
    name: overrides.name ?? "판매 부진 원인 규명",
    memberIds: overrides.memberIds ?? ["sua", "jinwoo", "jihoon", "junho"],
    instruction: overrides.instruction ?? "편입 플래너가 왜 안 팔리는지 각자 자리에서 근거를 대라",
    createdAt: "2026-08-04T09:00:00.000Z",
  });
}

test("작업반은 이름과 두 명 이상이 있어야 만들어진다", () => {
  const taskforce = make();

  assert.equal(taskforce.memberIds.length, 4);
  assert.deepEqual(taskforce.reports, []);
  assert.throws(() => make({ name: "  " }), /이름/);
  assert.throws(() => make({ memberIds: ["sua"] }), /두 명 이상/);
});

test("같은 사람을 두 번 넣어도 한 번만 들어간다", () => {
  assert.deepEqual(make({ memberIds: ["sua", "sua", "jinwoo"] }).memberIds, ["sua", "jinwoo"]);
});

test("작업반은 최신순으로 쌓이고 해체된다", () => {
  const entries = addTaskforce([make()], make({ id: "tf2", name: "다른 반" }));

  assert.equal(entries[0].id, "tf2");
  assert.equal(removeTaskforce(entries, "tf1").length, 1);
});

test("아직 관점을 안 낸 사람을 가려낸다", () => {
  const taskforce = make();
  assert.equal(pendingMembers(taskforce, employees).length, 4);
  assert.equal(isTaskforceReady(taskforce, employees), false);

  let entries = [taskforce];
  for (const id of ["sua", "jinwoo", "jihoon"]) {
    entries = addTaskforceReport(entries, "tf1", { employeeId: id, employeeName: id, viewpoint: "봤습니다" });
  }
  assert.deepEqual(pendingMembers(entries[0], employees).map(({ id }) => id), ["junho"]);
  assert.equal(isTaskforceReady(entries[0], employees), false);

  entries = addTaskforceReport(entries, "tf1", { employeeId: "junho", employeeName: "준호", viewpoint: "봤습니다" });
  assert.equal(isTaskforceReady(entries[0], employees), true);
});

test("해고된 사람은 작업반에서 빠지고, 두 명 미만이면 작업반이 사라진다", () => {
  const entries = [make(), make({ id: "tf2", memberIds: ["sua", "jinwoo"] })];
  const remaining = employees.filter(({ id }) => id !== "jinwoo");

  const pruned = pruneTaskforces(entries, remaining);

  assert.equal(pruned.length, 1, "두 명 미만이 된 작업반은 사라져야 합니다.");
  assert.deepEqual(pruned[0].memberIds, ["sua", "jihoon", "junho"]);
});

test("남아 있는 사람만 참여자로 잡는다", () => {
  const members = taskforceMembers(make(), employees.filter(({ id }) => id !== "junho"));

  assert.deepEqual(members.map(({ id }) => id), ["sua", "jinwoo", "jihoon"]);
});

test("저장본에서 깨진 작업반을 걸러 낸다", () => {
  const restored = sanitizeTaskforces([
    make(),
    { id: "bad", name: "  ", memberIds: ["a", "b"] },
    { id: "x", name: "이름만", memberIds: "목록아님" },
    null,
  ]);

  assert.equal(restored.length, 1);
  assert.equal(restored[0].meetingCount, 0);
});

test("작업반 프롬프트는 자기 자리에서만 답하라고 못박는다", () => {
  const { system, prompt } = buildTaskforcePrompt({
    employee: employees[0],
    taskforceName: "판매 부진 원인 규명",
    instruction: "왜 안 팔리는지 근거를 대라",
    departmentName: "마케팅부",
    otherReports: [{ employeeName: "진우", viewpoint: "결제 단계 이탈이 큽니다" }],
  });

  assert.match(system, /당신 자리에서만 답하세요/);
  assert.match(system, /마케팅부/);
  assert.match(system, /\[관점\]/);
  assert.match(prompt, /이미 나온 다른 사람들의 관점/);
  assert.match(prompt, /결제 단계 이탈/);
  assert.match(prompt, /같은 말을 되풀이하면 안 됩니다/);
});

test("지시가 비면 작업반 프롬프트를 만들지 않는다", () => {
  assert.throws(
    () => buildTaskforcePrompt({ employee: employees[0], taskforceName: "반", instruction: "  " }),
    /지시가 비어/,
  );
});

test("작업반 보고에서 관점, 산출물, 내용을 나눈다", () => {
  const parsed = parseTaskforceReport([
    "[관점] 유입은 충분한데 랜딩에서 가치가 안 읽힙니다.",
    "[산출물]",
    "landing-a.md",
    "제목: 늦게 시작해도 따라잡는 8주 플랜",
    "[내용] 인스타 프로필 문구부터 확인했습니다.",
  ].join("\n"));

  assert.match(parsed.viewpoint, /가치가 안 읽힙니다/);
  assert.match(parsed.deliverable, /landing-a\.md/);
  assert.match(parsed.note, /인스타 프로필/);
  assert.ok(!parsed.viewpoint.includes("landing-a.md"));
});

test("형식을 어긴 보고도 내용은 살린다", () => {
  assert.equal(parseTaskforceReport("그냥 적은 글").note, "그냥 적은 글");
  assert.throws(() => parseTaskforceReport("  "), /비어/);
});

test("회의 안건에 모두의 관점이 올라간다", () => {
  let entries = [make()];
  entries = addTaskforceReport(entries, "tf1", { employeeId: "sua", employeeName: "수아", viewpoint: "메시지 문제" });
  entries = addTaskforceReport(entries, "tf1", { employeeId: "junho", employeeName: "준호", viewpoint: "가격 문제" });

  const meeting = buildTaskforceMeeting(entries[0]);

  assert.match(meeting.title, /합동 회의/);
  assert.match(meeting.agenda, /수아: 메시지 문제/);
  assert.match(meeting.agenda, /준호: 가격 문제/);
  assert.match(meeting.agenda, /어긋나면 무엇이 맞는지/);
  assert.equal(meeting.taskforceId, "tf1");
  assert.throws(() => buildTaskforceMeeting(make()), /올라온 관점이 없습니다/);
});

function baseState() {
  return {
    employees,
    departments: [
      { id: "marketing", name: "마케팅부" },
      { id: "accounting", name: "회계부" },
      { id: "sales", name: "영업부" },
    ],
    departmentAssignments: {
      sua: "marketing", jinwoo: "accounting", junho: "accounting", jihoon: "sales",
    },
    projectTeams: [{ id: "alpha", name: "프로젝트 알파", memberIds: ["sua", "jihoon"] }],
    taskforces: { entries: [], draftMemberIds: [], draftFilter: null, running: [], error: null },
  };
}

test("컨트롤러: 묶음을 걸러 보고 같은 칸을 다시 누르면 전체로 돌아온다", () => {
  let { state } = handleUiAction(baseState(), {
    type: "filter-taskforce-picker", groupKind: "department", groupId: "accounting",
  });
  assert.equal(state.taskforces.draftFilter, "department:accounting");

  ({ state } = handleUiAction(state, {
    type: "filter-taskforce-picker", groupKind: "department", groupId: "accounting",
  }));
  assert.equal(state.taskforces.draftFilter, null, "같은 칸을 다시 누르면 풀려야 합니다.");

  ({ state } = handleUiAction(state, {
    type: "filter-taskforce-picker", groupKind: "team", groupId: "alpha",
  }));
  assert.equal(state.taskforces.draftFilter, "team:alpha");
});

test("컨트롤러: 부서를 통째로 담았다 통째로 뺀다", () => {
  let { state } = handleUiAction(baseState(), {
    type: "pick-taskforce-group", groupKind: "department", groupId: "accounting",
  });
  assert.deepEqual(state.taskforces.draftMemberIds, ["jinwoo", "junho"]);

  ({ state } = handleUiAction(state, {
    type: "pick-taskforce-group", groupKind: "department", groupId: "accounting",
  }));
  assert.deepEqual(state.taskforces.draftMemberIds, [], "이미 다 담겼으면 빠져야 합니다.");
});

test("컨트롤러: 프로젝트 팀도 통째로 담긴다", () => {
  const { state } = handleUiAction(baseState(), {
    type: "pick-taskforce-group", groupKind: "team", groupId: "alpha",
  });

  assert.deepEqual(state.taskforces.draftMemberIds, ["sua", "jihoon"]);
});

test("컨트롤러: 여러 묶음을 이어 담아도 사람이 겹치지 않는다", () => {
  let { state } = handleUiAction(baseState(), {
    type: "pick-taskforce-group", groupKind: "team", groupId: "alpha",
  });
  ({ state } = handleUiAction(state, {
    type: "pick-taskforce-group", groupKind: "department", groupId: "accounting",
  }));

  assert.deepEqual(state.taskforces.draftMemberIds, ["sua", "jihoon", "jinwoo", "junho"]);
  assert.equal(new Set(state.taskforces.draftMemberIds).size, 4, "같은 사람이 두 번 들어가면 안 됩니다.");
});

test("컨트롤러: 이미 담긴 사람만 있는 묶음을 누르면 그 사람이 빠진다", () => {
  let { state } = handleUiAction(baseState(), {
    type: "pick-taskforce-group", groupKind: "team", groupId: "alpha",
  });
  // 마케팅부는 수아 한 명뿐이고 이미 담겨 있다.
  ({ state } = handleUiAction(state, {
    type: "pick-taskforce-group", groupKind: "department", groupId: "marketing",
  }));

  assert.deepEqual(state.taskforces.draftMemberIds, ["jihoon"]);
});

test("컨트롤러: 사람을 골라 담았다 뺀다", () => {
  let { state } = handleUiAction(baseState(), { type: "toggle-taskforce-member", employeeId: "sua" });
  assert.deepEqual(state.taskforces.draftMemberIds, ["sua"]);

  ({ state } = handleUiAction(state, { type: "toggle-taskforce-member", employeeId: "jinwoo" }));
  assert.deepEqual(state.taskforces.draftMemberIds, ["sua", "jinwoo"]);

  ({ state } = handleUiAction(state, { type: "toggle-taskforce-member", employeeId: "sua" }));
  assert.deepEqual(state.taskforces.draftMemberIds, ["jinwoo"]);
});

test("컨트롤러: 고른 사람으로 작업반을 만들고 고른 목록을 비운다", () => {
  let state = baseState();
  for (const id of ["sua", "junho"]) {
    ({ state } = handleUiAction(state, { type: "toggle-taskforce-member", employeeId: id }));
  }

  const created = handleUiAction(state, {
    type: "create-taskforce", id: "tf9", name: "가격 점검", createdAt: "T",
  }).state;

  assert.equal(created.taskforces.entries.length, 1);
  assert.deepEqual(created.taskforces.entries[0].memberIds, ["sua", "junho"]);
  assert.deepEqual(created.taskforces.draftMemberIds, []);
});

test("컨트롤러: 한 명만 골랐으면 오류를 남기고 만들지 않는다", () => {
  const { state } = handleUiAction(
    handleUiAction(baseState(), { type: "toggle-taskforce-member", employeeId: "sua" }).state,
    { type: "create-taskforce", id: "tf9", name: "혼자 반", createdAt: "T" },
  );

  assert.equal(state.taskforces.entries.length, 0);
  assert.match(state.taskforces.error, /두 명 이상/);
});

test("컨트롤러: 지시를 적고 해체한다", () => {
  let state = baseState();
  state = { ...state, taskforces: { ...state.taskforces, entries: [make()] } };

  const written = handleUiAction(state, {
    type: "set-taskforce-instruction", taskforceId: "tf1", instruction: "가격부터 보라",
  }).state;
  assert.equal(written.taskforces.entries[0].instruction, "가격부터 보라");

  const deleted = handleUiAction(written, { type: "delete-taskforce", taskforceId: "tf1" }).state;
  assert.equal(deleted.taskforces.entries.length, 0);
});
