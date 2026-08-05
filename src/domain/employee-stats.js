// 직원별 토큰 사용량과 업무 활동을 쌓고, 능률 점수를 계산한다.

export const ACTIVITY_KINDS = Object.freeze([
  "done", "blocked", "working", "meetingTurn", "briefing",
]);

export function emptyEmployeeStats() {
  return {
    tokensIn: 0,
    tokensOut: 0,
    calls: 0,
    done: 0,
    blocked: 0,
    working: 0,
    meetingTurns: 0,
    briefings: 0,
    toolCalls: 0,
  };
}

const ACTIVITY_FIELDS = Object.freeze({
  done: "done",
  blocked: "blocked",
  working: "working",
  meetingTurn: "meetingTurns",
  briefing: "briefings",
});

function entryOf(stats, employeeId) {
  return stats[employeeId] ?? emptyEmployeeStats();
}

export function recordToolCalls(stats, employeeId, count) {
  if (!employeeId || !Number.isFinite(count) || count <= 0) return stats;
  const entry = entryOf(stats, employeeId);
  return { ...stats, [employeeId]: { ...entry, toolCalls: entry.toolCalls + count } };
}

export function recordEmployeeTokens(stats, employeeId, usage) {
  if (!employeeId) return stats;
  const entry = entryOf(stats, employeeId);
  return {
    ...stats,
    [employeeId]: {
      ...entry,
      tokensIn: entry.tokensIn + (usage?.inputTokens ?? 0),
      tokensOut: entry.tokensOut + (usage?.outputTokens ?? 0),
      calls: entry.calls + 1,
    },
  };
}

export function recordEmployeeActivity(stats, employeeId, kind) {
  if (!employeeId) return stats;
  const field = ACTIVITY_FIELDS[kind];
  if (!field) {
    throw new Error(`알 수 없는 활동 종류입니다: ${kind ?? ""}`);
  }
  const entry = entryOf(stats, employeeId);
  return {
    ...stats,
    [employeeId]: { ...entry, [field]: entry[field] + 1 },
  };
}

export function sanitizeEmployeeStats(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};
  const clean = {};
  for (const [employeeId, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== "object") continue;
    const base = emptyEmployeeStats();
    for (const key of Object.keys(base)) {
      const value = entry[key];
      base[key] = Number.isSafeInteger(value) && value >= 0 ? value : 0;
    }
    clean[employeeId] = base;
  }
  return clean;
}

export function totalTokensOf(entry) {
  return entry.tokensIn + entry.tokensOut;
}

const TOKEN_BONUS_LIMIT = 15;

// 완료율을 바탕으로 하고, 같은 일을 적은 토큰으로 처리하면 가산한다.
export function efficiencyBoard(stats) {
  const perDone = Object.entries(stats)
    .filter(([, entry]) => entry.done > 0)
    .map(([, entry]) => totalTokensOf(entry) / entry.done);
  const averageTokensPerDone = perDone.length > 0
    ? perDone.reduce((sum, value) => sum + value, 0) / perDone.length
    : 0;

  const scoreOf = (entry) => {
    const attempts = entry.done + entry.blocked;
    if (attempts === 0) return null;

    const base = (entry.done / attempts) * 100;
    let bonus = 0;
    if (entry.done > 0 && averageTokensPerDone > 0) {
      const mine = totalTokensOf(entry) / entry.done;
      const ratio = (averageTokensPerDone - mine) / averageTokensPerDone;
      bonus = Math.max(-TOKEN_BONUS_LIMIT, Math.min(TOKEN_BONUS_LIMIT, Math.round(ratio * TOKEN_BONUS_LIMIT)));
    }
    return Math.max(0, Math.min(100, Math.round(base + bonus)));
  };

  return { averageTokensPerDone, scoreOf };
}

export function efficiencyGrade(score) {
  if (score === null) return { key: "none", label: "데이터 없음" };
  if (score >= 70) return { key: "high", label: "높음" };
  if (score >= 40) return { key: "mid", label: "보통" };
  return { key: "low", label: "낮음" };
}

export function formatTokenCount(value) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return `${value}`;
}
