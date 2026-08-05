// 부서 채널의 열쇠는 서버에만 둔다.
// 브라우저는 "어느 채널의 어떤 경로"만 말하고, 주소와 인증은 여기서 만든다.
// 브라우저가 주소를 통째로 정하게 두면 우리 열쇠로 아무 데나 찌를 수 있다.

const bearer = (key) => ({ Authorization: `Bearer ${key}` });

export const SERVER_PROVIDERS = Object.freeze({
  github: Object.freeze({
    base: "https://api.github.com",
    headers: (key) => ({ ...bearer(key), Accept: "application/vnd.github+json" }),
  }),
  gitlab: Object.freeze({
    base: "https://gitlab.com/api/v4",
    headers: (key) => ({ "PRIVATE-TOKEN": key }),
  }),
  figma: Object.freeze({
    base: "https://api.figma.com",
    headers: (key) => ({ "X-Figma-Token": key }),
  }),
  seedance: Object.freeze({ base: "https://seegen.ai", headers: bearer }),
  linear: Object.freeze({
    base: "https://api.linear.app",
    headers: (key) => ({ Authorization: key }),
  }),
  airtable: Object.freeze({ base: "https://api.airtable.com", headers: bearer }),
  posthog: Object.freeze({ base: "https://app.posthog.com", headers: bearer }),
  // 아래 둘은 열쇠가 주소에 들어간다. 헤더로는 인증이 안 된다.
  trello: Object.freeze({
    base: "https://api.trello.com",
    query: (params, key) => {
      const [apiKey, token] = String(key).split(",").map((part) => part.trim());
      if (!apiKey || !token) {
        throw new Error("Trello 열쇠는 \"키,토큰\" 형식이어야 합니다.");
      }
      params.set("key", apiKey);
      params.set("token", token);
    },
  }),
  pipedrive: Object.freeze({
    base: "https://api.pipedrive.com",
    query: (params, key) => params.set("api_token", key),
  }),
});

export const SERVER_PROVIDER_IDS = Object.freeze(Object.keys(SERVER_PROVIDERS));

// 시크릿 하나에 채널별 열쇠를 모아 둔다. 없는 채널은 그냥 빠져 있으면 된다.
export function parseProviderKeys(raw) {
  if (!raw || !String(raw).trim()) return {};
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Object.assign(new Error("서버에 저장된 열쇠 묶음이 올바른 형식이 아닙니다."), { status: 500 });
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw Object.assign(new Error("서버에 저장된 열쇠 묶음이 올바른 형식이 아닙니다."), { status: 500 });
  }
  return parsed;
}

function assertSafePath(path) {
  const value = String(path ?? "");
  if (!value.startsWith("/") || value.startsWith("//")) {
    throw Object.assign(new Error("경로는 /로 시작해야 합니다."), { status: 400 });
  }
  if (value.includes("..") || value.includes("\\")) {
    throw Object.assign(new Error("경로 형식이 올바르지 않습니다."), { status: 400 });
  }
  return value;
}

// 채널 설정과 경로를 합쳐 실제 요청을 만든다.
export function resolveProviderRequest(providerId, path, keys) {
  const config = SERVER_PROVIDERS[providerId];
  if (!config) {
    throw Object.assign(new Error(`서버가 다루지 않는 채널입니다: ${providerId}`), { status: 400 });
  }

  const key = keys?.[providerId];
  if (typeof key !== "string" || key.trim() === "") {
    throw Object.assign(
      new Error(`${providerId} 열쇠가 서버에 없습니다. PROVIDER_KEYS에 넣어 주세요.`),
      { status: 409 },
    );
  }

  const target = new URL(`${config.base}${assertSafePath(path)}`);
  const allowed = new URL(config.base);
  // 경로에 //나 @를 섞어 다른 서버로 새는 것을 막는다.
  if (target.origin !== allowed.origin || !target.pathname.startsWith(allowed.pathname)) {
    throw Object.assign(new Error("이 채널에서 갈 수 없는 주소입니다."), { status: 400 });
  }

  if (config.query) {
    config.query(target.searchParams, key.trim());
  }

  return {
    url: target.toString(),
    headers: config.headers ? config.headers(key.trim()) : {},
  };
}
