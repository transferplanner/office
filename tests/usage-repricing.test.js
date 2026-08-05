import test from "node:test";
import assert from "node:assert/strict";

import {
  createUsageStorage,
  repriceUsageDay,
} from "../src/services/usage-storage.js";

function createFakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    map,
  };
}

const pendingUsage = Object.freeze({
  inputTokens: 1_000,
  outputTokens: 100,
  cachedInputTokens: 0,
  cacheCreationInputTokens: 0,
  cacheCreation5mInputTokens: 0,
  cacheCreation1hInputTokens: 0,
  cacheReadInputTokens: 0,
  totalTokens: 1_100,
});

function createPendingDay() {
  return {
    date: "2026-08-03",
    inputTokens: 1_500,
    outputTokens: 100,
    cachedInputTokens: 0,
    totalTokens: 1_600,
    costUsd: null,
    costKrw: null,
    modelUsage: {
      "openai:future-model": {
        providerId: "openai",
        model: "future-model",
        pricingStatus: "pending",
        usage: pendingUsage,
        costUsd: null,
        costKrw: null,
      },
      "google:gemini-2.5-pro": {
        providerId: "google",
        model: "gemini-2.5-pro",
        pricingStatus: "priced",
        usage: {
          inputTokens: 500,
          outputTokens: 0,
          cachedInputTokens: 0,
          totalTokens: 500,
        },
        costUsd: 0.002,
        costKrw: 2.8,
      },
    },
  };
}

function resolveFuturePricing(providerId, model) {
  return providerId === "openai" && model === "future-model"
    ? {
      inputPerMillionUsd: 1,
      outputPerMillionUsd: 2,
      cachedInputPerMillionUsd: 0.1,
    }
    : null;
}

test("가격 미확정 모델을 순수하게 재계산해 priced로 바꾸고 일일 합계를 복원한다", () => {
  const day = createPendingDay();
  const repriced = repriceUsageDay(day, resolveFuturePricing, 1_400);

  assert.notEqual(repriced, day);
  assert.equal(day.modelUsage["openai:future-model"].pricingStatus, "pending");
  const repricedModel = repriced.modelUsage["openai:future-model"];
  assert.equal(repricedModel.providerId, "openai");
  assert.equal(repricedModel.model, "future-model");
  assert.equal(repricedModel.pricingStatus, "priced");
  assert.deepEqual(repricedModel.usage, pendingUsage);
  assert.ok(Math.abs(repricedModel.costUsd - 0.0012) < 1e-15);
  assert.ok(Math.abs(repricedModel.costKrw - 1.68) < 1e-12);
  assert.ok(Math.abs(repriced.costUsd - 0.0032) < 1e-15);
  assert.ok(Math.abs(repriced.costKrw - 4.48) < 1e-12);
  assert.equal(repriced.totalTokens, 1_600);
});

test("단가가 여전히 없는 모델은 pending으로 남기고 확정 비용을 거짓 합산하지 않는다", () => {
  const repriced = repriceUsageDay(createPendingDay(), () => null, 1_400);

  assert.equal(repriced.modelUsage["openai:future-model"].pricingStatus, "pending");
  assert.equal(repriced.modelUsage["openai:future-model"].costUsd, null);
  assert.equal(repriced.costUsd, null);
  assert.equal(repriced.costKrw, null);
});

test("저장소 재가격 산정은 갱신 결과를 영속화해 새 인스턴스에서도 복원한다", () => {
  const fake = createFakeStorage({
    "office.usage.v1": JSON.stringify({ "2026-08-03": createPendingDay() }),
  });
  const options = { now: () => new Date("2026-08-03T12:00:00+09:00") };
  const storage = createUsageStorage(fake, options);

  assert.equal(storage.repriceDay(resolveFuturePricing, 1_400, "2026-08-03"), true);

  const reloaded = createUsageStorage(fake, options).loadDay("2026-08-03");
  assert.equal(reloaded.modelUsage["openai:future-model"].pricingStatus, "priced");
  assert.ok(Math.abs(reloaded.modelUsage["openai:future-model"].costUsd - 0.0012) < 1e-15);
  assert.ok(Math.abs(reloaded.costUsd - 0.0032) < 1e-15);
  assert.ok(Math.abs(reloaded.costKrw - 4.48) < 1e-12);
});

test("모델별 내역이 없는 기존 일일 합계는 재가격 산정으로 0원이 되지 않는다", () => {
  const legacyDay = {
    date: "2026-08-03",
    inputTokens: 1_000,
    outputTokens: 100,
    cachedInputTokens: 0,
    totalTokens: 1_100,
    costUsd: 0.008,
    costKrw: 11.2,
    modelUsage: {},
  };

  const repriced = repriceUsageDay(legacyDay, resolveFuturePricing, 1_400);

  assert.equal(repriced.costUsd, 0.008);
  assert.equal(repriced.costKrw, 11.2);
  assert.equal(repriced.totalTokens, 1_100);
});

test("usage가 빈 pending 모델은 제거하고 재가격 중 예외를 내지 않는다", () => {
  const day = {
    date: "2026-08-03",
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    totalTokens: 0,
    costUsd: null,
    costKrw: null,
    modelUsage: {
      "openai:future-model": {
        providerId: "openai",
        model: "future-model",
        pricingStatus: "pending",
        usage: {},
        costUsd: null,
        costKrw: null,
      },
    },
  };

  assert.doesNotThrow(() => repriceUsageDay(day, resolveFuturePricing, 1_400));
  const repriced = repriceUsageDay(day, resolveFuturePricing, 1_400);
  assert.deepEqual(repriced.modelUsage, {});
  assert.equal(repriced.costUsd, 0);
  assert.equal(repriced.costKrw, 0);
});

test("실패 pending과 다른 인스턴스 성공 기록을 repriceDay가 병합해 보존한다", () => {
  const map = new Map();
  let failWrites = true;
  const shared = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error("일시 실패");
      map.set(key, String(value));
    },
  };
  const options = { now: () => new Date("2026-08-03T12:00:00+09:00") };
  const pendingStorage = createUsageStorage(shared, options);
  const otherStorage = createUsageStorage(shared, options);

  assert.equal(pendingStorage.record({
    providerId: "openai",
    model: "future-model",
    pricingStatus: "pending",
    usage: { ...pendingUsage, inputTokens: 10, outputTokens: 0, totalTokens: 10 },
    costUsd: null,
    costKrw: null,
  }), false);

  failWrites = false;
  assert.equal(otherStorage.record({
    providerId: "google",
    model: "gemini-2.5-pro",
    pricingStatus: "priced",
    usage: { inputTokens: 20, outputTokens: 0, cachedInputTokens: 0, totalTokens: 20 },
    costUsd: 0.02,
    costKrw: 28,
  }), true);
  assert.equal(pendingStorage.repriceDay(resolveFuturePricing, 1_400, "2026-08-03"), true);

  const reloaded = createUsageStorage(shared, options).loadDay("2026-08-03");
  assert.equal(reloaded.totalTokens, 30);
  assert.equal(reloaded.modelUsage["openai:future-model"].pricingStatus, "priced");
  assert.ok(Math.abs(reloaded.costUsd - 0.02001) < 1e-15);
  assert.ok(Math.abs(reloaded.costKrw - 28.014) < 1e-12);
  assert.deepEqual(Object.keys(reloaded.modelUsage).sort(), [
    "google:gemini-2.5-pro",
    "openai:future-model",
  ]);
});
