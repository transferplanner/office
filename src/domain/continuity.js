// 어제까지 만든 것과 이미 정해진 것을 다음 작업의 입력으로 넘긴다.
// 이것이 없으면 매번 백지에서 시작해 추상적인 말만 나온다.

export const CONTINUITY_ITEM_LIMIT = 6;
export const CONTINUITY_CHAR_LIMIT = 700;

function clip(text, limit = CONTINUITY_CHAR_LIMIT) {
  const body = String(text ?? "").trim();
  return body.length > limit ? `${body.slice(0, limit)}...` : body;
}

// 조직이 지금까지 만들어 둔 산출물 목록.
export function collectDeliverables(workday) {
  if (!workday) return "";

  const made = workday.assignments
    .filter(({ deliverable }) => typeof deliverable === "string" && deliverable.trim().length > 0)
    .slice(0, CONTINUITY_ITEM_LIMIT);
  if (made.length === 0) return "";

  return made
    .map(({ employeeName, task, deliverable }) => `- ${employeeName} / ${task}\n${clip(deliverable)}`)
    .join("\n\n");
}

// 이 조직에서 이미 내려진 회의 결정.
export function collectDecisions(archiveEntries, { teamId = null, subTeamId = null } = {}) {
  const entries = Array.isArray(archiveEntries) ? archiveEntries : [];

  return entries
    .filter((entry) => {
      if (typeof entry?.decision !== "string" || entry.decision.trim().length === 0) return false;
      if (teamId && entry.teamId !== teamId) return false;
      if (subTeamId && entry.subTeamId !== subTeamId) return false;
      return true;
    })
    .slice(0, CONTINUITY_ITEM_LIMIT)
    .map((entry) => `- ${entry.title}: ${clip(entry.decision, 200)}`)
    .join("\n");
}
