export const providerCatalog = Object.freeze([
  Object.freeze({
    id: "openai",
    label: "OpenAI",
    kind: "llm",
    placeholder: "sk-...",
    description: "GPT 모델을 쓰는 직원의 두뇌를 연결합니다.",
  }),
  Object.freeze({
    id: "anthropic",
    label: "Anthropic",
    kind: "llm",
    placeholder: "sk-ant-...",
    description: "Claude 모델을 쓰는 직원의 두뇌를 연결합니다.",
  }),
  Object.freeze({
    id: "google",
    label: "Google",
    kind: "llm",
    placeholder: "AIza...",
    description: "Gemini 모델을 쓰는 직원의 두뇌를 연결합니다.",
  }),
  Object.freeze({
    id: "github",
    label: "GitHub",
    kind: "site",
    connect: "server",
    description: "개인 접근 토큰으로 계정과 리포지토리 현황을 불러옵니다. 열쇠는 서버에 있습니다.",
  }),
  Object.freeze({
    id: "gitlab",
    label: "GitLab",
    kind: "site",
    connect: "server",
    description: "개인 액세스 토큰으로 계정과 프로젝트를 불러옵니다. 열쇠는 서버에 있습니다.",
  }),
  Object.freeze({
    id: "figma",
    label: "Figma",
    kind: "site",
    connect: "server",
    description: "개인 액세스 토큰으로 계정을 연결합니다. 열쇠는 서버에 있습니다.",
  }),
  Object.freeze({
    id: "vscode",
    label: "VSCode",
    kind: "tool",
    connect: "path",
    inputType: "text",
    placeholder: "/Users/... 프로젝트 폴더 절대 경로",
    description: "폴더 경로를 등록하면 VSCode로 바로 엽니다.",
  }),
  Object.freeze({
    id: "seedance",
    label: "Seedance",
    kind: "site",
    connect: "server",
    description: "SeeGen AI 키로 영상 생성 모델을 연결합니다. 열쇠는 서버에 있습니다.",
  }),
  Object.freeze({
    id: "canva",
    label: "Canva",
    kind: "site",
    connect: "oauth",
    placeholder: "",
    description: "Canva 계정으로 로그인해 연결합니다.",
  }),
  Object.freeze({
    id: "linear",
    label: "Linear",
    kind: "site",
    connect: "server",
    description: "이슈와 프로젝트를 불러옵니다. 기획부가 씁니다. 열쇠는 서버에 있습니다.",
  }),
  Object.freeze({
    id: "airtable",
    label: "Airtable",
    kind: "site",
    connect: "server",
    description: "표 데이터베이스를 연결합니다. 데이터부가 씁니다. 열쇠는 서버에 있습니다.",
  }),
  Object.freeze({
    id: "trello",
    label: "Trello",
    kind: "site",
    connect: "server",
    description: "문의 보드를 불러옵니다. 고객지원부가 씁니다. 열쇠는 서버에 있습니다.",
  }),
  Object.freeze({
    id: "posthog",
    label: "PostHog",
    kind: "site",
    connect: "server",
    description: "유입부터 결제까지 실제 퍼널 숫자를 봅니다. 마케팅부와 데이터부가 씁니다. 열쇠는 서버에 있습니다.",
  }),
  Object.freeze({
    id: "pipedrive",
    label: "Pipedrive",
    kind: "site",
    connect: "server",
    description: "고객이 어느 단계에 있는지 파이프라인을 불러옵니다. 영업부가 씁니다. 열쇠는 서버에 있습니다.",
  }),
]);

const providerIds = new Set(providerCatalog.map(({ id }) => id));

const providerIdByName = Object.freeze({
  OpenAI: "openai",
  Anthropic: "anthropic",
  Google: "google",
});

function assertProvider(providerId) {
  if (!providerIds.has(providerId)) {
    throw new Error(`지원하지 않는 제공자입니다: ${providerId}`);
  }
}

export function createConnectionsState() {
  return Object.fromEntries(
    providerCatalog.map(({ id }) => [id, { status: "disconnected", detail: null, error: null }]),
  );
}

function updateProvider(connections, providerId, patch) {
  assertProvider(providerId);
  return { ...connections, [providerId]: { ...connections[providerId], ...patch } };
}

export function beginVerification(connections, providerId) {
  return updateProvider(connections, providerId, { status: "verifying", error: null });
}

export function completeVerification(connections, providerId, detail = null) {
  return updateProvider(connections, providerId, { status: "connected", detail, error: null });
}

export function failVerification(connections, providerId, error) {
  return updateProvider(connections, providerId, { status: "failed", detail: null, error });
}

export function disconnectProvider(connections, providerId) {
  return updateProvider(connections, providerId, { status: "disconnected", detail: null, error: null });
}

export function isProviderConnected(connections, providerId) {
  assertProvider(providerId);
  return connections[providerId].status === "connected";
}

export function providerIdForEmployee(employee) {
  return providerIdByName[employee?.provider] ?? null;
}
