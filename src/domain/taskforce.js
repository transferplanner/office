// 부서를 가로질러 사람을 묶는 합동 작업반.
// 사장이 직접 고른 사람만 일하고, 회의도 그 사람들끼리만 한다.

export const TASKFORCE_LIMIT = 20;
export const TASKFORCE_REPORT_LIMIT = 30;

export function createTaskforce({ id, name, memberIds, instruction, createdAt }) {
  const title = typeof name === "string" ? name.trim() : "";
  if (title.length === 0) {
    throw new Error("작업반 이름을 입력해 주세요.");
  }
  const members = [...new Set(Array.isArray(memberIds) ? memberIds.filter(Boolean) : [])];
  if (members.length < 2) {
    throw new Error("작업반에는 두 명 이상을 넣어야 합니다.");
  }

  return {
    id,
    name: title,
    memberIds: members,
    instruction: typeof instruction === "string" ? instruction : "",
    reports: [],
    meetingCount: 0,
    createdAt: createdAt ?? null,
  };
}

export function addTaskforce(entries, taskforce) {
  return [taskforce, ...entries.filter(({ id }) => id !== taskforce.id)].slice(0, TASKFORCE_LIMIT);
}

export function removeTaskforce(entries, taskforceId) {
  return entries.filter(({ id }) => id !== taskforceId);
}

export function updateTaskforce(entries, taskforceId, patch) {
  return entries.map((entry) => (entry.id === taskforceId ? { ...entry, ...patch } : entry));
}

export function addTaskforceReport(entries, taskforceId, report) {
  return entries.map((entry) => (entry.id === taskforceId
    ? { ...entry, reports: [report, ...entry.reports].slice(0, TASKFORCE_REPORT_LIMIT) }
    : entry));
}

// 해고되거나 사라진 직원은 자동으로 빠진다.
export function pruneTaskforces(entries, employees) {
  const alive = new Set(employees.map(({ id }) => id));
  return entries
    .map((entry) => ({ ...entry, memberIds: entry.memberIds.filter((id) => alive.has(id)) }))
    .filter((entry) => entry.memberIds.length >= 2);
}

export function taskforceMembers(taskforce, employees) {
  return taskforce.memberIds
    .map((id) => employees.find((employee) => employee.id === id))
    .filter(Boolean);
}

// 아직 자기 관점을 안 낸 사람.
export function pendingMembers(taskforce, employees) {
  const reported = new Set(taskforce.reports.map(({ employeeId }) => employeeId));
  return taskforceMembers(taskforce, employees).filter(({ id }) => !reported.has(id));
}

export function isTaskforceReady(taskforce, employees) {
  return taskforce.memberIds.length >= 2 && pendingMembers(taskforce, employees).length === 0;
}

export function sanitizeTaskforces(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => (
      entry
      && typeof entry.id === "string"
      && typeof entry.name === "string"
      && entry.name.trim().length > 0
      && Array.isArray(entry.memberIds)
    ))
    .map((entry) => ({
      ...entry,
      memberIds: [...new Set(entry.memberIds.filter((id) => typeof id === "string"))],
      instruction: typeof entry.instruction === "string" ? entry.instruction : "",
      reports: Array.isArray(entry.reports) ? entry.reports : [],
      meetingCount: Number.isSafeInteger(entry.meetingCount) ? entry.meetingCount : 0,
    }))
    .slice(0, TASKFORCE_LIMIT);
}

// 같은 지시를 여럿이 받으면 다 같은 소리를 한다. 자기 자리에서만 답하게 못박는다.
export function buildTaskforcePrompt({
  employee,
  taskforceName,
  instruction,
  departmentName,
  otherReports = [],
  knowledge,
  companyBlock = "",
  directiveBlock = "",
  lessonBlock = "",
  skillBlock = "",
  deliverableRules = "",
  ownershipRules = "",
}) {
  const trimmed = typeof instruction === "string" ? instruction.trim() : "";
  if (trimmed.length === 0) {
    throw new Error("작업반 지시가 비어 있습니다.");
  }

  const system = [
    `당신은 AI 회사 직원 "${employee.name}"입니다.`,
    `역할은 ${employee.role}${departmentName ? `, 소속은 ${departmentName}` : ""}입니다.`,
    `여러 부서가 함께 붙은 "${taskforceName}" 작업반에 들어와 있습니다.`,
    companyBlock,
    directiveBlock,
    lessonBlock,
    "",
    "[작업반에서 지킬 것]",
    "- 같은 지시를 다른 부서 사람들도 받았습니다. 당신은 당신 자리에서만 답하세요.",
    "- 다른 부서가 볼 것을 대신 보지 마세요. 당신 직무로 확인할 수 있는 것만 근거로 씁니다.",
    "- 이미 나온 다른 사람 답과 겹치면, 겹치는 부분은 넘기고 아직 아무도 안 본 각도를 잡으세요.",
    "",
    ownershipRules,
    "",
    deliverableRules,
    "",
    skillBlock,
    "",
    "존댓말로 쓰고, 아래 세 칸 형식을 그대로 지키세요.",
    "",
    "[관점] 내 자리에서 이 문제가 어떻게 보이는지 한 줄",
    "[산출물] 그 관점을 뒷받침하는 결과물 자체",
    "[내용] 무엇을 근거로 그렇게 봤는지. 확인 못 한 것은 확인 방법을 적습니다",
  ].filter(Boolean).join("\n");

  const prompt = [
    directiveBlock,
    `작업반: ${taskforceName}`,
    `사장 지시:\n${trimmed}`,
    otherReports.length > 0
      ? [
        "",
        "이미 나온 다른 사람들의 관점:",
        ...otherReports.map(({ employeeName, viewpoint, deliverable }) => (
          `- ${employeeName}: ${viewpoint || (deliverable ?? "").slice(0, 120)}`
        )),
        "여기서 안 나온 각도를 잡으세요. 같은 말을 되풀이하면 안 됩니다.",
      ].join("\n")
      : "",
    knowledge ? `\n팀 저장소 자료:\n${knowledge}` : "",
    "\n위 형식대로 당신 자리에서 본 것을 내놓으세요.",
  ].filter(Boolean).join("\n");

  return { system, prompt };
}

export function parseTaskforceReport(content) {
  const text = typeof content === "string" ? content.trim() : "";
  if (text.length === 0) {
    throw new Error("작업반 보고가 비어 있습니다.");
  }

  const pick = (label, stopLabels) => {
    const stop = stopLabels.map((entry) => `\\[\\s*${entry}\\s*\\]`).join("|");
    const matched = text.match(new RegExp(`\\[\\s*${label}\\s*\\]\\s*([\\s\\S]+?)(?=\\n(?:${stop})|$)`));
    return matched ? matched[1].trim() : "";
  };

  const viewpoint = pick("관점", ["산출물", "내용"]);
  const deliverable = pick("산출물", ["관점", "내용"]);
  const note = pick("내용", ["관점", "산출물"]);

  return {
    viewpoint,
    deliverable,
    note: note || (viewpoint ? "" : text),
  };
}

// 작업반 회의 안건. 각자 낸 관점을 그대로 올려 놓고 시작한다.
export function buildTaskforceMeeting(taskforce) {
  if (taskforce.reports.length === 0) {
    throw new Error("아직 올라온 관점이 없습니다.");
  }

  return {
    title: `${taskforce.name} · 합동 회의`,
    agenda: [
      taskforce.instruction.trim(),
      "",
      "각자 낸 관점:",
      ...taskforce.reports
        .slice()
        .reverse()
        .map(({ employeeName, viewpoint, note }) => `- ${employeeName}: ${viewpoint || note}`),
      "",
      "이 관점들이 서로 맞는지, 어긋나면 무엇이 맞는지 정하세요.",
    ].join("\n"),
    phase: "합동 회의",
    taskforceId: taskforce.id,
  };
}
