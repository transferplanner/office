import test from "node:test";
import assert from "node:assert/strict";

import { toAuthUser } from "../src/domain/auth-user.js";
import { createInitialState, updateAuthUser } from "../src/domain/office-state.js";

test("Firebase 사용자 정보를 앱 사용자 객체로 바꾼다", () => {
  const authUser = toAuthUser({
    uid: "uid-1",
    displayName: "조서연",
    email: "seoyeon@example.com",
    photoURL: "https://example.com/photo.png",
  });

  assert.deepEqual(authUser, {
    uid: "uid-1",
    name: "조서연",
    email: "seoyeon@example.com",
    photoUrl: "https://example.com/photo.png",
  });
});

test("이름이 없으면 이메일을, 그것도 없으면 대체 문구를 쓴다", () => {
  const emailOnly = toAuthUser({ uid: "uid-2", email: "user@example.com" });
  const bare = toAuthUser({ uid: "uid-3" });

  assert.equal(emailOnly.name, "user@example.com");
  assert.equal(bare.name, "이름 없음");
  assert.equal(bare.email, null);
  assert.equal(bare.photoUrl, null);
});

test("로그아웃 상태는 null로 변환된다", () => {
  assert.equal(toAuthUser(null), null);
  assert.equal(toAuthUser(undefined), null);
});

test("로그인 상태를 불변성을 유지하며 갱신한다", () => {
  const state = createInitialState();
  const user = { uid: "uid-1", name: "조서연", email: null, photoUrl: null };
  const signedIn = updateAuthUser(state, user);
  const signedOut = updateAuthUser(signedIn, null);

  assert.equal(state.authUser, null);
  assert.equal(signedIn.authUser, user);
  assert.notEqual(signedIn, state);
  assert.equal(signedOut.authUser, null);
  assert.equal(updateAuthUser(signedOut, null), signedOut);
});
