import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  applyProgress,
  blockedAssignments,
  createWorkday,
  isWorkdaySettled,
  markMeetingHeld,
  parseAssignments,
  parseProgress,
  pickNextAssignment,
  pendingAssignments,
  assignmentKey,
  resolveBlocked,
  sanitizeWorkdays,
  workdayProgress,
  buildAssignmentPrompt,
  chainNextGoal,
  MAX_CHAINED_GOALS,
} from "../src/domain/workday.js";
import {
  autoMeetingDecision,
  buildBlockedMeeting,
  buildWrapUpMeeting,
  isAutoMeetingFinished,
  shouldAdvanceAutoMeeting,
} from "../src/domain/auto-meeting.js";

const employees = [
  { id: "e1", name: "민지", role: "백엔드 엔지니어" },
  { id: "e2", name: "진우", role: "프론트엔드 엔지니어" },
  { id: "e3", name: "수아", role: "디자이너" },
];

function makeWorkday() {
  return createWorkday({
    key: "t1::",
    dateKey: "2026-08-04",
    teamId: "t1",
    subTeamId: null,
    unitName: "프로젝트 알파",
    assignments: parseAssignments("- 민지: 로그인 API 정리\n- 진우: 토큰 만료 화면", employees),
  });
}

test("계획 줄에서 담당자와 할 일을 뽑는다", () => {
  const plan = [
    "- 민지: 로그인 API 리팩터링",
    "* 진우 - 토큰 만료 처리 화면",
    "3) 수아: 온보딩 화면 시안",
  ].join("\n");

  const assignments = parseAssignments(plan, employees);

  assert.equal(assignments.length, 3);
  assert.deepEqual(
    assignments.map(({ employeeId, task }) => [employeeId, task]),
    [
      ["e1", "로그인 API 리팩터링"],
      ["e2", "토큰 만료 처리 화면"],
      ["e3", "온보딩 화면 시안"],
    ],
  );
  assert.ok(assignments.every(({ status }) => status === "todo"));
});

test("담당자를 못 찾은 줄과 중복 배정은 버린다", () => {
  const plan = "- 없는사람: 뭔가\n- 민지: 첫 번째\n- 민지: 두 번째\n그냥 문장";

  const assignments = parseAssignments(plan, employees);

  assert.equal(assignments.length, 1);
  assert.equal(assignments[0].task, "첫 번째");
});

test("소속 밖 직원에게는 지시가 붙지 않는다", () => {
  const assignments = parseAssignments("- 민지: 일\n- 수아: 일", employees, ["e3"]);

  assert.deepEqual(assignments.map(({ employeeId }) => employeeId), ["e3"]);
});

test("계획이 비면 업무 생성이 막힌다", () => {
  assert.deepEqual(parseAssignments("", employees), []);
  assert.throws(
    () => createWorkday({ key: "t1::", dateKey: "2026-08-04", teamId: "t1", unitName: "알파", assignments: [] }),
    /담당자/,
  );
});

test("손댈 지시를 전부 내놓아 동시에 진행할 수 있게 한다", () => {
  let workday = makeWorkday();

  assert.deepEqual(pendingAssignments(workday).map(({ employeeName }) => employeeName), ["민지", "진우"]);

  workday = applyProgress(workday, "a1", { status: "done", note: "끝", at: "T1" });
  assert.deepEqual(pendingAssignments(workday).map(({ employeeName }) => employeeName), ["진우"]);

  workday = applyProgress(workday, "a2", { status: "blocked", note: "막힘", at: "T2" });
  assert.deepEqual(pendingAssignments(workday), [], "막힌 일은 다시 띄우지 않습니다.");
  assert.deepEqual(pendingAssignments(null), []);
});

test("진행 중 표시는 직원마다 따로 붙는다", () => {
  assert.equal(assignmentKey("alpha::", "a1"), "alpha::::a1");
  assert.notEqual(assignmentKey("alpha::", "a1"), assignmentKey("alpha::", "a2"));
  assert.ok(assignmentKey("alpha::", "a1").startsWith("alpha::"), "조직별로 골라낼 수 있어야 합니다.");
});

test("다음에 진행할 지시를 순서대로 고른다", () => {
  let workday = makeWorkday();

  assert.equal(pickNextAssignment(workday).employeeId, "e1");

  workday = applyProgress(workday, "a1", { status: "done", note: "끝", at: "T1" });

  assert.equal(pickNextAssignment(workday).employeeId, "e2");
  assert.deepEqual(workdayProgress(workday), { done: 1, total: 2 });
});

test("진행 보고는 지시 상태와 로그에 함께 남는다", () => {
  const workday = applyProgress(makeWorkday(), "a1", { status: "working", note: "절반 했습니다", at: "T1" });

  assert.equal(workday.assignments[0].status, "working");
  assert.equal(workday.assignments[0].note, "절반 했습니다");
  assert.equal(workday.log.length, 1);
  assert.equal(workday.log[0].employeeName, "민지");
});

test("알 수 없는 상태는 거부한다", () => {
  assert.throws(() => applyProgress(makeWorkday(), "a1", { status: "??", note: "", at: "T1" }), /업무 상태/);
});

test("모든 지시가 완료되어야 하루가 끝난다", () => {
  let workday = makeWorkday();
  assert.equal(isWorkdaySettled(workday), false);

  workday = applyProgress(workday, "a1", { status: "done", note: "", at: "T1" });
  workday = applyProgress(workday, "a2", { status: "done", note: "", at: "T2" });

  assert.equal(isWorkdaySettled(workday), true);
  assert.equal(pickNextAssignment(workday), null);
});

test("회의 결론이 막힌 업무를 다시 진행 상태로 돌린다", () => {
  let workday = applyProgress(makeWorkday(), "a1", { status: "blocked", note: "스펙 미정", at: "T1" });

  assert.equal(blockedAssignments(workday).length, 1);

  workday = resolveBlocked(workday, "스펙은 기존 방식을 따르기로 합니다.", "T2");

  assert.equal(workday.assignments[0].status, "working");
  assert.match(workday.assignments[0].note, /기존 방식/);
  assert.equal(blockedAssignments(workday).length, 0);
});

test("마무리 회의는 한 번만 기록된다", () => {
  const workday = markMeetingHeld(makeWorkday(), "wrap-up", "T1");

  assert.equal(workday.wrapUpDone, true);
  assert.equal(workday.meetings.length, 1);
});

test("저장된 업무 기록에서 깨진 항목을 걸러 낸다", () => {
  const restored = sanitizeWorkdays({
    good: { dateKey: "2026-08-04", assignments: [{ id: "a1", employeeId: "e1", status: "todo" }] },
    bad: { dateKey: 3, assignments: [] },
    broken: { dateKey: "2026-08-04", assignments: [{ id: "a1", employeeId: "e1", status: "없음" }] },
  });

  assert.deepEqual(Object.keys(restored), ["good"]);
  assert.deepEqual(restored.good.log, []);
  assert.equal(restored.good.wrapUpDone, false);
});

const REAL_DELIVERABLE = "src/auth/token.js\nexport function refresh(token) {\n  return sign({ ...token, exp: Date.now() + 3600 });\n}";

test("진행 보고에서 상태, 산출물, 내용을 나눈다", () => {
  const parsed = parseProgress(`[상태] 완료\n[산출물]\n${REAL_DELIVERABLE}\n[내용] 만료를 1시간으로 잡았습니다.`);

  assert.equal(parsed.status, "done");
  assert.equal(parsed.note, "만료를 1시간으로 잡았습니다.");
  assert.match(parsed.deliverable, /src\/auth\/token\.js/);
  assert.equal(parseProgress("[상태] 막힘\n[내용] 스펙이 없습니다.").status, "blocked");
  assert.equal(parseProgress("[상태] 진행중\n[내용] 절반 했습니다.").status, "working");
});

test("산출물 없이 완료라고 하면 완료로 세지 않는다", () => {
  const parsed = parseProgress("[상태] 완료\n[산출물] 정리했습니다\n[내용] 다 했습니다.");

  assert.equal(parsed.status, "working");
});

test("형식을 어긴 보고도 내용은 살린다", () => {
  const parsed = parseProgress("그냥 계속 작업 중입니다.");

  assert.equal(parsed.status, "working");
  assert.equal(parsed.note, "그냥 계속 작업 중입니다.");
});

test("빈 진행 보고는 거부한다", () => {
  assert.throws(() => parseProgress("  "), /비어/);
});

test("업무 지시 프롬프트에 팀장과 할 일이 들어간다", () => {
  const { system, prompt } = buildAssignmentPrompt({
    employee: employees[0],
    unitName: "프로젝트 알파",
    leaderTitle: "팀장",
    leaderName: "서연",
    task: "로그인 API 정리",
    knowledge: null,
    priorNote: "",
  });

  assert.match(system, /민지/);
  assert.match(system, /서연 팀장/);
  assert.match(prompt, /로그인 API 정리/);
});

test("막힌 업무 회의 안건에 막힌 항목이 담긴다", () => {
  const workday = applyProgress(makeWorkday(), "a1", { status: "blocked", note: "스펙 미정", at: "T1" });
  const meeting = buildBlockedMeeting(workday, blockedAssignments(workday));

  assert.match(meeting.title, /막힌 업무/);
  assert.match(meeting.agenda, /민지/);
  assert.match(meeting.agenda, /스펙 미정/);
  assert.equal(meeting.teamId, "t1");
});

test("막힌 업무가 없으면 회의를 만들지 않는다", () => {
  assert.throws(() => buildBlockedMeeting(makeWorkday(), []), /막힌 업무/);
});

test("마무리 회의 안건에 오늘 지시가 모두 담긴다", () => {
  const meeting = buildWrapUpMeeting(makeWorkday());

  assert.match(meeting.title, /하루 마무리/);
  assert.match(meeting.agenda, /민지/);
  assert.match(meeting.agenda, /진우/);
});

test("자동 회의는 발언이 채워졌을 때만 다음으로 넘어간다", () => {
  const base = { auto: true, status: "running", turns: [], visibleTurns: [] };

  assert.equal(shouldAdvanceAutoMeeting({ ...base, visibleTurns: [{ live: true }] }), true);
  assert.equal(shouldAdvanceAutoMeeting({ ...base, visibleTurns: [{ pending: true }] }), false);
  assert.equal(shouldAdvanceAutoMeeting({ ...base, visibleTurns: [{}] }), false);
  assert.equal(shouldAdvanceAutoMeeting({ ...base, auto: false, visibleTurns: [{ live: true }] }), false);
});

test("자동 회의는 모든 발언이 끝나야 완료로 본다", () => {
  const turns = [{ live: true, content: "가" }, { stance: "decision", content: "이렇게 갑니다" }];

  assert.equal(isAutoMeetingFinished({ auto: true, status: "completed", turns, visibleTurns: turns }), true);
  assert.equal(isAutoMeetingFinished({ auto: true, status: "completed", turns, visibleTurns: [turns[0]] }), false);
  assert.equal(isAutoMeetingFinished({ auto: true, status: "running", turns, visibleTurns: turns }), false);
});

test("자동 회의의 결정 발언을 꺼낸다", () => {
  const meeting = {
    turns: [
      { stance: "propose", content: "제안" },
      { stance: "decision", content: "기존 방식을 따릅니다" },
    ],
  };

  assert.equal(autoMeetingDecision(meeting), "기존 방식을 따릅니다");
  assert.equal(autoMeetingDecision({ turns: [] }), "");
});

test("일을 끝내면 스스로 적은 다음 할 일이 새 지시로 붙는다", () => {
  const at = "2026-08-05T01:00:00.000Z";
  const done = applyProgress(makeWorkday(), "a1", {
    status: "done",
    note: "끝냈습니다",
    deliverable: "로그인 API 명세",
    nextStep: "토큰 갱신 흐름 정리",
    at,
  });

  const chained = chainNextGoal(done, "a1", at);

  assert.equal(chained.assignments.length, 3);
  const next = chained.assignments[2];
  assert.equal(next.employeeId, "e1");
  assert.equal(next.task, "토큰 갱신 흐름 정리");
  assert.equal(next.status, "todo");
  assert.equal(next.chainIndex, 1);
  // 앞서 만든 산출물을 들고 넘어가야 처음부터 다시 만들지 않는다.
  assert.equal(next.deliverable, "로그인 API 명세");
  assert.equal(next.nextStep, "");
  assert.equal(pendingAssignments(chained).map(({ id }) => id).includes(next.id), true);
});

test("끝나지 않았거나 다음 할 일이 없으면 아무것도 붙이지 않는다", () => {
  const at = "2026-08-05T01:00:00.000Z";
  const base = makeWorkday();

  const working = applyProgress(base, "a1", {
    status: "working",
    note: "하는 중",
    nextStep: "이어서 정리",
    at,
  });
  assert.equal(chainNextGoal(working, "a1", at).assignments.length, 2);

  const noNext = applyProgress(base, "a1", {
    status: "done",
    note: "끝",
    deliverable: "명세",
    nextStep: "   ",
    at,
  });
  assert.equal(chainNextGoal(noNext, "a1", at).assignments.length, 2);
  assert.equal(isWorkdaySettled(chainNextGoal(noNext, "a1", at)), false);
});

test("같은 지시에서 다음 목표를 두 번 만들지 않는다", () => {
  const at = "2026-08-05T01:00:00.000Z";
  const done = applyProgress(makeWorkday(), "a1", {
    status: "done",
    note: "끝",
    deliverable: "명세",
    nextStep: "토큰 갱신 흐름 정리",
    at,
  });

  const once = chainNextGoal(done, "a1", at);
  assert.equal(chainNextGoal(once, "a1", at).assignments.length, once.assignments.length);
});

test("한 사람이 하루에 이어갈 수 있는 목표 수에는 상한이 있다", () => {
  const at = "2026-08-05T01:00:00.000Z";
  let workday = makeWorkday();
  let current = "a1";

  for (let round = 0; round < MAX_CHAINED_GOALS + 3; round += 1) {
    workday = applyProgress(workday, current, {
      status: "done",
      note: "끝",
      deliverable: "명세",
      nextStep: `다음 ${round}`,
      at,
    });
    const chained = chainNextGoal(workday, current, at);
    const added = chained.assignments.length > workday.assignments.length;
    workday = chained;
    if (!added) break;
    current = workday.assignments[workday.assignments.length - 1].id;
  }

  const mine = workday.assignments.filter(({ employeeId }) => employeeId === "e1");
  assert.equal(mine.length, MAX_CHAINED_GOALS);
});
