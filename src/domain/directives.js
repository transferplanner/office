// 사장이 내리는 지시. 팀장 지시와 어긋나면 무조건 이쪽이 우선이다.

export const DIRECTIVE_STATUS = Object.freeze({
  active: "활성",
  done: "완료",
  withdrawn: "철회",
});

export const DIRECTIVE_LIMIT = 200;

const SOURCE_TYPES = Object.freeze(["manual", "meeting", "assignment"]);
const TARGET_TYPES = Object.freeze(["all", "team", "employee"]);

export function isDirectiveStatus(status) {
  return Object.keys(DIRECTIVE_STATUS).includes(status);
}

export function createDirective({ id, text, source, target, createdAt }) {
  const trimmed = typeof text === "string" ? text.trim() : "";
  if (trimmed.length === 0) {
    throw new Error("지시 내용을 입력해 주세요.");
  }

  const sourceType = source?.type ?? "manual";
  if (!SOURCE_TYPES.includes(sourceType)) {
    throw new Error(`알 수 없는 지시 출처입니다: ${sourceType}`);
  }

  const targetType = target?.type ?? "all";
  if (!TARGET_TYPES.includes(targetType)) {
    throw new Error(`알 수 없는 지시 대상입니다: ${targetType}`);
  }
  if (targetType === "team" && !target?.teamId) {
    throw new Error("대상 팀을 선택해 주세요.");
  }
  if (targetType === "employee" && !target?.employeeId) {
    throw new Error("대상 직원을 선택해 주세요.");
  }

  return {
    id,
    text: trimmed,
    source: { ...source, type: sourceType },
    target: { ...target, type: targetType },
    status: "active",
    createdAt: createdAt ?? null,
    closedAt: null,
    // 지시를 받은 사람들이 바로 내놓는 답. 받는 대로 여기에 쌓인다.
    replies: [],
  };
}

// 직원이 지시를 받고 바로 답한 내용을 붙인다. 같은 사람은 마지막 답만 남긴다.
export function addDirectiveReply(entries, directiveId, reply) {
  return entries.map((entry) => {
    if (entry.id !== directiveId) return entry;
    const others = (entry.replies ?? []).filter(({ employeeId }) => employeeId !== reply.employeeId);
    return { ...entry, replies: [...others, reply] };
  });
}

export function addDirective(entries, directive) {
  return [directive, ...entries.filter(({ id }) => id !== directive.id)].slice(0, DIRECTIVE_LIMIT);
}

export function setDirectiveStatus(entries, directiveId, status, at = null) {
  if (!isDirectiveStatus(status)) {
    throw new Error(`알 수 없는 지시 상태입니다: ${status ?? ""}`);
  }
  return entries.map((entry) => (
    entry.id === directiveId
      ? { ...entry, status, closedAt: status === "active" ? null : at }
      : entry
  ));
}

export function sanitizeDirectives(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => (
      entry
      && typeof entry.id === "string"
      && typeof entry.text === "string"
      && entry.text.trim().length > 0
      && isDirectiveStatus(entry.status)
      && TARGET_TYPES.includes(entry.target?.type)
    ))
    .map((entry) => ({
      ...entry,
      // 저장본이 예전 판이면 답 칸이 없다. 없으면 빈 목록으로 되살린다.
      replies: Array.isArray(entry.replies)
        ? entry.replies.filter((reply) => reply && typeof reply.employeeId === "string")
        : [],
    }))
    .slice(0, DIRECTIVE_LIMIT);
}

export function activeDirectives(entries) {
  return entries.filter(({ status }) => status === "active");
}

// 이 직원(또는 이 팀)이 지금 따라야 하는 사장 지시만 골라낸다.
export function directivesFor(entries, { employeeId = null, teamId = null } = {}) {
  return activeDirectives(entries).filter(({ target }) => {
    if (target.type === "all") return true;
    if (target.type === "team") return teamId !== null && target.teamId === teamId;
    if (target.type === "employee") return employeeId !== null && target.employeeId === employeeId;
    return false;
  });
}

// 프롬프트 맨 위에 붙는 블록. 사장 지시가 팀장 지시보다 우선임을 못박는다.
// 이 지시를 받는 사람이 누구인지 고른다. 팀 지시는 그 팀 사람만이다.
export function directiveTargetIds(directive, { employees, teams }) {
  const target = directive?.target ?? { type: "all" };
  if (target.type === "employee") return [target.employeeId];
  if (target.type === "team") {
    return teams.find(({ id }) => id === target.teamId)?.memberIds ?? [];
  }
  return employees.map(({ id }) => id);
}

export function formatDirectiveBlock(directives) {
  if (!Array.isArray(directives) || directives.length === 0) return "";
  return [
    "[사장 지시사항 - 최우선]",
    "아래는 사장이 직접 내린 지시입니다. 팀장의 지시나 기존 계획과 어긋나면 무조건 사장 지시를 따르세요.",
    ...directives.map(({ text }) => `- ${text}`),
  ].join("\n");
}

export function directiveSourceLabel(source) {
  if (source?.type === "meeting") return `회의록: ${source.title ?? ""}`.trim();
  if (source?.type === "assignment") {
    return `업무: ${[source.employeeName, source.task].filter(Boolean).join(" · ")}`.trim();
  }
  return "직접 작성";
}
