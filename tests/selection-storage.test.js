import test from "node:test";
import assert from "node:assert/strict";

import { createSelectionStorage } from "../src/services/selection-storage.js";

function createFakeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

test("모델 선택을 저장하고 다시 불러온다", () => {
  const storage = createSelectionStorage(createFakeStorage());
  const selections = { seoyeon: { providerId: "openai", modelId: "gpt-5" } };

  assert.equal(storage.save(selections), true);
  assert.deepEqual(storage.load(), selections);
});

test("저장된 값이 없으면 빈 객체를 돌려준다", () => {
  const storage = createSelectionStorage(createFakeStorage());

  assert.deepEqual(storage.load(), {});
});

test("깨진 JSON이나 저장소 오류에도 빈 객체를 돌려준다", () => {
  const fake = createFakeStorage();
  fake.setItem("office.model-selections", "{broken json");
  const storage = createSelectionStorage(fake);

  assert.deepEqual(storage.load(), {});

  const broken = createSelectionStorage({
    getItem: () => { throw new Error("접근 불가"); },
    setItem: () => { throw new Error("접근 불가"); },
  });
  assert.deepEqual(broken.load(), {});
  assert.equal(broken.save({}), false);
});
