import test from "node:test";
import assert from "node:assert/strict";

import { employees } from "../src/data/office-data.js";
import {
  defaultModelIds,
  resolveEmployeeModel,
  sanitizeModelSelections,
  selectEmployeeModel,
} from "../src/domain/model-selection.js";

const seoyeon = employees.find(({ id }) => id === "seoyeon");
const minji = employees.find(({ id }) => id === "minji");

test("선택이 없으면 직원 기본 모델과 제공자를 사용한다", () => {
  const resolved = resolveEmployeeModel(seoyeon, {});

  assert.equal(resolved.providerId, "openai");
  assert.equal(resolved.modelId, defaultModelIds["GPT-5"]);
  assert.equal(resolved.isDefault, true);
});

test("선택이 있으면 선택된 모델과 제공자를 사용한다", () => {
  const selections = selectEmployeeModel({}, "seoyeon", "anthropic", "claude-haiku-4-5");
  const resolved = resolveEmployeeModel(seoyeon, selections);

  assert.equal(resolved.providerId, "anthropic");
  assert.equal(resolved.modelId, "claude-haiku-4-5");
  assert.equal(resolved.isDefault, false);
});

test("모델 선택은 불변성을 유지하며 누적된다", () => {
  const first = selectEmployeeModel({}, "seoyeon", "google", "gemini-2.5-flash");
  const second = selectEmployeeModel(first, "minji", "openai", "gpt-5-mini");

  assert.deepEqual(first, { seoyeon: { providerId: "google", modelId: "gemini-2.5-flash" } });
  assert.equal(Object.keys(second).length, 2);
  assert.equal(resolveEmployeeModel(minji, second).modelId, "gpt-5-mini");
});

test("잘못된 선택 입력을 거부한다", () => {
  assert.throws(() => selectEmployeeModel({}, "", "openai", "gpt-5"), /유효한 직원/);
  assert.throws(() => selectEmployeeModel({}, "seoyeon", "github", "gpt-5"), /유효한 모델 선택/);
  assert.throws(() => selectEmployeeModel({}, "seoyeon", "openai", ""), /유효한 모델 선택/);
});

test("저장소에서 불러온 선택은 알 수 없는 항목을 걸러낸다", () => {
  const raw = {
    seoyeon: { providerId: "anthropic", modelId: "claude-sonnet-5" },
    ghost: { providerId: "openai", modelId: "gpt-5" },
    minji: { providerId: "github", modelId: "gpt-5" },
    jinwoo: { providerId: "openai" },
  };

  const cleaned = sanitizeModelSelections(raw, employees);

  assert.deepEqual(cleaned, { seoyeon: { providerId: "anthropic", modelId: "claude-sonnet-5" } });
  assert.deepEqual(sanitizeModelSelections(null, employees), {});
  assert.deepEqual(sanitizeModelSelections("broken", employees), {});
});
