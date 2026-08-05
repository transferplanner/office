// 해고 기록. 사유는 사장이 직접 쓰고, 남은 직원들의 기억이 되어 같은 실수를 막는다.

export const DISMISSAL_LESSON_LIMIT = 5;

export function createDismissal({ id, employeeId, name, role, reason, firedAt }) {
  const trimmed = typeof reason === "string" ? reason.trim() : "";
  if (trimmed.length === 0) {
    throw new Error("해고 사유를 입력해 주세요.");
  }
  if (!employeeId || !name) {
    throw new Error("해고할 직원 정보가 없습니다.");
  }
  return {
    id,
    employeeId,
    name,
    role: role ?? "",
    reason: trimmed,
    firedAt: firedAt ?? null,
  };
}

export function sanitizeDismissals(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((entry) => (
    entry
    && typeof entry.id === "string"
    && typeof entry.employeeId === "string"
    && typeof entry.name === "string"
    && typeof entry.reason === "string"
    && entry.reason.trim().length > 0
  ));
}

export function dismissedEmployeeIds(dismissals) {
  return dismissals.map(({ employeeId }) => employeeId);
}

// 남은 직원들의 프롬프트에 들어가는 교훈 블록. 최근 사례 위주로 넣는다.
export function formatLessonBlock(dismissals) {
  if (!Array.isArray(dismissals) || dismissals.length === 0) return "";
  const recent = dismissals.slice(0, DISMISSAL_LESSON_LIMIT);
  return [
    "[해고 사례 - 반드시 기억할 것]",
    "다음 직원들은 아래 사유로 해고되었습니다. 같은 실수를 반복하면 안 됩니다.",
    ...recent.map(({ name, role, reason }) => `- ${name}${role ? ` (${role})` : ""}: ${reason}`),
  ].join("\n");
}

function scrubSubTeams(subTeams, employeeId) {
  return (subTeams ?? []).map((node) => ({
    ...node,
    leaderId: node.leaderId === employeeId ? null : node.leaderId ?? null,
    memberIds: (node.memberIds ?? []).filter((id) => id !== employeeId),
    children: scrubSubTeams(node.children, employeeId),
  }));
}

// 직원을 회사에서 완전히 지운다. 부서 배치, 팀, 세부 팀, 팀장 자리 전부.
export function removeEmployeeFromState(state, employeeId) {
  const { [employeeId]: removed, ...departmentAssignments } = state.departmentAssignments;
  return {
    ...state,
    employees: state.employees.filter(({ id }) => id !== employeeId),
    departmentAssignments,
    projectTeams: state.projectTeams.map((team) => ({
      ...team,
      leaderId: team.leaderId === employeeId ? null : team.leaderId ?? null,
      memberIds: team.memberIds.filter((id) => id !== employeeId),
      subTeams: scrubSubTeams(team.subTeams, employeeId),
    })),
    selectedEmployeeId: state.selectedEmployeeId === employeeId ? null : state.selectedEmployeeId,
  };
}
