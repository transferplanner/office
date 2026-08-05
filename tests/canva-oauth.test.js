import test from "node:test";
import assert from "node:assert/strict";

import {
  buildAuthorizeUrl,
  buildTokenRequest,
  createPkcePair,
  exchangeCanvaToken,
} from "../src/services/canva-oauth.js";

test("PKCE 쌍은 같은 난수에서 같은 값이 나오고 base64url 형식을 지킨다", async () => {
  const bytes = new Uint8Array(32).fill(7);
  const first = await createPkcePair(bytes);
  const second = await createPkcePair(bytes);

  assert.equal(first.verifier, second.verifier);
  assert.equal(first.challenge, second.challenge);
  assert.notEqual(first.verifier, first.challenge);
  assert.match(first.verifier, /^[\w-]+$/);
  assert.match(first.challenge, /^[\w-]+$/);
});

test("인증 주소에 필수 매개변수가 들어간다", () => {
  const url = new URL(buildAuthorizeUrl({
    clientId: "client-1",
    redirectUri: "http://localhost:4173/",
    challenge: "challenge-value",
    state: "state-value",
  }));

  assert.equal(url.origin + url.pathname, "https://www.canva.com/api/oauth/authorize");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("client_id"), "client-1");
  assert.equal(url.searchParams.get("redirect_uri"), "http://localhost:4173/");
  assert.equal(url.searchParams.get("code_challenge"), "challenge-value");
  assert.equal(url.searchParams.get("code_challenge_method"), "s256");
  assert.equal(url.searchParams.get("state"), "state-value");
  assert.equal(url.searchParams.get("scope"), "profile:read");
});

test("토큰 요청은 비밀키 유무에 따라 인증 방식을 바꾼다", () => {
  const publicRequest = buildTokenRequest({
    clientId: "client-1",
    clientSecret: "",
    code: "auth-code",
    verifier: "verifier-value",
    redirectUri: "http://localhost:4173/",
  });
  const confidentialRequest = buildTokenRequest({
    clientId: "client-1",
    clientSecret: "secret-1",
    refreshToken: "refresh-value",
  });

  const publicBody = new URLSearchParams(publicRequest.options.body);
  assert.equal(publicRequest.url, "https://api.canva.com/rest/v1/oauth/token");
  assert.equal(publicBody.get("grant_type"), "authorization_code");
  assert.equal(publicBody.get("client_id"), "client-1");
  assert.equal(publicBody.get("code_verifier"), "verifier-value");
  assert.equal(publicRequest.options.headers.Authorization, undefined);

  const confidentialBody = new URLSearchParams(confidentialRequest.options.body);
  assert.equal(confidentialBody.get("grant_type"), "refresh_token");
  assert.equal(confidentialBody.get("refresh_token"), "refresh-value");
  assert.equal(confidentialBody.get("client_id"), null);
  assert.equal(
    confidentialRequest.options.headers.Authorization,
    `Basic ${btoa("client-1:secret-1")}`,
  );
});

test("토큰 교환은 응답을 검증해 토큰 쌍을 돌려준다", async () => {
  const okFetch = async () => new Response(
    JSON.stringify({ access_token: "access-1", refresh_token: "refresh-1" }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
  const badFetch = async () => new Response("{}", { status: 400 });

  const tokens = await exchangeCanvaToken(
    { clientId: "client-1", clientSecret: "" },
    { code: "c", verifier: "v", redirectUri: "http://localhost:4173/" },
    okFetch,
  );
  assert.deepEqual(tokens, { accessToken: "access-1", refreshToken: "refresh-1" });

  await assert.rejects(
    () => exchangeCanvaToken(
      { clientId: "client-1", clientSecret: "" },
      { code: "c", verifier: "v", redirectUri: "http://localhost:4173/" },
      badFetch,
    ),
    /Canva 인증에 실패했습니다/,
  );
});
