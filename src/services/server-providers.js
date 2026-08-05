// 열쇠를 서버에 둔 부서 채널. 브라우저는 경로만 말하고 서버가 인증을 붙인다.
// 실제 호출은 주입받는다. 이 파일 자체는 순수해서 그대로 시험할 수 있다.

import { interpretVerifyPayload, REPO_LIST_PATH } from "./provider-api.js";

// 채널마다 "계정 확인 경로"와, 필요하면 "목록 경로" 하나.
export const SERVER_VERIFY = Object.freeze({
  github: Object.freeze({ path: "/user", listPath: REPO_LIST_PATH.github }),
  gitlab: Object.freeze({ path: "/user", listPath: REPO_LIST_PATH.gitlab }),
  figma: Object.freeze({ path: "/v1/me" }),
  seedance: Object.freeze({ path: "/api/v1/models" }),
  linear: Object.freeze({
    path: "/graphql",
    method: "POST",
    body: { query: "{ viewer { name email } }" },
  }),
  airtable: Object.freeze({ path: "/v0/meta/whoami" }),
  trello: Object.freeze({ path: "/1/members/me" }),
  posthog: Object.freeze({ path: "/api/users/@me/" }),
  pipedrive: Object.freeze({ path: "/v1/users/me" }),
});

export const SERVER_PROVIDER_IDS = Object.freeze(Object.keys(SERVER_VERIFY));

export function isServerProvider(providerId) {
  return Object.prototype.hasOwnProperty.call(SERVER_VERIFY, providerId);
}

export async function verifyServerProvider(providerId, call) {
  const plan = SERVER_VERIFY[providerId];
  if (!plan) {
    throw new Error(`서버가 다루지 않는 채널입니다: ${providerId}`);
  }

  const payload = await call(providerId, {
    path: plan.path,
    method: plan.method ?? "GET",
    body: plan.body ?? null,
  });

  const extra = plan.listPath
    ? await call(providerId, { path: plan.listPath })
    : null;

  return interpretVerifyPayload(providerId, payload, extra);
}
