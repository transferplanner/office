import test from "node:test";
import assert from "node:assert/strict";

import { createKeyStorage } from "../src/services/key-storage.js";

function createFakeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    map,
  };
}

test("키를 제공자별 접두사로 저장하고 조회한다", () => {
  const fake = createFakeStorage();
  const keyStorage = createKeyStorage(fake);

  keyStorage.setKey("github", "ghp_example");

  assert.equal(keyStorage.getKey("github"), "ghp_example");
  assert.equal(keyStorage.getKey("openai"), null);
  assert.equal([...fake.map.keys()][0], "office.connection-key.github");
});

test("키 삭제 후에는 조회되지 않는다", () => {
  const keyStorage = createKeyStorage(createFakeStorage());

  keyStorage.setKey("openai", "sk-example");
  keyStorage.removeKey("openai");

  assert.equal(keyStorage.getKey("openai"), null);
});

test("저장된 제공자 목록을 골라낸다", () => {
  const keyStorage = createKeyStorage(createFakeStorage());

  keyStorage.setKey("openai", "sk-example");
  keyStorage.setKey("github", "ghp_example");

  assert.deepEqual(
    keyStorage.listStoredProviders(["openai", "anthropic", "google", "github"]),
    ["openai", "github"],
  );
});

test("저장소 오류가 나도 조회는 null을 돌려준다", () => {
  const broken = {
    getItem: () => { throw new Error("접근 불가"); },
    setItem: () => { throw new Error("접근 불가"); },
    removeItem: () => { throw new Error("접근 불가"); },
  };
  const keyStorage = createKeyStorage(broken);

  assert.equal(keyStorage.getKey("openai"), null);
  assert.equal(keyStorage.setKey("openai", "sk-example"), false);
  assert.equal(keyStorage.removeKey("openai"), false);
});
