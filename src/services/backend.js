// 브라우저가 직접 못 하는 일을 우리 서버 함수에 맡긴다.
// 함수는 배포본에만 있으므로, 로컬에서는 없는 셈 치고 예전 방식으로 돈다.

import { getFirebaseApp, loadFirebaseModule } from "./firebase-core.js";

const HOSTED_HOSTS = new Set(["office-9a4d4.web.app", "office-9a4d4.firebaseapp.com"]);

export function hasBackend() {
  return HOSTED_HOSTS.has(window.location.hostname);
}

// 페이지가 막 뜬 순간에는 로그인 복원이 아직 안 끝나 currentUser가 비어 있다.
// 그때 바로 물으면 로그인해 둔 사람도 튕긴다. 한 번은 자리 잡을 때까지 기다린다.
function settledUser(authModule, auth) {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise((resolve) => {
    const stop = authModule.onAuthStateChanged(auth, (user) => {
      stop();
      resolve(user);
    });
  });
}

async function idToken() {
  const [app, authModule] = await Promise.all([getFirebaseApp(), loadFirebaseModule("auth")]);
  const user = await settledUser(authModule, authModule.getAuth(app));
  if (!user) {
    throw new Error("로그인이 필요합니다.");
  }
  return user.getIdToken();
}

// 우리 함수는 {error:"문장"}으로 답하지만, 중계한 상대편 응답은 그대로 지나온다.
// OpenAI, Anthropic, Google은 error 안에 다시 message를 넣어 보낸다.
export function errorText(detail, status) {
  const raw = detail?.error ?? detail?.message ?? null;
  if (typeof raw === "string" && raw.trim() !== "") return raw;
  if (raw && typeof raw === "object" && typeof raw.message === "string" && raw.message.trim() !== "") {
    return raw.message;
  }
  return `요청에 실패했습니다. (HTTP ${status})`;
}

async function callBackend(path, { method = "GET", body = null, search = {} } = {}) {
  const token = await idToken();
  const params = new URLSearchParams(
    Object.entries(search).filter(([, value]) => value !== undefined && value !== null),
  );
  const query = params.toString();

  const response = await fetch(`${path}${query ? `?${query}` : ""}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(errorText(detail, response.status));
  }
  return response;
}

// 외부 API를 서버가 대신 부른다. CORS가 생기지 않는다.
export async function proxyJson(url, { method = "GET", headers = {}, body = null } = {}) {
  const response = await callBackend("/api/proxy", {
    method,
    body,
    search: { url, mode: "api" },
  });
  return response.json().catch(() => ({}));
}

// 공개 웹 문서를 읽는다. 서버가 대신 받아 오므로 남의 중계 서비스가 필요 없다.
export async function proxyPage(url) {
  const response = await callBackend("/api/proxy", { search: { url, mode: "page" } });
  return response.text();
}

// 부서 채널 호출. 열쇠는 서버에만 있고, 우리는 경로만 말한다.
export async function providerFetch(providerId, { path, method = "GET", body = null } = {}) {
  const response = await callBackend("/api/provider", {
    method: "POST",
    body: { providerId, path, method, body },
  });
  return response.json().catch(() => ({}));
}

// 고친 코드를 새 브랜치에 올리고 PR을 연다. 기본 브랜치는 건드리지 않는다.
export async function openPullRequestOnServer({ repo, title, summary, changes, author, files }) {
  const response = await callBackend("/api/github/pr", {
    method: "POST",
    body: { repo, title, summary, changes, author, files },
  });
  return response.json();
}

// 배포본은 설정 파일을 올리지 않는다. 인증 시작에 필요한 값만 서버에서 받는다.
export async function fetchCanvaConfigFromServer() {
  const response = await callBackend("/api/canva/config");
  return response.json();
}

export async function exchangeCanvaTokenOnServer({ code, verifier, redirectUri, refreshToken }) {
  const response = await callBackend("/api/canva/token", {
    method: "POST",
    body: { code, verifier, redirectUri, refreshToken },
  });
  return response.json();
}
