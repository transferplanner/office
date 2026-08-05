import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  activeDirectives,
  addDirective,
  addDirectiveReply,
  directiveTargetIds,
  createDirective,
  DIRECTIVE_LIMIT,
  directiveSourceLabel,
  directivesFor,
  formatDirectiveBlock,
  sanitizeDirectives,
  setDirectiveStatus,
} from "../src/domain/directives.js";
import { buildAssignmentPrompt } from "../src/domain/workday.js";
import { buildBriefingPrompt } from "../src/domain/leader-briefing.js";
import { handleUiAction } from "../src/domain/app-controller.js";

function make(overrides = {}) {
  return createDirective({
    id: overrides.id ?? "dir-1",
    text: overrides.text ?? "보안 점검을 최우선으로 하세요.",
    source: overrides.source,
    target: overrides.target,
    createdAt: overrides.createdAt ?? "2026-08-04T09:00:00.000Z",
  });
}

test("지시를 만들면 활성 상태로 시작한다", () => {
  const directive = make();

  assert.equal(directive.status, "active");
  assert.equal(directive.target.type, "all");
  assert.equal(directive.source.type, "manual");
});

test("빈 지시와 대상 누락은 거부한다", () => {
  assert.throws(() => make({ text: "  " }), /지시 내용/);
  assert.throws(() => make({ target: { type: "team" } }), /대상 팀/);
  assert.throws(() => make({ target: { type: "employee" } }), /대상 직원/);
  assert.throws(() => make({ target: { type: "??" } }), /지시 대상/);
});

test("지시는 최신순으로 쌓이고 한도를 넘지 않는다", () => {
  const many = Array.from({ length: DIRECTIVE_LIMIT }, (_, i) => make({ id: `d${i}` }));
  const entries = addDirective(many, make({ id: "new" }));

  assert.equal(entries.length, DIRECTIVE_LIMIT);
  assert.equal(entries[0].id, "new");
});

test("완료와 철회, 재활성화가 상태에 반영된다", () => {
  let entries = [make()];

  entries = setDirectiveStatus(entries, "dir-1", "done", "T1");
  assert.equal(entries[0].status, "done");
  assert.equal(entries[0].closedAt, "T1");

  entries = setDirectiveStatus(entries, "dir-1", "active");
  assert.equal(entries[0].status, "active");
  assert.equal(entries[0].closedAt, null);

  assert.throws(() => setDirectiveStatus(entries, "dir-1", "??"), /지시 상태/);
});

test("대상에 맞는 활성 지시만 골라낸다", () => {
  const entries = [
    make({ id: "d1", target: { type: "all" } }),
    make({ id: "d2", target: { type: "team", teamId: "alpha" } }),
    make({ id: "d3", target: { type: "employee", employeeId: "minji" } }),
    setDirectiveStatus([make({ id: "d4" })], "d4", "done", "T")[0],
  ];

  assert.deepEqual(
    directivesFor(entries, { employeeId: "minji", teamId: "alpha" }).map(({ id }) => id),
    ["d1", "d2", "d3"],
  );
  assert.deepEqual(
    directivesFor(entries, { employeeId: "jinwoo", teamId: "beta" }).map(({ id }) => id),
    ["d1"],
  );
  assert.equal(activeDirectives(entries).length, 3);
});

test("저장본에서 깨진 지시를 걸러 낸다", () => {
  const restored = sanitizeDirectives([
    make(),
    { id: "bad", text: "", status: "active", target: { type: "all" } },
    { id: "bad2", text: "x", status: "??", target: { type: "all" } },
    null,
  ]);

  assert.equal(restored.length, 1);
  assert.equal(restored[0].id, "dir-1");
});

test("프롬프트 블록에 최우선 원칙이 명시된다", () => {
  const block = formatDirectiveBlock([make(), make({ id: "d2", text: "출시일은 금요일로 고정합니다." })]);

  assert.match(block, /사장 지시사항 - 최우선/);
  assert.match(block, /무조건 사장 지시를 따르세요/);
  assert.match(block, /보안 점검/);
  assert.match(block, /금요일/);
  assert.equal(formatDirectiveBlock([]), "");
});

test("출처 라벨이 세 경로를 구분한다", () => {
  assert.equal(directiveSourceLabel({ type: "manual" }), "직접 작성");
  assert.equal(directiveSourceLabel({ type: "meeting", title: "주간 회의" }), "회의록: 주간 회의");
  assert.equal(directiveSourceLabel({ type: "assignment", employeeName: "민지", task: "API 정리" }), "업무: 민지 · API 정리");
});

test("업무 프롬프트에 사장 지시가 최우선으로 들어간다", () => {
  const block = formatDirectiveBlock([make()]);
  const { system, prompt } = buildAssignmentPrompt({
    employee: { name: "민지", role: "백엔드" },
    unitName: "알파",
    leaderTitle: "팀장",
    leaderName: "서연",
    task: "API 정리",
    knowledge: null,
    priorNote: "",
    directiveBlock: block,
  });

  assert.match(system, /사장 지시사항 - 최우선/);
  assert.match(prompt, /보안 점검/);
  assert.match(prompt, /사장 지시사항이 있다면 그것부터/);
});

test("팀장 브리핑 프롬프트에도 사장 지시가 들어간다", () => {
  const block = formatDirectiveBlock([make()]);
  const { system, prompt } = buildBriefingPrompt({
    leader: { name: "서연", role: "리더" },
    unitName: "알파",
    title: "본부장",
    members: [],
    knowledge: null,
    previousPlan: null,
    revisionNote: null,
    dateLabel: "2026년 8월 4일",
    directiveBlock: block,
  });

  assert.match(system, /사장 지시사항 - 최우선/);
  assert.match(prompt, /보안 점검/);
});

function baseState() {
  return {
    activeScene: "archive",
    selectedEmployeeId: null,
    directives: { entries: [], draft: null, error: null },
  };
}

test("컨트롤러: 초안을 잡으면 지시사항 화면으로 넘어간다", () => {
  const { state } = handleUiAction(baseState(), {
    type: "draft-directive",
    text: "미리 채운 내용",
    source: { type: "meeting", meetingId: "m1", title: "주간 회의" },
    target: { type: "team", teamId: "alpha" },
  });

  assert.equal(state.activeScene, "directives");
  assert.equal(state.directives.draft.text, "미리 채운 내용");
  assert.equal(state.directives.draft.target.teamId, "alpha");
});

test("컨트롤러: 지시 생성이 목록에 쌓이고 초안이 비워진다", () => {
  const { state } = handleUiAction(baseState(), {
    type: "create-directive",
    id: "dir-9",
    text: "이번 주는 버그 수정만 합니다.",
    source: { type: "manual" },
    target: { type: "all" },
    createdAt: "2026-08-04T09:00:00.000Z",
  });

  assert.equal(state.directives.entries.length, 1);
  assert.equal(state.directives.draft, null);
  assert.equal(state.directives.error, null);
});

test("컨트롤러: 빈 지시는 오류 메시지를 남긴다", () => {
  const { state } = handleUiAction(baseState(), {
    type: "create-directive",
    id: "dir-9",
    text: "   ",
    source: { type: "manual" },
    target: { type: "all" },
    createdAt: "2026-08-04T09:00:00.000Z",
  });

  assert.equal(state.directives.entries.length, 0);
  assert.match(state.directives.error, /지시 내용/);
});

test("컨트롤러: 상태 변경이 반영된다", () => {
  const created = handleUiAction(baseState(), {
    type: "create-directive",
    id: "dir-9",
    text: "지시",
    source: { type: "manual" },
    target: { type: "all" },
    createdAt: "2026-08-04T09:00:00.000Z",
  }).state;

  const { state } = handleUiAction(created, {
    type: "set-directive-status",
    directiveId: "dir-9",
    status: "done",
    at: "2026-08-04T18:00:00.000Z",
  });

  assert.equal(state.directives.entries[0].status, "done");
});

test("지시를 받은 사람이 답을 붙이면 그 지시에만 쌓인다", () => {
  const first = createDirective({ id: "d1", text: "인스타부터 뒤져", target: { type: "all" }, source: { type: "manual" } });
  const second = createDirective({ id: "d2", text: "결제 로그 확인", target: { type: "all" }, source: { type: "manual" } });
  const entries = addDirective(addDirective([], first), second);

  const withReply = addDirectiveReply(entries, "d1", { employeeId: "sua", employeeName: "수아", text: "인스타부터 봅니다." });
  assert.equal(withReply.find(({ id }) => id === "d1").replies.length, 1);
  assert.equal(withReply.find(({ id }) => id === "d2").replies.length, 0);

  // 같은 사람이 다시 답하면 마지막 것만 남는다.
  const again = addDirectiveReply(withReply, "d1", { employeeId: "sua", employeeName: "수아", text: "릴스부터 봅니다." });
  assert.equal(again.find(({ id }) => id === "d1").replies.length, 1);
  assert.equal(again.find(({ id }) => id === "d1").replies[0].text, "릴스부터 봅니다.");
});

test("지시를 받는 사람을 대상에 맞게 고른다", () => {
  const employees = [{ id: "sua" }, { id: "hyunwoo" }, { id: "jia" }];
  const teams = [{ id: "alpha", memberIds: ["hyunwoo", "jia"] }];
  const of = (target) => directiveTargetIds({ target }, { employees, teams });

  assert.deepEqual(of({ type: "all" }), ["sua", "hyunwoo", "jia"]);
  assert.deepEqual(of({ type: "team", teamId: "alpha" }), ["hyunwoo", "jia"]);
  assert.deepEqual(of({ type: "employee", employeeId: "sua" }), ["sua"]);
  assert.deepEqual(of({ type: "team", teamId: "없는팀" }), []);
});

test("예전 저장본에도 답 칸을 만들어 준다", () => {
  const restored = sanitizeDirectives([
    { id: "d1", text: "지시", status: "active", target: { type: "all" } },
  ]);
  assert.deepEqual(restored[0].replies, []);
});
