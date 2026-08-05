import { ABSTRACTION_BAN } from "./deliverable.js";

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidDailyTime(value) {
  return typeof value === "string" && TIME_PATTERN.test(value);
}

export function toDateKey(date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// 오늘 그 시각이 지났고 아직 안 돌았으면 실행 대상이다.
export function isBriefingDue(schedule, now = new Date()) {
  if (!schedule || !isValidDailyTime(schedule.time)) return false;

  const [hour, minute] = schedule.time.split(":").map(Number);
  const dueAt = new Date(now);
  dueAt.setHours(hour, minute, 0, 0);
  if (now < dueAt) return false;

  return schedule.lastRunDate !== toDateKey(now);
}

export function formatBriefingTime(time) {
  if (!isValidDailyTime(time)) return "";
  const [hour, minute] = time.split(":").map(Number);
  const period = hour < 12 ? "오전" : "오후";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${period} ${display}:${`${minute}`.padStart(2, "0")}`;
}

export function sanitizeBriefingSchedules(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};

  return Object.fromEntries(
    Object.entries(raw)
      .filter(([, schedule]) => schedule && isValidDailyTime(schedule.time))
      .map(([key, schedule]) => [key, {
        time: schedule.time,
        lastRunDate: typeof schedule.lastRunDate === "string" ? schedule.lastRunDate : null,
      }]),
  );
}

export function briefingKey(teamId, subTeamId) {
  return `${teamId}::${subTeamId ?? ""}`;
}

// 팀장이 회고하고 오늘 계획을 세우도록 지시하는 프롬프트를 만든다.
export function buildBriefingPrompt({
  leader,
  unitName,
  title,
  members,
  knowledge,
  previousPlan,
  revisionNote,
  dateLabel,
  companyBlock = "",
  directiveBlock = "",
  lessonBlock = "",
  lastDeliverables = "",
  lastDecisions = "",
}) {
  const system = [
    `당신은 AI 회사의 "${unitName}" 조직을 이끄는 ${title} "${leader.name}"입니다.`,
    `역할은 ${leader.role}입니다.`,
    "매일 정해진 시각에 팀 상태를 점검하고 그날 할 일을 계획합니다.",
    companyBlock,
    directiveBlock,
    lessonBlock,
    "",
    ABSTRACTION_BAN,
    "",
    "존댓말로 쓰고, 아래 네 항목을 이 순서와 형식 그대로 출력하세요.",
    "",
    "[지난 결과]",
    "- 어제까지 팀이 실제로 만들어 낸 것을 이름을 붙여 적습니다. 만든 것이 없으면 없다고 적습니다.",
    "",
    "[문제점]",
    "- 무엇이 어떤 조건에서 막혔는지 상황을 적습니다. \"소통 부족\", \"일정 지연\" 같은 뭉뚱그린 말은 쓰지 않습니다.",
    "",
    "[해결방안]",
    "- 각 문제마다 누가 무엇을 바꾸면 풀리는지 한 줄씩 적습니다.",
    "",
    "[오늘 계획]",
    "- 팀원 이름: 오늘 만들어 낼 결과물 (팀원 수만큼 한 줄씩)",
    "  결과물 이름을 확정해서 적습니다. \"검토\", \"정리\", \"논의\"로 끝나는 일은 계획이 아닙니다.",
    "  각 줄은 하루 안에 끝낼 수 있는 크기여야 합니다.",
  ].filter(Boolean).join("\n");

  const memberLines = members.length > 0
    ? members.map((member) => `- ${member.name} (${member.role})`).join("\n")
    : "- (배정된 팀원 없음)";

  const prompt = [
    directiveBlock,
    lastDeliverables ? `팀이 어제까지 실제로 만든 것:\n${lastDeliverables}\n[지난 결과]는 이 내용을 근거로 쓰고, [오늘 계획]은 여기서 이어지게 세우세요.` : "",
    lastDecisions ? `최근 회의에서 정해진 것:\n${lastDecisions}\n이미 정해진 것을 다시 논의하게 만들지 마세요.` : "",
    `날짜: ${dateLabel}`,
    `조직: ${unitName}`,
    "팀원 명단:",
    memberLines,
    previousPlan ? `\n어제 계획:\n${previousPlan}` : "",
    knowledge ? `\n팀 저장소 자료:\n${knowledge}` : "",
    revisionNote ? `\n대표의 수정 요청:\n${revisionNote}\n이 요청을 반드시 반영해 다시 작성하세요.` : "",
    "\n위 정보를 바탕으로 네 항목을 작성하세요.",
  ].filter(Boolean).join("\n");

  return { system, prompt };
}

// 생성된 글을 네 항목으로 나눈다.
export const BRIEFING_SECTIONS = Object.freeze([
  { key: "results", label: "지난 결과" },
  { key: "problems", label: "문제점" },
  { key: "solutions", label: "해결방안" },
  { key: "plan", label: "오늘 계획" },
]);

export function splitBriefing(content) {
  const text = typeof content === "string" ? content.trim() : "";
  if (text.length === 0) {
    throw new Error("보고 내용이 비어 있습니다.");
  }

  const marks = BRIEFING_SECTIONS
    .map((section) => ({
      ...section,
      index: text.search(new RegExp(`\\[\\s*${section.label}\\s*\\]`)),
    }))
    .filter(({ index }) => index >= 0)
    .sort((a, b) => a.index - b.index);

  if (marks.length === 0) {
    return { results: text, problems: "", solutions: "", plan: "" };
  }

  const parsed = { results: "", problems: "", solutions: "", plan: "" };
  marks.forEach((mark, order) => {
    const end = order + 1 < marks.length ? marks[order + 1].index : text.length;
    parsed[mark.key] = text.slice(mark.index, end)
      .replace(new RegExp(`\\[\\s*${mark.label}\\s*\\]`), "")
      .trim();
  });
  return parsed;
}

export const BRIEFING_STATUS = Object.freeze({
  pending: "승인 대기",
  approved: "승인됨",
  revision: "부분 수정 요청",
  rejected: "거절됨",
});

export function isApprovalStatus(status) {
  return Object.keys(BRIEFING_STATUS).includes(status);
}
