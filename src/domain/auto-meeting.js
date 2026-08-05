// 승인된 계획을 진행하다 막히거나 하루를 마무리할 때, 직원들이 스스로 여는 회의를 준비한다.

const MAX_AGENDA_ITEMS = 5;

function taskLine(assignment) {
  const detail = assignment.note ? ` (${assignment.note})` : "";
  return `- ${assignment.employeeName}: ${assignment.task}${detail}`;
}

export function buildBlockedMeeting(workday, blocked, directiveBlock = "") {
  if (!Array.isArray(blocked) || blocked.length === 0) {
    throw new Error("막힌 업무가 없습니다.");
  }

  return {
    title: `${workday.unitName} · 막힌 업무 논의`,
    agenda: [
      directiveBlock,
      "오늘 지시받은 업무 중 다음 항목이 막혔습니다. 원인을 짚고 진행 방향을 정합니다.",
      ...blocked.slice(0, MAX_AGENDA_ITEMS).map(taskLine),
    ].filter(Boolean).join("\n"),
    phase: "자율 회의",
    teamId: workday.teamId,
    subTeamId: workday.subTeamId,
  };
}

export function buildWrapUpMeeting(workday, directiveBlock = "") {
  return {
    title: `${workday.unitName} · 하루 마무리 회의`,
    agenda: [
      directiveBlock,
      "오늘 지시받은 업무를 모두 끝냈습니다. 결과를 공유하고 내일 이어갈 지점을 정합니다.",
      ...workday.assignments.slice(0, MAX_AGENDA_ITEMS).map(taskLine),
    ].filter(Boolean).join("\n"),
    phase: "자율 회의",
    teamId: workday.teamId,
    subTeamId: workday.subTeamId,
  };
}

// 자동 회의는 사용자가 버튼을 누르지 않아도 다음 발언으로 넘어가야 한다.
export function shouldAdvanceAutoMeeting(meeting) {
  if (!meeting?.auto || meeting.status !== "running") return false;
  const turn = meeting.visibleTurns.at(-1);
  return Boolean(turn) && turn.pending !== true && turn.live === true;
}

export function isAutoMeetingFinished(meeting) {
  if (!meeting?.auto || meeting.status !== "completed") return false;
  if (meeting.visibleTurns.length < meeting.turns.length) return false;
  return !meeting.turns.some((turn) => turn.pending);
}

export function autoMeetingDecision(meeting) {
  const decision = [...(meeting?.turns ?? [])]
    .reverse()
    .find((turn) => turn.stance === "decision" && typeof turn.content === "string");
  return decision?.content?.trim() ?? "";
}
