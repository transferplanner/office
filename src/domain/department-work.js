// 기능 조직(부서)마다 사장이 지시 프롬프트를 걸어 두고, 앱을 붙여 스스로 일하게 한다.

import { providerCatalog } from "./connections.js";
import { buildDeliverableRules, buildOwnershipRules } from "./deliverable.js";

// 부서에 붙일 수 있는 앱: LLM 두뇌를 뺀 나머지 채널 전부.
export const DEPARTMENT_APPS = Object.freeze(
  providerCatalog
    .filter(({ kind }) => kind !== "llm")
    .map(({ id, label }) => Object.freeze({ id, label })),
);

const APP_IDS = new Set(DEPARTMENT_APPS.map(({ id }) => id));

export const DEPARTMENT_REPORT_LIMIT = 30;

export function departmentConfigOf(configs, departmentId) {
  return configs[departmentId] ?? { prompt: "", apps: [], repo: "" };
}

// 고친 코드를 올릴 GitHub 저장소. 소유자/이름으로 적는다.
export function setDepartmentRepo(configs, departmentId, repo) {
  const current = departmentConfigOf(configs, departmentId);
  return {
    ...configs,
    [departmentId]: { ...current, repo: typeof repo === "string" ? repo.trim() : "" },
  };
}

export function setDepartmentPrompt(configs, departmentId, prompt) {
  const current = departmentConfigOf(configs, departmentId);
  return {
    ...configs,
    [departmentId]: { ...current, prompt: typeof prompt === "string" ? prompt : "" },
  };
}

export function toggleDepartmentApp(configs, departmentId, appId) {
  if (!APP_IDS.has(appId)) {
    throw new Error(`알 수 없는 앱입니다: ${appId ?? ""}`);
  }
  const current = departmentConfigOf(configs, departmentId);
  const apps = current.apps.includes(appId)
    ? current.apps.filter((id) => id !== appId)
    : [...current.apps, appId];
  return { ...configs, [departmentId]: { ...current, apps } };
}

export function addDepartmentReport(reports, departmentId, entry) {
  const current = reports[departmentId] ?? [];
  return {
    ...reports,
    [departmentId]: [entry, ...current].slice(0, DEPARTMENT_REPORT_LIMIT),
  };
}

export function sanitizeDepartmentWork(raw) {
  const base = { configs: {}, reports: {} };
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return base;

  if (raw.configs && typeof raw.configs === "object" && !Array.isArray(raw.configs)) {
    for (const [departmentId, config] of Object.entries(raw.configs)) {
      if (!config || typeof config !== "object") continue;
      base.configs[departmentId] = {
        prompt: typeof config.prompt === "string" ? config.prompt : "",
        apps: Array.isArray(config.apps) ? config.apps.filter((id) => APP_IDS.has(id)) : [],
        repo: typeof config.repo === "string" ? config.repo.trim() : "",
      };
    }
  }
  if (raw.reports && typeof raw.reports === "object" && !Array.isArray(raw.reports)) {
    for (const [departmentId, entries] of Object.entries(raw.reports)) {
      if (!Array.isArray(entries)) continue;
      base.reports[departmentId] = entries
        .filter((entry) => (
          entry
          && typeof entry.id === "string"
          && typeof entry.employeeName === "string"
          && typeof entry.note === "string"
        ))
        .map((entry) => ({
          ...entry,
          deliverable: typeof entry.deliverable === "string" ? entry.deliverable : "",
          nextStep: typeof entry.nextStep === "string" ? entry.nextStep : "",
        }))
        .slice(0, DEPARTMENT_REPORT_LIMIT);
    }
  }
  return base;
}

// 부서원이 부서 지시를 수행하고 보고하게 만드는 프롬프트.
export function buildDepartmentPrompt({
  employee,
  departmentName,
  instruction,
  apps,
  priorReports = [],
  companyBlock = "",
  directiveBlock = "",
  lessonBlock = "",
  skillBlock = "",
}) {
  const trimmed = typeof instruction === "string" ? instruction.trim() : "";
  if (trimmed.length === 0) {
    throw new Error("부서 지시 프롬프트가 비어 있습니다.");
  }

  const connected = (apps ?? []).filter((app) => app.connected);
  const toolLines = connected.length > 0
    ? connected.map(({ label }) => `- ${label}`).join("\n")
    : "- (연결된 도구 없음)";

  const system = [
    `당신은 AI 회사 "${departmentName}" 소속 직원 "${employee.name}"입니다.`,
    `역할은 ${employee.role}입니다.`,
    "사장이 부서에 내린 지시를 지금 직접 처리합니다.",
    companyBlock,
    directiveBlock,
    lessonBlock,
    "",
    "부서에 연결된 도구:",
    toolLines,
    "이 도구들은 결과물을 어디에 둘지 정하는 기준일 뿐입니다.",
    "도구를 다뤘다고 쓰지 말고, 그 도구에 넣을 결과물 자체를 산출물 칸에 적으세요.",
    "",
    buildOwnershipRules(employee.role),
    "",
    buildDeliverableRules(employee.role),
    "",
    "존댓말로 쓰고, 아래 네 칸 형식을 그대로 지키세요.",
    "",
    "[상태] 완료 | 진행중 | 막힘 중 하나",
    "[산출물] 지금 실제로 만든 결과물 자체",
    "[내용] 어디부터 확인했고, 그 산출물에서 무엇을 어떻게 결정했는지. 막혔다면 무엇이 없어서 막혔는지",
    "[다음 할 일] 시키지 않아도 다음에 이어서 할 일 하나",
  ].filter(Boolean).join("\n");

  const recent = priorReports.slice(0, 3);
  const myLastNext = priorReports.find((report) => (
    report.employeeId === employee.id && typeof report.nextStep === "string" && report.nextStep.trim().length > 0
  ))?.nextStep ?? "";

  const prompt = [
    `부서 지시:\n${trimmed}`,
    recent.length > 0
      ? [
        "",
        "부서가 이미 만들어 둔 것:",
        ...recent.map(({ employeeName, deliverable, note }) => (
          `- ${employeeName}: ${deliverable?.trim() || note}`
        )),
        "여기서 이어서 만드세요. 같은 것을 다시 만들지 말고, 겹치면 다른 부분을 맡으세요.",
      ].join("\n")
      : "",
    myLastNext ? `\n내가 지난번에 스스로 정해 둔 다음 할 일:\n${myLastNext}\n오늘은 여기서 시작하세요.` : "",
    skillBlock,
    "\n위 지시에서 내 역할에 맞는 부분을 골라 직접 만들고, 형식대로 내놓으세요.",
  ].filter(Boolean).join("\n");

  return { system, prompt };
}
