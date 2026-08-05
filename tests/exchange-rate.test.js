import test from "node:test";
import assert from "node:assert/strict";

import {
  createExchangeRateStorage,
  fetchUsdKrwRate,
} from "../src/services/exchange-rate-service.js";

function createFakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    map,
  };
}

test("Frankfurter의 최신 USD/KRW 환율을 검증해 반환한다", async () => {
  let requestedUrl = null;
  const result = await fetchUsdKrwRate(async (url) => {
    requestedUrl = url;
    return {
      ok: true,
      json: async () => ({ date: "2026-08-02", base: "USD", quote: "KRW", rate: 1436.53 }),
    };
  });

  assert.equal(requestedUrl, "https://api.frankfurter.dev/v2/rate/USD/KRW");
  assert.deepEqual(result, { date: "2026-08-02", rate: 1436.53 });
});

test("잘못된 환율 응답과 HTTP 실패를 거부한다", async () => {
  await assert.rejects(
    () => fetchUsdKrwRate(async () => ({ ok: false, status: 503 })),
    /환율/,
  );
  await assert.rejects(
    () => fetchUsdKrwRate(async () => ({ ok: true, json: async () => ({ date: "", rate: -1 }) })),
    /환율/,
  );
  await assert.rejects(
    () => fetchUsdKrwRate(async () => ({
      ok: true,
      json: async () => ({ date: "2026-08-02", base: "EUR", quote: "KRW", rate: 1_436.53 }),
    })),
    /USD.*KRW|환율/,
  );
  await assert.rejects(
    () => fetchUsdKrwRate(async () => ({
      ok: true,
      json: async () => ({ date: "2026-08-02", base: "USD", quote: "JPY", rate: 1_436.53 }),
    })),
    /USD.*KRW|환율/,
  );
  await assert.rejects(
    () => fetchUsdKrwRate(async () => ({
      ok: true,
      json: async () => ({ date: "2026-08-02", quote: "KRW", rate: 1_436.53 }),
    })),
    /USD.*KRW|환율/,
  );
  await assert.rejects(
    () => fetchUsdKrwRate(async () => ({
      ok: true,
      json: async () => ({ date: "2026-08-02", base: "USD", rate: 1_436.53 }),
    })),
    /USD.*KRW|환율/,
  );
});

test("마지막 정상 환율을 저장해 네트워크 실패 때 다시 쓸 수 있다", () => {
  const fake = createFakeStorage();
  const storage = createExchangeRateStorage(fake);
  const rate = { date: "2026-08-02", rate: 1436.53 };

  assert.equal(storage.save(rate), true);
  assert.deepEqual(storage.load(), rate);
  assert.ok(fake.map.has("office.exchange-rate.v1"));
  assert.equal(createExchangeRateStorage(createFakeStorage({ "office.exchange-rate.v1": "{" })).load(), null);
});

test("환율 캐시는 실제 존재하며 오늘 이전인 날짜만 저장한다", () => {
  const fake = createFakeStorage();
  const storage = createExchangeRateStorage(fake, {
    now: () => new Date("2026-08-03T00:00:00.000Z"),
  });

  assert.equal(storage.save({ date: "2026-08-02", rate: 1_436.53 }), true);
  assert.equal(storage.save({ date: "2026-02-30", rate: 1_436.53 }), false);
  assert.equal(storage.save({ date: "2026-08-04", rate: 1_436.53 }), false);
});

test("환율 캐시는 7일까지 허용하고 8일 이상 지난 값은 거부한다", () => {
  const now = () => new Date("2026-08-03T00:00:00.000Z");
  const sevenDaysOld = createExchangeRateStorage(createFakeStorage({
    "office.exchange-rate.v1": JSON.stringify({ date: "2026-07-27", rate: 1_436.53 }),
  }), { now });
  const eightDaysOld = createExchangeRateStorage(createFakeStorage({
    "office.exchange-rate.v1": JSON.stringify({ date: "2026-07-26", rate: 1_436.53 }),
  }), { now });
  const impossibleDate = createExchangeRateStorage(createFakeStorage({
    "office.exchange-rate.v1": JSON.stringify({ date: "2026-02-30", rate: 1_436.53 }),
  }), { now });
  const futureDate = createExchangeRateStorage(createFakeStorage({
    "office.exchange-rate.v1": JSON.stringify({ date: "2026-08-04", rate: 1_436.53 }),
  }), { now });

  assert.deepEqual(sevenDaysOld.load(), { date: "2026-07-27", rate: 1_436.53 });
  assert.equal(eightDaysOld.load(), null);
  assert.equal(impossibleDate.load(), null);
  assert.equal(futureDate.load(), null);
});

test("네트워크 환율 응답도 실재 날짜와 7일 이내 정책을 적용한다", async () => {
  const options = { now: () => new Date("2026-08-03T00:00:00.000Z") };
  const fetchRate = (date) => fetchUsdKrwRate(async () => ({
    ok: true,
    json: async () => ({ date, base: "USD", quote: "KRW", rate: 1_436.53 }),
  }), options);

  assert.deepEqual(await fetchRate("2026-07-27"), { date: "2026-07-27", rate: 1_436.53 });
  await assert.rejects(() => fetchRate("2026-02-30"), /환율/);
  await assert.rejects(() => fetchRate("2026-08-04"), /환율/);
  await assert.rejects(() => fetchRate("2026-07-26"), /환율/);
});
