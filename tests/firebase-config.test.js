import test from "node:test";
import assert from "node:assert/strict";

import { isValidFirebaseConfig, loadFirebaseConfig } from "../src/data/firebase-config.js";

test("필수 항목이 모두 채워져야 유효한 설정으로 본다", () => {
  const valid = {
    apiKey: "AIza-test",
    authDomain: "office.firebaseapp.com",
    projectId: "office",
    appId: "1:1234:web:abcd",
  };

  assert.equal(isValidFirebaseConfig(valid), true);
  assert.equal(isValidFirebaseConfig({ ...valid, apiKey: "" }), false);
  assert.equal(isValidFirebaseConfig({ ...valid, projectId: undefined }), false);
  assert.equal(isValidFirebaseConfig(null), false);
  assert.equal(isValidFirebaseConfig({}), false);
});

test("로컬 설정은 없으면 null, 있으면 유효한 설정만 돌려준다", async () => {
  const config = await loadFirebaseConfig();

  assert.ok(config === null || isValidFirebaseConfig(config));
});
