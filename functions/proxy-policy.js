// 중계 함수가 어디로 요청을 넘겨도 되는지 정한다.
// 이걸 느슨하게 두면 남이 우리 서버를 발판 삼아 아무 데나 찌를 수 있다.

// 브라우저에서 직접 못 부르는 것들. 여기 없는 주소로는 API 중계를 하지 않는다.
export const API_ALLOWLIST = Object.freeze([
  "api.notion.com",
  "api.atlassian.com",
  "api.zendesk.com",
  "api.twitter.com",
  "api.x.com",
  "api.mailchimp.com",
  "api.hubapi.com",
  "amplitude.com",
  "api.cloudflare.com",
  "api.tavily.com",
]);

// 내부망과 클라우드 메타데이터는 절대 열지 않는다.
const BLOCKED_HOST_PATTERNS = Object.freeze([
  /^localhost$/i,
  /^127\./,
  /^0\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^\[?::1\]?$/,
  /^\[?f[cd]/i,
  /\.internal$/i,
  /\.local$/i,
  /^metadata\./i,
]);

export function isBlockedHost(hostname) {
  const host = String(hostname ?? "").trim().toLowerCase();
  if (host.length === 0) return true;
  return BLOCKED_HOST_PATTERNS.some((pattern) => pattern.test(host));
}

function parseTarget(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl ?? ""));
  } catch {
    throw new Error("주소 형식이 올바르지 않습니다.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("https 주소만 중계합니다.");
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error("내부망 주소로는 중계하지 않습니다.");
  }
  return parsed;
}

function matchesAllowlist(hostname, allowlist) {
  const host = hostname.toLowerCase();
  return allowlist.some((entry) => host === entry || host.endsWith(`.${entry}`));
}

// mode "api": 허용 목록 안에서만. mode "page": 공개 웹 문서 읽기 전용.
export function resolveTarget(rawUrl, { mode = "api", allowlist = API_ALLOWLIST } = {}) {
  const parsed = parseTarget(rawUrl);

  if (mode === "api" && !matchesAllowlist(parsed.hostname, allowlist)) {
    throw new Error(`중계 목록에 없는 주소입니다: ${parsed.hostname}`);
  }
  return parsed.toString();
}

// 브라우저가 보낸 헤더를 그대로 넘기면 안 된다. 필요한 것만 고른다.
const FORWARDABLE_HEADERS = new Set([
  "authorization", "content-type", "accept", "notion-version",
  "x-api-key", "private-token", "api-key", "x-figma-token",
]);

export function pickForwardHeaders(headers) {
  const source = headers ?? {};
  const picked = {};
  for (const [name, value] of Object.entries(source)) {
    if (typeof value !== "string") continue;
    if (FORWARDABLE_HEADERS.has(name.toLowerCase())) picked[name] = value;
  }
  return picked;
}

export const ALLOWED_METHODS = Object.freeze(["GET", "POST", "PATCH", "PUT", "DELETE"]);

// 사장 계정만 서버 함수를 쓸 수 있다. 로그인만으로는 부족하다.
export function isOwner(user, ownerEmail) {
  const allowed = String(ownerEmail ?? "").trim().toLowerCase();
  if (allowed.length === 0) return false;

  const email = String(user?.email ?? "").trim().toLowerCase();
  // 인증되지 않은 메일 주소는 남이 가져다 쓸 수 있다.
  return email === allowed && user?.email_verified === true;
}

export function normalizeMethod(method, { mode = "api" } = {}) {
  const upper = String(method ?? "GET").toUpperCase();
  if (mode === "page") return "GET";
  if (!ALLOWED_METHODS.includes(upper)) {
    throw new Error(`쓸 수 없는 방식입니다: ${upper}`);
  }
  return upper;
}
