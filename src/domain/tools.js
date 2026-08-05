// 직원이 실제로 호출할 수 있는 도구 목록. 브라우저에서 돌 수 있는 것만 둔다.
// 외부 페이지는 직접 읽으면 CORS에 막히므로 Jina Reader를 거쳐 읽는다.

export const MAX_TOOL_ROUNDS = 3;
export const MAX_TOOL_RESULT_CHARS = 4000;

export const toolCatalog = Object.freeze([
  Object.freeze({
    name: "list_files",
    description: "우리 팀 저장소에 있는 파일 목록을 봅니다. 무엇이 있는지 먼저 확인할 때 씁니다.",
    parameters: Object.freeze({
      type: "object",
      properties: {},
      required: [],
    }),
  }),
  Object.freeze({
    name: "read_file",
    description: "팀 저장소의 파일 하나를 읽습니다. list_files로 확인한 이름을 그대로 넣으세요.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        name: { type: "string", description: "읽을 파일 이름. 폴더가 있으면 docs/api.md 처럼 경로 포함" },
      },
      required: ["name"],
    }),
  }),
  Object.freeze({
    name: "save_file",
    description: "오늘 만든 산출물을 팀 저장소에 파일로 저장합니다. 코드, 문서, 표를 남길 때 씁니다. 같은 이름이면 덮어씁니다.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        name: { type: "string", description: "저장할 파일 이름. 확장자를 붙이고, 폴더가 필요하면 src/auth/token.js 처럼 경로로 씁니다" },
        content: { type: "string", description: "파일에 넣을 내용 전문" },
      },
      required: ["name", "content"],
    }),
  }),
  Object.freeze({
    name: "search_archive",
    description: "지난 회의록에서 이미 정해진 것을 찾습니다. 같은 논의를 반복하지 않으려면 먼저 확인하세요.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        query: { type: "string", description: "찾을 낱말" },
      },
      required: ["query"],
    }),
  }),
  Object.freeze({
    name: "read_reports",
    description: "같은 부서 사람들이 이미 낸 업무 보고와 산출물을 읽습니다. 겹치는 일을 피할 때 씁니다.",
    parameters: Object.freeze({
      type: "object",
      properties: {},
      required: [],
    }),
  }),
  Object.freeze({
    name: "fetch_page",
    description: "외부 웹 페이지를 실제로 읽습니다. 랜딩, 블로그, 문서, 경쟁사 페이지 등 주소가 있으면 내용을 가져옵니다. 짐작하지 말고 읽으세요.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        url: { type: "string", description: "읽을 페이지 주소 전체. 예: https://example.com/pricing" },
      },
      required: ["url"],
    }),
  }),
  Object.freeze({
    name: "read_sheet",
    description: "구글 시트를 읽습니다. 지표, 명단, 장부처럼 표로 된 자료를 확인할 때 씁니다.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        spreadsheetId: { type: "string", description: "시트 주소 가운데의 긴 식별자" },
        range: { type: "string", description: "읽을 범위. 예: 시트1!A1:F50. 비우면 앞부분을 읽습니다" },
      },
      required: ["spreadsheetId"],
    }),
  }),
  Object.freeze({
    name: "search_analytics",
    description: "구글 서치 콘솔에서 검색 유입 자료를 봅니다. 어떤 검색어로 몇 명이 들어왔는지 실제 숫자를 확인할 때 씁니다.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        siteUrl: { type: "string", description: "등록된 사이트 주소. 예: https://example.com/" },
        startDate: { type: "string", description: "시작일 YYYY-MM-DD" },
        endDate: { type: "string", description: "종료일 YYYY-MM-DD" },
        dimension: { type: "string", description: "query(검색어), page(페이지), device 중 하나" },
      },
      required: ["siteUrl", "startDate", "endDate"],
    }),
  }),
  Object.freeze({
    name: "run_query",
    description: "BigQuery에 SQL을 던져 집계 결과를 받습니다. 자료가 커서 직접 셀 수 없을 때 씁니다. 읽기만 됩니다.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        projectId: { type: "string", description: "구글 클라우드 프로젝트 식별자" },
        query: { type: "string", description: "실행할 SELECT 문. 표준 SQL로 씁니다" },
      },
      required: ["projectId", "query"],
    }),
  }),
  Object.freeze({
    name: "read_inbox",
    description: "받은 메일을 읽습니다. 실제 고객 문의를 확인할 때 씁니다.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        query: { type: "string", description: "검색 조건. 예: is:unread, from:someone@x.com" },
      },
      required: [],
    }),
  }),
  Object.freeze({
    name: "read_skill",
    description: "참고 문서 본문을 꺼내 읽습니다. 목록에 있는 제목을 그대로 넣으세요. 제목만 보고 짐작하지 말고 필요하면 반드시 읽으세요.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        name: { type: "string", description: "읽을 문서 제목. 예: security-review" },
      },
      required: ["name"],
    }),
  }),
  Object.freeze({
    name: "calculate",
    description: "사칙연산을 계산합니다. 숫자를 직접 암산하지 말고 이 도구를 쓰세요.",
    parameters: Object.freeze({
      type: "object",
      properties: {
        expression: { type: "string", description: "계산할 식. 예: (120000 - 84000) / 120000 * 100" },
      },
      required: ["expression"],
    }),
  }),
  Object.freeze({
    name: "today",
    description: "오늘 날짜를 확인합니다.",
    parameters: Object.freeze({
      type: "object",
      properties: {},
      required: [],
    }),
  }),
]);

// 코드를 고친 사람만 쓴다. 기본 브랜치에는 안 들어가고 PR로만 올라간다.
export const OPEN_PULL_REQUEST = Object.freeze({
  name: "open_pull_request",
  description: "고친 코드를 GitHub에 새 브랜치로 올리고 Pull Request를 엽니다. 대표가 그 화면에서 바뀐 줄을 보고 승인합니다. 코드를 실제로 고쳤을 때만 쓰세요.",
  parameters: Object.freeze({
    type: "object",
    properties: {
      title: { type: "string", description: "PR 제목 한 줄. 무엇을 바꿨는지 알 수 있게 씁니다" },
      summary: { type: "string", description: "왜 바꿨는지, 바뀐 뒤 동작이 어떻게 달라지는지" },
      changes: {
        type: "array",
        description: "바꾼 것 목록. 한 줄에 하나씩",
        items: { type: "string" },
      },
      files: {
        type: "array",
        description: "올릴 파일 목록",
        items: {
          type: "object",
          properties: {
            path: { type: "string", description: "저장소 기준 경로. 예: src/auth/token.js" },
            content: { type: "string", description: "그 파일의 전체 내용. 바뀐 부분만이 아니라 파일 전문" },
          },
          required: ["path", "content"],
        },
      },
    },
    required: ["title", "files"],
  }),
});

const toolCatalogWithGithub = Object.freeze([...toolCatalog, OPEN_PULL_REQUEST]);

const toolsByName = new Map(toolCatalogWithGithub.map((tool) => [tool.name, tool]));

export function findTool(name) {
  return toolsByName.get(name) ?? null;
}

// 쓸 수 없는 자리에서는 그 도구를 아예 빼고 준다.
const REPOSITORY_TOOLS = new Set(["list_files", "read_file", "save_file"]);
const GOOGLE_TOOLS = new Set(["read_sheet", "search_analytics", "read_inbox", "run_query"]);
const GITHUB_TOOLS = new Set(["open_pull_request"]);

export function availableTools({
  repositoryReady = false, googleReady = false, githubReady = false,
} = {}) {
  return toolCatalogWithGithub.filter((tool) => {
    if (REPOSITORY_TOOLS.has(tool.name)) return repositoryReady;
    if (GOOGLE_TOOLS.has(tool.name)) return googleReady;
    if (GITHUB_TOOLS.has(tool.name)) return githubReady;
    return true;
  });
}

export function clipToolResult(text) {
  const body = typeof text === "string" ? text : JSON.stringify(text ?? null);
  return body.length > MAX_TOOL_RESULT_CHARS
    ? `${body.slice(0, MAX_TOOL_RESULT_CHARS)}\n...(생략됨)`
    : body;
}

// 저장 경로가 팀 저장소 밖으로 나가지 못하게 막는다.
export function safeFileName(rawName) {
  const name = String(rawName ?? "").trim().replace(/\\/g, "/");
  if (name.length === 0) {
    throw new Error("파일 이름이 비어 있습니다.");
  }
  if (name.startsWith("/") || name.includes("..") || /^[a-zA-Z]+:/.test(name)) {
    throw new Error("팀 저장소 밖 경로에는 저장할 수 없습니다.");
  }

  const cleaned = name
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== ".")
    .join("/");
  if (cleaned.length === 0) {
    throw new Error("파일 이름이 비어 있습니다.");
  }
  return cleaned;
}

// 읽을 수 있는 주소인지 확인한다. http(s) 웹 주소만 허용한다.
export function safePageUrl(rawUrl) {
  const text = String(rawUrl ?? "").trim();
  if (text.length === 0) {
    throw new Error("읽을 주소가 비어 있습니다.");
  }
  const candidate = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("주소 형식이 올바르지 않습니다.");
  }
  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) {
    throw new Error("http 또는 https 웹 주소만 읽을 수 있습니다.");
  }
  return parsed.toString();
}

// 모델이 보낸 식을 그대로 실행하지 않는다. 숫자와 연산자만 통과시킨다.
const EXPRESSION_PATTERN = /^[\d\s+\-*/().,%]+$/;

export function evaluateExpression(rawExpression) {
  const expression = String(rawExpression ?? "").trim().replace(/,/g, "");
  if (expression.length === 0) {
    throw new Error("계산할 식이 비어 있습니다.");
  }
  if (!EXPRESSION_PATTERN.test(expression)) {
    throw new Error("숫자와 + - * / ( ) % 만 쓸 수 있습니다.");
  }
  if (/[+\-*/%]{3,}/.test(expression)) {
    throw new Error("연산자가 잘못 이어져 있습니다.");
  }

  const percentApplied = expression.replace(/(\d+(?:\.\d+)?)\s*%/g, "($1/100)");
  let value;
  try {
    // eslint-disable-next-line no-new-func -- 위 검사를 통과한 숫자식만 들어온다.
    value = Function(`"use strict"; return (${percentApplied});`)();
  } catch {
    throw new Error("식을 계산하지 못했습니다.");
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error("계산 결과가 숫자가 아닙니다.");
  }
  return value;
}
