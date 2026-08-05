import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";

import {
  isOwner,
  normalizeMethod,
  pickForwardHeaders,
  resolveTarget,
} from "./proxy-policy.js";
import { parseProviderKeys, resolveProviderRequest } from "./provider-registry.js";
import {
  assertFiles,
  branchName,
  parseRepo,
  pullRequestBody,
} from "./github-pr.js";

// 배포할 때 Firebase는 이 파일을 한 번 읽어 어떤 함수가 있는지 살핀다.
// 그때 initializeApp()이 자격 증명을 찾아 나서면 파일 읽기가 늦어져 배포가 끊긴다.
// 실제 요청을 받을 때 한 번만 세운다.
let adminApp = null;
function admin() {
  if (!adminApp) adminApp = initializeApp();
  return adminApp;
}

// 값은 Firebase Secrets에만 있고 브라우저로 내려가지 않는다.
const CANVA_CLIENT_ID = defineSecret("CANVA_CLIENT_ID");
const CANVA_CLIENT_SECRET = defineSecret("CANVA_CLIENT_SECRET");
// 부서 채널 열쇠 묶음. {"github":"...","linear":"..."} 형태의 JSON 하나로 둔다.
// 채널마다 시크릿을 따로 두면 하나라도 비었을 때 배포가 통째로 막힌다.
const PROVIDER_KEYS = defineSecret("PROVIDER_KEYS");
// 이 주소 하나만 함수를 쓸 수 있다. 코드에 남기지 않으려고 Secrets에 둔다.
const OWNER_EMAIL = defineSecret("OWNER_EMAIL");

const MAX_BODY_CHARS = 200_000;
const REQUEST_TIMEOUT_MS = 30_000;
// 모델이 길게 생각하는 경우가 있어 대화 요청만 넉넉히 준다.
const MODEL_TIMEOUT_MS = 240_000;

// 사장 계정만 함수를 쓴다. 로그인만 확인하면 아무 구글 계정으로도 매출을 들여다볼 수 있다.
async function requireOwner(request) {
  const header = request.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    throw Object.assign(new Error("로그인이 필요합니다."), { status: 401 });
  }

  let user;
  try {
    user = await getAuth(admin()).verifyIdToken(token);
  } catch {
    throw Object.assign(new Error("로그인 정보가 유효하지 않습니다."), { status: 401 });
  }

  if (!isOwner(user, OWNER_EMAIL.value())) {
    throw Object.assign(new Error("이 기능을 쓸 권한이 없습니다."), { status: 403 });
  }
  return user;
}

function fail(response, error) {
  const status = error?.status ?? 400;
  response.status(status).json({ error: error?.message ?? "요청을 처리하지 못했습니다." });
}

async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// 브라우저가 직접 못 부르는 주소를 대신 불러 준다. 같은 출처라 CORS가 생기지 않는다.
export const proxy = onRequest(
  { region: "asia-northeast3", cors: false, secrets: [OWNER_EMAIL] },
  async (request, response) => {
    try {
      await requireOwner(request);

      const mode = request.query.mode === "page" ? "page" : "api";
      const target = resolveTarget(request.query.url, { mode });
      const method = normalizeMethod(request.method, { mode });

      const upstream = await fetchWithTimeout(target, {
        method,
        headers: pickForwardHeaders(request.headers),
        body: ["GET", "HEAD"].includes(method) ? undefined : JSON.stringify(request.body ?? {}),
      });

      const text = (await upstream.text()).slice(0, MAX_BODY_CHARS);
      response.status(upstream.status);
      response.set("Content-Type", upstream.headers.get("content-type") ?? "text/plain; charset=utf-8");
      response.send(text);
    } catch (error) {
      fail(response, error);
    }
  },
);

// 부서 채널을 서버가 대신 부른다. 열쇠는 브라우저로 내려가지 않는다.
export const providerCall = onRequest(
  // 대화 요청도 여기를 지난다. 기본 60초로는 긴 추론에서 끊긴다.
  {
    region: "asia-northeast3", cors: false, timeoutSeconds: 300,
    secrets: [PROVIDER_KEYS, OWNER_EMAIL],
  },
  async (request, response) => {
    try {
      await requireOwner(request);
      if (request.method !== "POST") {
        throw Object.assign(new Error("POST로 보내 주세요."), { status: 405 });
      }

      const { providerId, path, method = "GET", body = null } = request.body ?? {};
      const keys = parseProviderKeys(PROVIDER_KEYS.value());
      const { url, headers } = resolveProviderRequest(providerId, path, keys);
      const verb = normalizeMethod(method, { mode: "api" });

      const upstream = await fetchWithTimeout(
        url,
        {
          method: verb,
          headers: body ? { ...headers, "Content-Type": "application/json" } : headers,
          body: ["GET", "HEAD"].includes(verb) || !body ? undefined : JSON.stringify(body),
        },
        MODEL_TIMEOUT_MS,
      );

      const text = (await upstream.text()).slice(0, MAX_BODY_CHARS);
      response.status(upstream.status);
      response.set("Content-Type", upstream.headers.get("content-type") ?? "application/json; charset=utf-8");
      response.send(text);
    } catch (error) {
      fail(response, error);
    }
  },
);

// GitHub 호출 한 번. 실패하면 무엇이 막혔는지 그대로 올린다.
async function github(token, path, { method = "GET", body = null, allow404 = false } = {}) {
  const response = await fetchWithTimeout(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (response.status === 404 && allow404) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(
      new Error(`GitHub가 거절했습니다. (HTTP ${response.status}) ${payload.message ?? ""}`.trim()),
      { status: 400 },
    );
  }
  return payload;
}

// 직원이 고친 코드를 새 가지에 올리고 Pull Request로 낸다.
// 기본 브랜치에는 직접 쓰지 않는다. 대표가 GitHub에서 보고 정한다.
export const githubPullRequest = onRequest(
  { region: "asia-northeast3", cors: false, timeoutSeconds: 120, secrets: [PROVIDER_KEYS, OWNER_EMAIL] },
  async (request, response) => {
    try {
      await requireOwner(request);
      if (request.method !== "POST") {
        throw Object.assign(new Error("POST로 보내 주세요."), { status: 405 });
      }

      const { repo: rawRepo, title, summary, changes, author, files: rawFiles } = request.body ?? {};
      const { owner, repo } = parseRepo(rawRepo);
      const files = assertFiles(rawFiles);

      const token = parseProviderKeys(PROVIDER_KEYS.value()).github;
      if (typeof token !== "string" || token.trim() === "") {
        throw Object.assign(new Error("GitHub 열쇠가 서버에 없습니다."), { status: 409 });
      }

      const heading = String(title ?? "").trim() || "AI 직원이 고친 코드";
      const base = (await github(token, `/repos/${owner}/${repo}`)).default_branch;
      const baseRef = await github(token, `/repos/${owner}/${repo}/git/ref/heads/${base}`);
      const branch = branchName(heading, String(Date.now()));

      await github(token, `/repos/${owner}/${repo}/git/refs`, {
        method: "POST",
        body: { ref: `refs/heads/${branch}`, sha: baseRef.object.sha },
      });

      for (const file of files) {
        const encoded = encodeURIComponent(file.path).replace(/%2F/g, "/");
        // 이미 있는 파일이면 sha를 줘야 덮어쓸 수 있다. 없으면 새로 만든다.
        const existing = await github(
          token,
          `/repos/${owner}/${repo}/contents/${encoded}?ref=${branch}`,
          { allow404: true },
        );
        await github(token, `/repos/${owner}/${repo}/contents/${encoded}`, {
          method: "PUT",
          body: {
            message: `${heading} (${file.path})`,
            content: Buffer.from(file.content, "utf8").toString("base64"),
            branch,
            ...(existing?.sha ? { sha: existing.sha } : {}),
          },
        });
      }

      const pull = await github(token, `/repos/${owner}/${repo}/pulls`, {
        method: "POST",
        body: { title: heading, head: branch, base, body: pullRequestBody({ author, summary, changes }) },
      });

      response.json({ url: pull.html_url, number: pull.number, branch, base, fileCount: files.length });
    } catch (error) {
      fail(response, error);
    }
  },
);

// 인증 시작에 필요한 clientId만 내려 준다. 시크릿은 내려가지 않는다.
export const canvaConfig = onRequest(
  { region: "asia-northeast3", cors: false, secrets: [CANVA_CLIENT_ID, OWNER_EMAIL] },
  async (request, response) => {
    try {
      await requireOwner(request);
      response.json({ clientId: CANVA_CLIENT_ID.value() });
    } catch (error) {
      fail(response, error);
    }
  },
);

// Canva 토큰 교환. 시크릿이 서버 밖으로 나가지 않는다.
export const canvaToken = onRequest(
  { region: "asia-northeast3", cors: false, secrets: [CANVA_CLIENT_ID, CANVA_CLIENT_SECRET, OWNER_EMAIL] },
  async (request, response) => {
    try {
      await requireOwner(request);
      if (request.method !== "POST") {
        throw Object.assign(new Error("POST로 보내 주세요."), { status: 405 });
      }

      const { code, verifier, redirectUri, refreshToken } = request.body ?? {};
      const body = new URLSearchParams(refreshToken
        ? { grant_type: "refresh_token", refresh_token: refreshToken }
        : {
          grant_type: "authorization_code",
          code: String(code ?? ""),
          code_verifier: String(verifier ?? ""),
          redirect_uri: String(redirectUri ?? ""),
        });

      const credentials = `${CANVA_CLIENT_ID.value()}:${CANVA_CLIENT_SECRET.value()}`;
      const upstream = await fetchWithTimeout("https://api.canva.com/rest/v1/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${Buffer.from(credentials).toString("base64")}`,
        },
        body: body.toString(),
      });

      const payload = await upstream.json().catch(() => ({}));
      if (!upstream.ok || typeof payload.access_token !== "string") {
        // Canva가 알려준 사유를 그대로 넘긴다. 상태 코드만으로는 무엇이 어긋났는지 못 본다.
        const reason = payload.error_description ?? payload.error ?? "";
        throw Object.assign(
          new Error(`Canva 인증에 실패했습니다. (HTTP ${upstream.status})${reason ? ` ${reason}` : ""}`),
          { status: 400 },
        );
      }
      // 토큰만 돌려준다. 시크릿은 여기서 끝난다.
      response.json({ accessToken: payload.access_token, refreshToken: payload.refresh_token ?? null });
    } catch (error) {
      fail(response, error);
    }
  },
);
