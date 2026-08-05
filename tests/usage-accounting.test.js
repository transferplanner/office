import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateUsageCost,
  createDashboardMetrics,
  normalizeUsage,
} from "../src/domain/metrics.js";
import { getModelPricing } from "../src/data/model-pricing.js";
import { createUsageStorage } from "../src/services/usage-storage.js";

function createFakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    map,
  };
}

test("OpenAI 응답의 입력·출력·캐시 토큰을 공통 사용량으로 정규화한다", () => {
  assert.deepEqual(normalizeUsage("openai", {
    prompt_tokens: 1_200,
    completion_tokens: 300,
    total_tokens: 1_500,
    prompt_tokens_details: { cached_tokens: 400 },
  }), {
    inputTokens: 1_200,
    outputTokens: 300,
    cachedInputTokens: 400,
    cacheCreationInputTokens: 0,
    cacheCreation5mInputTokens: 0,
    cacheCreation1hInputTokens: 0,
    cacheReadInputTokens: 0,
    totalTokens: 1_500,
  });
});

test("Anthropic 응답의 캐시 생성·읽기 토큰을 입력 사용량에 포함한다", () => {
  assert.deepEqual(normalizeUsage("anthropic", {
    input_tokens: 900,
    output_tokens: 100,
    cache_creation_input_tokens: 200,
    cache_read_input_tokens: 300,
  }), {
    inputTokens: 1_400,
    outputTokens: 100,
    cachedInputTokens: 500,
    cacheCreationInputTokens: 200,
    cacheCreation5mInputTokens: 0,
    cacheCreation1hInputTokens: 0,
    cacheReadInputTokens: 300,
    totalTokens: 1_500,
  });
});

test("Google 응답의 usageMetadata를 공통 사용량으로 정규화한다", () => {
  assert.deepEqual(normalizeUsage("google", {
    promptTokenCount: 700,
    candidatesTokenCount: 120,
    totalTokenCount: 820,
    cachedContentTokenCount: 250,
  }), {
    inputTokens: 700,
    outputTokens: 120,
    cachedInputTokens: 250,
    cacheCreationInputTokens: 0,
    cacheCreation5mInputTokens: 0,
    cacheCreation1hInputTokens: 0,
    cacheReadInputTokens: 0,
    totalTokens: 820,
  });
});

test("사용량 필드가 없거나 음수·문자열이면 0으로 정규화한다", () => {
  assert.deepEqual(normalizeUsage("openai", {
    prompt_tokens: -1,
    completion_tokens: "100",
    total_tokens: Number.NaN,
  }), {
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    cacheCreationInputTokens: 0,
    cacheCreation5mInputTokens: 0,
    cacheCreation1hInputTokens: 0,
    cacheReadInputTokens: 0,
    totalTokens: 0,
  });
  assert.throws(() => normalizeUsage("unknown", {}), /지원하지 않는 제공자/);
});

test("모델 단가와 환율로 캐시 할인까지 반영한 실제 비용을 계산한다", () => {
  const cost = calculateUsageCost(
    {
      inputTokens: 1_000,
      outputTokens: 200,
      cachedInputTokens: 400,
      totalTokens: 1_200,
    },
    {
      inputPerMillionUsd: 5,
      outputPerMillionUsd: 15,
      cachedInputPerMillionUsd: 0.5,
    },
    1_400,
  );

  assert.ok(Math.abs(cost.costUsd - 0.0062) < Number.EPSILON);
  assert.ok(Math.abs(cost.costKrw - 8.68) < 1e-12);
});

test("비용 계산은 잘못된 토큰·단가·환율을 거부한다", () => {
  const usage = { inputTokens: 1, outputTokens: 1, cachedInputTokens: 0, totalTokens: 2 };
  const pricing = { inputPerMillionUsd: 1, outputPerMillionUsd: 1, cachedInputPerMillionUsd: 0 };

  assert.throws(() => calculateUsageCost({ ...usage, inputTokens: -1 }, pricing, 1_400), /사용량/);
  assert.throws(() => calculateUsageCost(usage, { ...pricing, outputPerMillionUsd: -1 }, 1_400), /단가/);
  assert.throws(() => calculateUsageCost(usage, pricing, 0), /환율/);
});

test("환율이 미확정이어도 USD 비용은 계산하고 원화 비용은 미확정으로 둔다", () => {
  const cost = calculateUsageCost(
    {
      inputTokens: 1_000,
      outputTokens: 200,
      cachedInputTokens: 0,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 0,
      totalTokens: 1_200,
    },
    {
      inputPerMillionUsd: 5,
      outputPerMillionUsd: 15,
      cachedInputPerMillionUsd: 0.5,
    },
    null,
  );

  assert.ok(Math.abs(cost.costUsd - 0.008) < Number.EPSILON);
  assert.equal(cost.costKrw, null);
});

test("Anthropic 캐시 생성은 1.25배, 캐시 읽기는 0.1배 입력 단가로 계산한다", () => {
  const usage = normalizeUsage("anthropic", {
    input_tokens: 1_000,
    output_tokens: 100,
    cache_creation_input_tokens: 200,
    cache_read_input_tokens: 300,
  });
  const cost = calculateUsageCost(
    usage,
    {
      inputPerMillionUsd: 4,
      outputPerMillionUsd: 12,
      cachedInputPerMillionUsd: 0.4,
    },
    1_400,
  );

  // (일반 입력 1000*4) + (캐시 생성 200*4*1.25)
  // + (캐시 읽기 300*4*0.1) + (출력 100*12) = $0.00632
  assert.ok(Math.abs(cost.costUsd - 0.00632) < 1e-15);
  assert.ok(Math.abs(cost.costKrw - 8.848) < 1e-12);
});

test("Anthropic 5분·1시간 캐시 생성 토큰을 분리해 1.25배·2배 비용을 계산한다", () => {
  const usage = normalizeUsage("anthropic", {
    input_tokens: 1_000,
    output_tokens: 100,
    cache_creation: {
      ephemeral_5m_input_tokens: 200,
      ephemeral_1h_input_tokens: 100,
    },
    cache_read_input_tokens: 300,
  });

  assert.deepEqual(usage, {
    inputTokens: 1_600,
    outputTokens: 100,
    cachedInputTokens: 600,
    cacheCreationInputTokens: 300,
    cacheCreation5mInputTokens: 200,
    cacheCreation1hInputTokens: 100,
    cacheReadInputTokens: 300,
    totalTokens: 1_700,
  });

  const cost = calculateUsageCost(usage, {
    inputPerMillionUsd: 4,
    outputPerMillionUsd: 12,
    cachedInputPerMillionUsd: 0.4,
  }, 1_400);

  assert.ok(Math.abs(cost.costUsd - 0.00712) < 1e-15);
  assert.ok(Math.abs(cost.costKrw - 9.968) < 1e-12);
});

test("같은 날짜의 제공자별 사용량과 비용을 누적해 저장한다", () => {
  const fake = createFakeStorage();
  const storage = createUsageStorage(fake, { now: () => new Date("2026-08-03T03:00:00.000Z") });

  storage.record({
    providerId: "openai",
    model: "gpt-5",
    usage: { inputTokens: 100, outputTokens: 20, cachedInputTokens: 10, totalTokens: 120 },
    costUsd: 0.01,
    costKrw: 14,
  });
  storage.record({
    providerId: "anthropic",
    model: "claude-sonnet",
    usage: { inputTokens: 50, outputTokens: 30, cachedInputTokens: 0, totalTokens: 80 },
    costUsd: 0.02,
    costKrw: 28,
  });

  assert.deepEqual(storage.loadDay("2026-08-03"), {
    date: "2026-08-03",
    inputTokens: 150,
    outputTokens: 50,
    cachedInputTokens: 10,
    totalTokens: 200,
    costUsd: 0.03,
    costKrw: 42,
    modelUsage: {
      "openai:gpt-5": {
        providerId: "openai",
        model: "gpt-5",
        pricingStatus: "priced",
        usage: { inputTokens: 100, outputTokens: 20, cachedInputTokens: 10, totalTokens: 120 },
        costUsd: 0.01,
        costKrw: 14,
      },
      "anthropic:claude-sonnet": {
        providerId: "anthropic",
        model: "claude-sonnet",
        pricingStatus: "priced",
        usage: { inputTokens: 50, outputTokens: 30, cachedInputTokens: 0, totalTokens: 80 },
        costUsd: 0.02,
        costKrw: 28,
      },
    },
  });
  assert.ok(fake.map.has("office.usage.v1"));
});

test("한국 시간 날짜가 바뀌면 전날 사용량과 오늘 사용량을 분리한다", () => {
  let current = new Date("2026-08-03T00:30:00+09:00");
  const storage = createUsageStorage(createFakeStorage(), { now: () => current });
  const entry = {
    providerId: "google",
    model: "gemini-2.5-pro",
    usage: { inputTokens: 10, outputTokens: 5, cachedInputTokens: 0, totalTokens: 15 },
    costUsd: 0.001,
    costKrw: 1.4,
  };

  storage.record(entry);
  current = new Date("2026-08-04T00:30:00+09:00");
  storage.record(entry);

  assert.equal(storage.loadDay("2026-08-03").totalTokens, 15);
  assert.equal(storage.loadDay("2026-08-04").totalTokens, 15);
});

test("손상된 저장값은 빈 일일 사용량으로 복구하고 저장 실패를 알린다", () => {
  const brokenData = createUsageStorage(createFakeStorage({ "office.usage.v1": "{" }), {
    now: () => new Date("2026-08-03T00:00:00.000Z"),
  });
  const brokenStorage = createUsageStorage({
    getItem: () => null,
    setItem: () => { throw new Error("용량 초과"); },
  }, { now: () => new Date("2026-08-03T00:00:00.000Z") });

  assert.deepEqual(brokenData.loadDay("2026-08-03"), {
    date: "2026-08-03",
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    totalTokens: 0,
    costUsd: 0,
    costKrw: 0,
    modelUsage: {},
  });
  assert.equal(brokenStorage.record({
    providerId: "openai",
    model: "gpt-5",
    usage: { inputTokens: 1, outputTokens: 1, cachedInputTokens: 0, totalTokens: 2 },
    costUsd: 0.001,
    costKrw: 1.4,
  }), false);
});

test("알 수 없는 모델은 가격 미확정 상태와 모델별 토큰을 보존한다", () => {
  const storage = createUsageStorage(createFakeStorage(), {
    now: () => new Date("2026-08-03T12:00:00+09:00"),
  });
  const usage = {
    inputTokens: 321,
    outputTokens: 45,
    cachedInputTokens: 20,
    cacheCreationInputTokens: 0,
    cacheReadInputTokens: 0,
    totalTokens: 366,
  };
  const pricing = getModelPricing("openai", "future-model");

  assert.equal(pricing, null);

  assert.equal(storage.record({
    providerId: "openai",
    model: "future-model",
    pricingStatus: pricing ? "priced" : "pending",
    usage,
    costUsd: null,
    costKrw: null,
  }), true);

  const day = storage.loadDay("2026-08-03");
  assert.equal(day.totalTokens, 366);
  assert.deepEqual(day.modelUsage["openai:future-model"], {
    providerId: "openai",
    model: "future-model",
    pricingStatus: "pending",
    usage,
    costUsd: null,
    costKrw: null,
  });
});

test("환율 미확정 비용은 USD만 누적하고 원화 합계를 미확정으로 보존한다", () => {
  const storage = createUsageStorage(createFakeStorage(), {
    now: () => new Date("2026-08-03T12:00:00+09:00"),
  });

  const usage = {
    inputTokens: 1_000,
    outputTokens: 100,
    cachedInputTokens: 0,
    cacheCreationInputTokens: 0,
    cacheReadInputTokens: 0,
    totalTokens: 1_100,
  };

  storage.record({
    providerId: "anthropic",
    model: "claude-sonnet-5",
    pricingStatus: "priced",
    usage,
    costUsd: 0.002,
    costKrw: 2.8,
  });
  storage.record({
    providerId: "anthropic",
    model: "claude-sonnet-5",
    pricingStatus: "priced",
    usage,
    costUsd: 0.003,
    costKrw: null,
  });

  const day = storage.loadDay("2026-08-03");
  assert.equal(day.costUsd, 0.005);
  assert.equal(day.costKrw, null);
  assert.equal(day.totalTokens, 2_200);
  assert.equal(day.modelUsage["anthropic:claude-sonnet-5"].costUsd, 0.005);
  assert.equal(day.modelUsage["anthropic:claude-sonnet-5"].costKrw, null);
  assert.equal(day.modelUsage["anthropic:claude-sonnet-5"].usage.totalTokens, 2_200);
});

test("영속 저장이 실패해도 현재 세션의 인메모리 누적은 유지한다", () => {
  const storage = createUsageStorage({
    getItem: () => null,
    setItem: () => { throw new Error("용량 초과"); },
  }, { now: () => new Date("2026-08-03T12:00:00+09:00") });
  const usage = {
    inputTokens: 10,
    outputTokens: 5,
    cachedInputTokens: 0,
    cacheCreationInputTokens: 0,
    cacheReadInputTokens: 0,
    totalTokens: 15,
  };

  assert.equal(storage.record({
    providerId: "google",
    model: "gemini-2.5-pro",
    pricingStatus: "priced",
    usage,
    costUsd: 0.001,
    costKrw: 1.4,
  }), false);
  assert.equal(storage.record({
    providerId: "google",
    model: "gemini-2.5-pro",
    pricingStatus: "priced",
    usage: {
      ...usage,
      inputTokens: 20,
      outputTokens: 10,
      totalTokens: 30,
    },
    costUsd: 0.002,
    costKrw: 2.8,
  }), false);

  assert.deepEqual(storage.loadDay("2026-08-03"), {
    date: "2026-08-03",
    inputTokens: 30,
    outputTokens: 15,
    cachedInputTokens: 0,
    totalTokens: 45,
    costUsd: 0.003,
    costKrw: 4.2,
    modelUsage: {
      "google:gemini-2.5-pro": {
        providerId: "google",
        model: "gemini-2.5-pro",
        pricingStatus: "priced",
        usage: {
          ...usage,
          inputTokens: 30,
          outputTokens: 15,
          totalTokens: 45,
        },
        costUsd: 0.003,
        costKrw: 4.2,
      },
    },
  });
});

test("저장된 modelUsage의 null·배열·손상 항목을 제거하고 대시보드 입력을 안전하게 만든다", () => {
  const fake = createFakeStorage({
    "office.usage.v1": JSON.stringify({
      "2026-08-03": {
        date: "2026-08-03",
        inputTokens: 100,
        outputTokens: 20,
        cachedInputTokens: 0,
        totalTokens: 120,
        costUsd: 1,
        costKrw: 1_400,
        modelUsage: {
          "openai:gpt-5": {
            providerId: "openai",
            model: "gpt-5",
            pricingStatus: "priced",
            usage: { inputTokens: 100, outputTokens: 20, cachedInputTokens: 0, totalTokens: 120 },
            costUsd: 1,
            costKrw: 1_400,
          },
          "openai:null": null,
          "openai:array": [],
          "openai:string": "손상",
          "openai:empty": {},
        },
      },
    }),
  });

  const day = createUsageStorage(fake).loadDay("2026-08-03");

  assert.deepEqual(Object.keys(day.modelUsage), ["openai:gpt-5"]);
  assert.doesNotThrow(() => createDashboardMetrics({
    employees: [],
    projectTeams: [],
    todayUsage: day,
    budgetKrw: 20_000,
  }));
  assert.deepEqual(createDashboardMetrics({
    employees: [],
    projectTeams: [],
    todayUsage: day,
    budgetKrw: 20_000,
  })[2], {
    label: "오늘 사용량",
    value: "₩1,400",
    detail: "예산의 7%",
  });
});

test("같은 영속 저장소를 쓰는 두 인스턴스가 번갈아 기록해도 합계를 잃지 않는다", () => {
  const fake = createFakeStorage();
  const options = { now: () => new Date("2026-08-03T12:00:00+09:00") };
  const first = createUsageStorage(fake, options);
  const second = createUsageStorage(fake, options);
  const makeEntry = (providerId, model, multiplier) => ({
    providerId,
    model,
    pricingStatus: "priced",
    usage: {
      inputTokens: 100 * multiplier,
      outputTokens: 20 * multiplier,
      cachedInputTokens: 0,
      totalTokens: 120 * multiplier,
    },
    costUsd: 0.01 * multiplier,
    costKrw: 14 * multiplier,
  });

  assert.equal(first.record(makeEntry("openai", "gpt-5", 1)), true);
  assert.equal(second.record(makeEntry("anthropic", "claude-sonnet-5", 2)), true);
  assert.equal(first.record(makeEntry("google", "gemini-2.5-pro", 3)), true);

  const reloaded = createUsageStorage(fake, options).loadDay("2026-08-03");
  assert.deepEqual({
    inputTokens: reloaded.inputTokens,
    outputTokens: reloaded.outputTokens,
    totalTokens: reloaded.totalTokens,
    costUsd: reloaded.costUsd,
    costKrw: reloaded.costKrw,
    models: Object.keys(reloaded.modelUsage).sort(),
  }, {
    inputTokens: 600,
    outputTokens: 120,
    totalTokens: 720,
    costUsd: 0.06,
    costKrw: 84,
    models: [
      "anthropic:claude-sonnet-5",
      "google:gemini-2.5-pro",
      "openai:gpt-5",
    ],
  });
});

test("실패한 인메모리 기록과 다른 인스턴스의 성공 기록을 다음 성공 때 병합한다", () => {
  const map = new Map();
  let shouldFail = true;
  const shared = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      if (shouldFail) throw new Error("일시 실패");
      map.set(key, String(value));
    },
  };
  const options = { now: () => new Date("2026-08-03T12:00:00+09:00") };
  const pendingInstance = createUsageStorage(shared, options);
  const successfulInstance = createUsageStorage(shared, options);
  const entry = (providerId, model, tokens, costUsd, costKrw) => ({
    providerId,
    model,
    pricingStatus: "priced",
    usage: {
      inputTokens: tokens,
      outputTokens: 0,
      cachedInputTokens: 0,
      totalTokens: tokens,
    },
    costUsd,
    costKrw,
  });

  assert.equal(pendingInstance.record(entry("openai", "gpt-5", 10, 0.01, 14)), false);
  shouldFail = false;
  assert.equal(successfulInstance.record(entry("anthropic", "claude-sonnet-5", 20, 0.02, 28)), true);
  assert.equal(pendingInstance.record(entry("google", "gemini-2.5-pro", 30, 0.03, 42)), true);

  const reloaded = createUsageStorage(shared, options).loadDay("2026-08-03");
  assert.equal(reloaded.totalTokens, 60);
  assert.equal(reloaded.costUsd, 0.06);
  assert.equal(reloaded.costKrw, 84);
  assert.deepEqual(Object.keys(reloaded.modelUsage).sort(), [
    "anthropic:claude-sonnet-5",
    "google:gemini-2.5-pro",
    "openai:gpt-5",
  ]);
});

test("getItem과 setItem이 연속 실패해도 pending 연산을 중복 적용하지 않는다", () => {
  const storage = createUsageStorage({
    getItem: () => { throw new Error("읽기 실패"); },
    setItem: () => { throw new Error("쓰기 실패"); },
  }, { now: () => new Date("2026-08-03T12:00:00+09:00") });
  const entry = (tokens) => ({
    providerId: "openai",
    model: "gpt-5",
    pricingStatus: "priced",
    usage: {
      inputTokens: tokens,
      outputTokens: 0,
      cachedInputTokens: 0,
      totalTokens: tokens,
    },
    costUsd: tokens / 1_000,
    costKrw: tokens * 1.4,
  });

  assert.equal(storage.record(entry(10)), false);
  assert.equal(storage.record(entry(20)), false);

  const day = storage.loadDay("2026-08-03");
  assert.equal(day.inputTokens, 30);
  assert.equal(day.totalTokens, 30);
  assert.equal(day.costUsd, 0.03);
  assert.equal(day.costKrw, 42);
  assert.equal(day.modelUsage["openai:gpt-5"].usage.totalTokens, 30);
});

test("fresh loadDay는 다른 인스턴스가 기록한 최신 영속 값을 다시 읽는다", () => {
  const fake = createFakeStorage();
  const options = { now: () => new Date("2026-08-03T12:00:00+09:00") };
  const observing = createUsageStorage(fake, options);
  const writing = createUsageStorage(fake, options);

  assert.equal(observing.loadDay("2026-08-03").totalTokens, 0);
  assert.equal(writing.record({
    providerId: "google",
    model: "gemini-2.5-pro",
    pricingStatus: "priced",
    usage: { inputTokens: 20, outputTokens: 0, cachedInputTokens: 0, totalTokens: 20 },
    costUsd: 0.02,
    costKrw: 28,
  }), true);

  assert.equal(observing.loadDay("2026-08-03", { fresh: true }).totalTokens, 20);
  assert.deepEqual(
    Object.keys(observing.loadDay("2026-08-03", { fresh: true }).modelUsage),
    ["google:gemini-2.5-pro"],
  );
});
