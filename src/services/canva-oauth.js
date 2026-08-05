const AUTHORIZE_URL = "https://www.canva.com/api/oauth/authorize";
const TOKEN_URL = "https://api.canva.com/rest/v1/oauth/token";
const DEFAULT_SCOPE = "profile:read";

const defaultFetch = (...args) => fetch(...args);
const encoder = new TextEncoder();

function base64UrlEncode(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export async function createPkcePair(randomBytes = crypto.getRandomValues(new Uint8Array(32))) {
  const verifier = base64UrlEncode(randomBytes);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier)));
  return { verifier, challenge: base64UrlEncode(digest) };
}

export function buildAuthorizeUrl({ clientId, redirectUri, challenge, state, scope = DEFAULT_SCOPE }) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope,
    code_challenge: challenge,
    code_challenge_method: "s256",
    state,
  });
  return `${AUTHORIZE_URL}?${params}`;
}

export function buildTokenRequest({ clientId, clientSecret, code, verifier, redirectUri, refreshToken }) {
  const body = new URLSearchParams(refreshToken
    ? { grant_type: "refresh_token", refresh_token: refreshToken }
    : {
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
    });

  const headers = { "Content-Type": "application/x-www-form-urlencoded" };
  if (clientSecret) {
    headers.Authorization = `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
  } else {
    body.set("client_id", clientId);
  }

  return { url: TOKEN_URL, options: { method: "POST", headers, body: body.toString() } };
}

async function requestTokens(request, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(request.url, request.options);
  } catch {
    throw new Error("네트워크 요청에 실패했습니다. 연결 상태를 확인해 주세요.");
  }
  if (!response.ok) {
    throw new Error(`Canva 인증에 실패했습니다. (HTTP ${response.status})`);
  }

  const payload = await response.json();
  if (typeof payload?.access_token !== "string") {
    throw new Error("Canva 토큰 응답이 올바르지 않습니다.");
  }
  return { accessToken: payload.access_token, refreshToken: payload.refresh_token ?? null };
}

export function exchangeCanvaToken(config, { code, verifier, redirectUri }, fetchImpl = defaultFetch) {
  return requestTokens(buildTokenRequest({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    code,
    verifier,
    redirectUri,
  }), fetchImpl);
}

export function refreshCanvaToken(config, refreshToken, fetchImpl = defaultFetch) {
  return requestTokens(buildTokenRequest({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    refreshToken,
  }), fetchImpl);
}
