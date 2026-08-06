import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  DEFAULT_PROFILE,
  LOGO_MAX_BYTES,
  createProfile,
  isAllowedLogo,
  sanitizeProfile,
} from "../src/domain/company-profile.js";

test("아무것도 안 넣으면 기본 이름이 나온다", () => {
  const profile = createProfile({});

  assert.equal(profile.name, DEFAULT_PROFILE.name);
  assert.equal(profile.tagline, DEFAULT_PROFILE.tagline);
  assert.equal(profile.logo, "");
});

test("이름과 한 줄 소개를 담는다", () => {
  const profile = createProfile({ name: "오딘", tagline: "데이터로 증명하는 합격" });

  assert.equal(profile.name, "오딘");
  assert.equal(profile.tagline, "데이터로 증명하는 합격");
});

test("공백만 넣으면 기본값으로 되돌린다", () => {
  const profile = createProfile({ name: "   ", tagline: "  " });

  assert.equal(profile.name, DEFAULT_PROFILE.name);
  assert.equal(profile.tagline, DEFAULT_PROFILE.tagline);
});

test("이름이 너무 길면 자른다", () => {
  const profile = createProfile({ name: "가".repeat(200) });

  assert.ok(profile.name.length <= 40, `이름 길이 ${profile.name.length}`);
});

test("로고는 이미지 주소만 받는다", () => {
  assert.equal(isAllowedLogo("data:image/png;base64,AAAA"), true);
  assert.equal(isAllowedLogo("assets/logo.png"), true);
  assert.equal(isAllowedLogo("https://example.com/logo.png"), true);
  // 스크립트가 실행되는 주소는 받지 않는다.
  assert.equal(isAllowedLogo("javascript:alert(1)"), false);
  assert.equal(isAllowedLogo("data:text/html,<script>"), false);
  assert.equal(isAllowedLogo(""), false);
  assert.equal(isAllowedLogo(null), false);
});

test("허용하지 않는 로고는 빈 값으로 둔다", () => {
  assert.equal(createProfile({ logo: "javascript:alert(1)" }).logo, "");
  assert.equal(createProfile({ logo: "data:image/png;base64,AAAA" }).logo, "data:image/png;base64,AAAA");
});

test("로고 용량에는 상한이 있다", () => {
  const huge = "data:image/png;base64," + "A".repeat(LOGO_MAX_BYTES + 100);

  assert.equal(isAllowedLogo(huge), false);
  assert.equal(createProfile({ logo: huge }).logo, "");
});

test("이름 첫 글자로 로고 자리를 채운다", () => {
  assert.equal(createProfile({ name: "오딘" }).mark, "오");
  assert.equal(createProfile({ name: "office" }).mark, "O");
  assert.equal(createProfile({}).mark, DEFAULT_PROFILE.name[0].toUpperCase());
});

test("저장본이 망가져 있으면 기본값으로 되살린다", () => {
  assert.deepEqual(sanitizeProfile(null), createProfile({}));
  assert.deepEqual(sanitizeProfile("문자열"), createProfile({}));
  assert.equal(sanitizeProfile({ name: "오딘", logo: 123 }).name, "오딘");
  assert.equal(sanitizeProfile({ name: "오딘", logo: 123 }).logo, "");
});
