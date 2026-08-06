import { isEmptyQuestion } from "./questions.js";
// 승인된 팀장 계획을 직원별 지시로 쪼개고, 그 진행 상태를 관리한다.

import {
  buildDeliverableRules,
  buildOwnershipRules,
  hasRealDeliverable,
  splitDeliverable,
} from "./deliverable.js";

export const ASSIGNMENT_STATUS = Object.freeze({
  todo: "대기",
  working: "진행 중",
  blocked: "막힘",
  done: "완료",
});

const BULLET_PATTERN = /^[\s\-*•·]*(?:\d+[.)]\s*)?/;
const SEPARATOR_PATTERN = /\s*[:：]\s*|\s+[-–—]\s+/;

export function isAssignmentStatus(status) {
  return Object.keys(ASSIGNMENT_STATUS).includes(status);
}

function normalizeName(value) {
  return value.replace(/\s+/g, "").toLowerCase();
}

// "- 민지: 로그인 API 리팩터링" 같은 줄에서 담당자와 할 일을 뽑는다.
export function parseAssignments(planText, employees, allowedIds = null) {
  if (typeof planText !== "string" || planText.trim().length === 0) return [];

  const candidates = (Array.isArray(employees) ? employees : [])
    .filter(({ id }) => !allowedIds || allowedIds.includes(id))
    .map((employee) => ({ employee, key: normalizeName(employee.name ?? "") }))
    .filter(({ key }) => key.length > 0)
    .sort((a, b) => b.key.length - a.key.length);

  const taken = new Set();
  const assignments = [];

  for (const rawLine of planText.split("\n")) {
    const line = rawLine.replace(BULLET_PATTERN, "").trim();
    if (line.length === 0) continue;

    const parts = line.split(SEPARATOR_PATTERN);
    if (parts.length < 2) continue;

    const label = normalizeName(parts[0]);
    const task = parts.slice(1).join(": ").trim();
    if (task.length === 0) continue;

    const matched = candidates.find(({ key }) => label === key || label.startsWith(key));
    if (!matched || taken.has(matched.employee.id)) continue;

    taken.add(matched.employee.id);
    assignments.push({
      id: `a${assignments.length + 1}`,
      employeeId: matched.employee.id,
      employeeName: matched.employee.name,
      task,
      status: "todo",
      note: "",
      deliverable: "",
      nextStep: "",
      updatedAt: null,
    });
  }

  return assignments;
}

export function createWorkday({ key, dateKey, teamId, subTeamId, unitName, assignments }) {
  if (!Array.isArray(assignments) || assignments.length === 0) {
    throw new Error("계획에서 담당자를 찾지 못했습니다.");
  }
  return {
    key,
    dateKey,
    teamId,
    subTeamId: subTeamId ?? null,
    unitName,
    assignments,
    log: [],
    meetings: [],
    wrapUpDone: false,
  };
}

export function pickNextAssignment(workday) {
  if (!workday) return null;
  return workday.assignments.find(({ status }) => status === "todo" || status === "working") ?? null;
}

// 아직 손대야 할 지시 전부. 직원들은 서로 기다리지 않고 각자 자기 것을 한다.
export function pendingAssignments(workday) {
  if (!workday) return [];
  return workday.assignments.filter(({ status }) => status === "todo" || status === "working");
}

export function assignmentKey(workdayKey, assignmentId) {
  return `${workdayKey}::${assignmentId}`;
}

// 한 사람이 하루에 이어갈 수 있는 목표 수. 처음 받은 지시까지 포함한 값이다.
// 상한이 없으면 끝낼 때마다 새 목표가 생겨 하루가 영원히 끝나지 않는다.
export const MAX_CHAINED_GOALS = 5;

function nextAssignmentId(assignments) {
  const used = assignments
    .map(({ id }) => Number.parseInt(/^a(\d+)$/.exec(id)?.[1] ?? "", 10))
    .filter((number) => Number.isInteger(number));
  return `a${Math.max(0, ...used) + 1}`;
}

// 일을 끝낸 사람이 스스로 적어 둔 다음 할 일을 그 자리에서 새 지시로 붙인다.
// 다른 사람이 끝나기를 기다리지 않고 바로 다음 목표로 넘어가게 하기 위해서다.
export function chainNextGoal(workday, assignmentId, at = null) {
  const done = workday?.assignments.find(({ id }) => id === assignmentId);
  if (!done || done.status !== "done") return workday;

  const task = (done.nextStep ?? "").trim();
  if (task.length === 0) return workday;

  // 같은 지시에서 두 번 만들지 않는다.
  if (workday.assignments.some(({ parentId }) => parentId === assignmentId)) return workday;

  const chainIndex = (done.chainIndex ?? 0) + 1;
  if (chainIndex >= MAX_CHAINED_GOALS) return workday;

  return {
    ...workday,
    assignments: [...workday.assignments, {
      id: nextAssignmentId(workday.assignments),
      parentId: assignmentId,
      chainIndex,
      employeeId: done.employeeId,
      employeeName: done.employeeName,
      task,
      status: "todo",
      note: "",
      // 앞서 만든 것을 들고 넘어가야 처음부터 다시 만들지 않는다.
      deliverable: done.deliverable ?? "",
      nextStep: "",
      updatedAt: at,
    }],
  };
}

export function blockedAssignments(workday) {
  if (!workday) return [];
  return workday.assignments.filter(({ status }) => status === "blocked");
}

export function workdayProgress(workday) {
  const total = workday?.assignments.length ?? 0;
  const done = workday?.assignments.filter(({ status }) => status === "done").length ?? 0;
  return { done, total };
}

export function isWorkdaySettled(workday) {
  if (!workday || workday.assignments.length === 0) return false;
  return workday.assignments.every(({ status }) => status === "done");
}

export function applyProgress(workday, assignmentId, { status, note, at, deliverable = "", nextStep = "" }) {
  if (!isAssignmentStatus(status)) {
    throw new Error(`알 수 없는 업무 상태입니다: ${status ?? ""}`);
  }
  const target = workday.assignments.find(({ id }) => id === assignmentId);
  if (!target) return workday;

  const entry = {
    id: `${assignmentId}-${workday.log.length + 1}`,
    assignmentId,
    employeeId: target.employeeId,
    employeeName: target.employeeName,
    status,
    note,
    deliverable,
    at,
  };

  return {
    ...workday,
    assignments: workday.assignments.map((assignment) => (
      assignment.id === assignmentId
        // 산출물은 빈 값으로 덮어쓰지 않는다. 어제까지 만든 것이 남아야 이어서 만든다.
        ? {
          ...assignment,
          status,
          note,
          deliverable: deliverable || assignment.deliverable || "",
          nextStep: nextStep || assignment.nextStep || "",
          updatedAt: at,
        }
        : assignment
    )),
    log: [...workday.log, entry],
  };
}

// 자율 회의에서 결론이 나오면 막혀 있던 지시를 다시 진행 상태로 돌린다.
export function resolveBlocked(workday, decision, at) {
  const stuck = blockedAssignments(workday);
  if (stuck.length === 0) return workday;

  const note = typeof decision === "string" && decision.trim().length > 0
    ? decision.trim()
    : "회의에서 정리된 방향대로 다시 진행합니다.";

  return stuck.reduce(
    (current, assignment) => applyProgress(current, assignment.id, { status: "working", note, at }),
    workday,
  );
}

export function markMeetingHeld(workday, kind, at) {
  return {
    ...workday,
    meetings: [...workday.meetings, { kind, at }],
    wrapUpDone: kind === "wrap-up" ? true : workday.wrapUpDone,
  };
}

export function sanitizeWorkdays(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};

  return Object.fromEntries(
    Object.entries(raw)
      .filter(([, workday]) => (
        workday
        && typeof workday.dateKey === "string"
        && Array.isArray(workday.assignments)
        && workday.assignments.every((assignment) => (
          typeof assignment.id === "string"
          && typeof assignment.employeeId === "string"
          && isAssignmentStatus(assignment.status)
        ))
      ))
      .map(([key, workday]) => [key, {
        ...workday,
        log: Array.isArray(workday.log) ? workday.log : [],
        meetings: Array.isArray(workday.meetings) ? workday.meetings : [],
        wrapUpDone: workday.wrapUpDone === true,
      }]),
  );
}

// 직원이 지시받은 일을 실제로 해내고 산출물을 내놓게 한다.
export function buildAssignmentPrompt({
  employee,
  unitName,
  leaderTitle,
  leaderName,
  task,
  knowledge,
  priorNote,
  priorDeliverable = "",
  priorNextStep = "",
  companyBlock = "",
  directiveBlock = "",
  lessonBlock = "",
  skillBlock = "",
  answerBlock = "",
}) {
  const system = [
    `당신은 AI 회사 "${unitName}" 조직의 직원 "${employee.name}"입니다.`,
    `역할은 ${employee.role}입니다.`,
    `${leaderName} ${leaderTitle}이 지시한 일을 지금 직접 처리합니다.`,
    companyBlock,
    directiveBlock,
    lessonBlock,
    "",
    buildOwnershipRules(employee.role),
    "",
    buildDeliverableRules(employee.role),
    "",
    "존댓말로 쓰고, 아래 네 칸 형식을 그대로 지키세요.",
    "",
    "[상태] 완료 | 진행중 | 막힘 중 하나",
    "[산출물] 오늘 실제로 만든 결과물 자체",
    "[내용] 어디부터 확인했고, 그 산출물에서 무엇을 어떻게 결정했는지. 막혔다면 무엇이 없어서 막혔는지",
    "[다음 할 일] 시키지 않아도 바로 이어서 할 일 하나. 목적에 다가가는 다음 수여야 합니다",
    "이 칸에 적은 일은 곧바로 새 지시가 되어 이어집니다. 다른 사람을 기다리지 않고 혼자 시작할 수 있는 일로 적으세요.",
    "[질문] 사장이 정해 주지 않으면 도저히 진행할 수 없을 때만 씁니다. 없으면 이 칸을 비우세요",
    "",
    "질문은 함부로 올리지 마세요. 스스로 판단할 수 있는 것은 판단하고, 자료로 확인할 수 있는 것은 도구로 확인하세요.",
    "사장만 정할 수 있는 것(방향, 우선순위, 돈 쓰는 결정, 외부 약속)일 때만 올립니다.",
    "질문을 올리면 그 일은 답이 올 때까지 멈춥니다.",
  ].filter(Boolean).join("\n");

  const prompt = [
    directiveBlock,
    answerBlock,
    `조직: ${unitName}`,
    `내가 맡은 일: ${task}`,
    priorDeliverable ? `지금까지 내가 만든 것:\n${priorDeliverable}\n이것을 이어서 발전시키세요. 처음부터 다시 만들지 마세요.` : "",
    priorNextStep ? `내가 스스로 정해 둔 다음 할 일:\n${priorNextStep}\n여기서 이어서 시작하세요.` : "",
    priorNote ? `지난 진행 메모:\n${priorNote}` : "",
    knowledge ? `팀 저장소 자료:\n${knowledge}\n이 자료에 있는 이름과 값을 그대로 쓰세요. 없는 것을 지어내지 마세요.` : "",
    skillBlock,
    "\n위 형식대로 오늘 만든 산출물을 내놓으세요. 사장 지시사항이 있다면 그것부터 반영하세요.",
  ].filter(Boolean).join("\n");

  return { system, prompt };
}

const STATUS_WORDS = Object.freeze([
  { status: "blocked", pattern: /막힘|막혔|블로|보류|중단/ },
  { status: "done", pattern: /완료|끝냈|마무리|done/i },
  { status: "working", pattern: /진행|작업\s*중|계속/ },
]);

export function parseProgress(content) {
  const text = typeof content === "string" ? content.trim() : "";
  if (text.length === 0) {
    throw new Error("진행 보고가 비어 있습니다.");
  }

  const statusMatch = text.match(/\[\s*상태\s*\]\s*(.+)/);
  const noteMatch = text.match(/\[\s*내용\s*\]\s*([\s\S]+?)(?=\n\[\s*(?:다음|질문))/)
    ?? text.match(/\[\s*내용\s*\]\s*([\s\S]+)/);
  const nextMatch = text.match(/\[\s*다음(?:\s*할\s*일)?\s*\]\s*([\s\S]+?)(?=\n\[\s*질문)/)
    ?? text.match(/\[\s*다음(?:\s*할\s*일)?\s*\]\s*([\s\S]+)/);
  const questionMatch = text.match(/\[\s*질문\s*\]\s*([\s\S]+?)(?=\n\[\s*(?:상태|산출물|내용|다음))/)
    ?? text.match(/\[\s*질문\s*\]\s*([\s\S]+)/);

  const statusLine = statusMatch ? statusMatch[1] : text;
  const found = STATUS_WORDS.find(({ pattern }) => pattern.test(statusLine));

  const note = (noteMatch ? noteMatch[1] : text)
    .replace(/\[\s*상태\s*\][^\n]*/g, "")
    .replace(/\[\s*산출물\s*\][\s\S]*/g, "")
    .replace(/\[\s*질문\s*\][\s\S]*/g, "")
    .trim();

  // 빈 칸으로 두라고 했을 때 모델이 흔히 쓰는 표현들을 걸러 낸다.
  const rawQuestion = questionMatch ? questionMatch[1].trim() : "";
  const question = isEmptyQuestion(rawQuestion) ? "" : rawQuestion;

  const deliverable = splitDeliverable(text);
  // 산출물이 비면 완료로 치지 않는다. 말뿐인 보고를 완료로 세지 않기 위해서다.
  const status = found?.status ?? "working";

  return {
    status: status === "done" && !hasRealDeliverable(deliverable) ? "working" : status,
    note: note.length > 0 ? note : text,
    deliverable,
    nextStep: nextMatch ? nextMatch[1].trim() : "",
    question,
  };
}
