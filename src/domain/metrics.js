function nonNegativeNumber(value) {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function requireNonNegativeRecord(record, keys, label) {
  if (!record || keys.some((key) => !Number.isFinite(record[key]) || record[key] < 0)) {
    throw new Error(`올바른 ${label} 값이 필요합니다.`);
  }
}

export function countActiveWork(projectTeams) {
  const teams = (Array.isArray(projectTeams) ? projectTeams : []).filter((team) => {
    const status = typeof team?.status === "string" ? team.status.trim() : "";
    return !["완료", "취소", "취소됨"].includes(status);
  });
  const byStatus = teams.reduce((counts, team) => {
    const status = typeof team?.status === "string" && team.status.trim()
      ? team.status.trim()
      : "미분류";
    return { ...counts, [status]: (counts[status] ?? 0) + 1 };
  }, {});
  return { total: teams.length, byStatus };
}

export function normalizeUsage(providerId, rawUsage) {
  const raw = rawUsage && typeof rawUsage === "object" ? rawUsage : {};
  let inputTokens;
  let outputTokens;
  let cachedInputTokens;
  let cacheCreationInputTokens = 0;
  let cacheCreation5mInputTokens = 0;
  let cacheCreation1hInputTokens = 0;
  let cacheReadInputTokens = 0;
  let reportedTotal;

  if (providerId === "openai") {
    inputTokens = nonNegativeNumber(raw.prompt_tokens ?? raw.input_tokens);
    outputTokens = nonNegativeNumber(raw.completion_tokens ?? raw.output_tokens);
    cachedInputTokens = nonNegativeNumber(
      raw.prompt_tokens_details?.cached_tokens ?? raw.input_tokens_details?.cached_tokens,
    );
    reportedTotal = nonNegativeNumber(raw.total_tokens);
  } else if (providerId === "anthropic") {
    const directInput = nonNegativeNumber(raw.input_tokens);
    const cacheCreation = nonNegativeNumber(raw.cache_creation_input_tokens);
    cacheCreation5mInputTokens = nonNegativeNumber(
      raw.cache_creation?.ephemeral_5m_input_tokens,
    );
    cacheCreation1hInputTokens = nonNegativeNumber(
      raw.cache_creation?.ephemeral_1h_input_tokens,
    );
    const detailedCacheCreation = cacheCreation5mInputTokens + cacheCreation1hInputTokens;
    const resolvedCacheCreation = cacheCreation || detailedCacheCreation;
    const cacheRead = nonNegativeNumber(raw.cache_read_input_tokens);
    inputTokens = directInput + resolvedCacheCreation + cacheRead;
    outputTokens = nonNegativeNumber(raw.output_tokens);
    cachedInputTokens = resolvedCacheCreation + cacheRead;
    cacheCreationInputTokens = resolvedCacheCreation;
    cacheReadInputTokens = cacheRead;
    reportedTotal = 0;
  } else if (providerId === "google") {
    inputTokens = nonNegativeNumber(raw.promptTokenCount);
    outputTokens = nonNegativeNumber(raw.candidatesTokenCount)
      + nonNegativeNumber(raw.thoughtsTokenCount);
    cachedInputTokens = nonNegativeNumber(raw.cachedContentTokenCount);
    reportedTotal = nonNegativeNumber(raw.totalTokenCount);
  } else {
    throw new Error(`사용량 정규화를 지원하지 않는 제공자입니다: ${providerId}`);
  }

  return {
    inputTokens,
    outputTokens,
    cachedInputTokens,
    cacheCreationInputTokens,
    cacheCreation5mInputTokens,
    cacheCreation1hInputTokens,
    cacheReadInputTokens,
    totalTokens: reportedTotal || inputTokens + outputTokens,
  };
}

export function calculateUsageCost(usage, pricing, usdKrwRate) {
  requireNonNegativeRecord(
    usage,
    ["inputTokens", "outputTokens", "cachedInputTokens", "totalTokens"],
    "사용량",
  );
  requireNonNegativeRecord(
    pricing,
    ["inputPerMillionUsd", "outputPerMillionUsd", "cachedInputPerMillionUsd"],
    "단가",
  );
  if (usdKrwRate !== null && (!Number.isFinite(usdKrwRate) || usdKrwRate <= 0)) {
    throw new Error("올바른 환율 값이 필요합니다.");
  }

  const cacheCreationTokens = Math.min(
    usage.inputTokens,
    nonNegativeNumber(usage.cacheCreationInputTokens),
  );
  const cacheCreation5mTokens = Math.min(
    cacheCreationTokens,
    nonNegativeNumber(usage.cacheCreation5mInputTokens),
  );
  const cacheCreation1hTokens = Math.min(
    cacheCreationTokens - cacheCreation5mTokens,
    nonNegativeNumber(usage.cacheCreation1hInputTokens),
  );
  const cacheCreationDefaultTokens = cacheCreationTokens
    - cacheCreation5mTokens
    - cacheCreation1hTokens;
  const cacheReadTokens = Math.min(
    usage.inputTokens - cacheCreationTokens,
    nonNegativeNumber(usage.cacheReadInputTokens),
  );
  const genericCachedTokens = Math.min(
    usage.inputTokens - cacheCreationTokens - cacheReadTokens,
    Math.max(0, usage.cachedInputTokens - cacheCreationTokens - cacheReadTokens),
  );
  const uncachedTokens = usage.inputTokens
    - cacheCreationTokens
    - cacheReadTokens
    - genericCachedTokens;
  const costUsd = (
    (uncachedTokens * pricing.inputPerMillionUsd)
    + (genericCachedTokens * pricing.cachedInputPerMillionUsd)
    + ((cacheCreationDefaultTokens + cacheCreation5mTokens) * pricing.inputPerMillionUsd * 1.25)
    + (cacheCreation1hTokens * pricing.inputPerMillionUsd * 2)
    + (cacheReadTokens * pricing.cachedInputPerMillionUsd)
    + (usage.outputTokens * pricing.outputPerMillionUsd)
  ) / 1_000_000;
  return { costUsd, costKrw: usdKrwRate === null ? null : costUsd * usdKrwRate };
}

const ASSIGNMENT_LABELS = Object.freeze({
  todo: "대기",
  working: "진행 중",
  blocked: "막힘",
  done: "완료",
});

// 오늘 직원들이 받은 지시를 상태별로 센다.
// 예전에는 프로젝트 팀 개수를 셌는데, 팀 수는 잘 안 바뀌어서 화면이 늘 같은 숫자였다.
export function countAssignments(workdays) {
  const entries = workdays && typeof workdays === "object" ? Object.values(workdays) : [];
  const all = entries.flatMap((workday) => (
    Array.isArray(workday?.assignments) ? workday.assignments : []
  ));

  const byStatus = all.reduce((counts, assignment) => {
    const label = ASSIGNMENT_LABELS[assignment?.status] ?? "미분류";
    return { ...counts, [label]: (counts[label] ?? 0) + 1 };
  }, {});

  return {
    total: all.length,
    // 아직 손대야 할 것. 완료를 뺀 나머지다.
    open: all.filter(({ status }) => status !== "done").length,
    byStatus,
  };
}

// 왼쪽 아래에 걸리는 한 줄. 지금 회사가 어떤 상태인지 그대로 보여 준다.
export function systemStatus({ errors = [], employeeCount = 0, runningCount = 0 } = {}) {
  const real = (Array.isArray(errors) ? errors : []).filter(
    (message) => typeof message === "string" && message.trim().length > 0,
  );

  if (real.length > 0) {
    return { label: `오류 ${real.length}건`, detail: real[0], tone: "error" };
  }
  if (runningCount > 0) {
    return { label: "작업 중", detail: `${runningCount}명 작업 중`, tone: "busy" };
  }
  return { label: "시스템 정상", detail: `${employeeCount}명 연결됨`, tone: "ok" };
}

export function createDashboardMetrics({
  employees,
  workdays,
  runningIds,
  todayUsage,
  budgetKrw,
}) {
  const work = countAssignments(workdays);
  const workDetail = Object.entries(work.byStatus)
    .map(([status, count]) => `${status} ${count}`)
    .join(" · ") || "받은 지시 없음";
  const running = Array.isArray(runningIds) ? runningIds.length : 0;
  const pricingPending = Object.values(todayUsage?.modelUsage ?? {})
    .some((entry) => entry?.pricingStatus === "pending");
  const exchangePending = todayUsage?.costKrw === null && nonNegativeNumber(todayUsage?.costUsd) > 0;
  const costKrw = nonNegativeNumber(todayUsage?.costKrw);
  const budgetPercent = Number.isFinite(budgetKrw) && budgetKrw > 0
    ? Math.round((costKrw / budgetKrw) * 100)
    : 0;

  return [
    {
      label: "활동 직원",
      value: `${Array.isArray(employees) ? employees.length : 0}명`,
      detail: running > 0 ? `${running}명 작업 중` : "모두 쉬는 중",
    },
    { label: "진행 업무", value: `${work.total}건`, detail: workDetail },
    {
      label: "오늘 사용량",
      value: pricingPending
        ? "단가 확인 중"
        : exchangePending
          ? "환율 확인 중"
          : `₩${Math.round(costKrw).toLocaleString("ko-KR")}`,
      detail: pricingPending || exchangePending
        ? `${nonNegativeNumber(todayUsage?.totalTokens).toLocaleString("ko-KR")} 토큰`
        : `예산의 ${budgetPercent}%`,
    },
  ];
}
