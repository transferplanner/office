import test from "node:test";
import assert from "node:assert/strict";

import {
  formatRemainingLabel,
  isScheduleDue,
  MIN_LEAD_TIME_MS,
  validateScheduleTime,
} from "../src/domain/meeting-schedule.js";
import { createScheduleStorage } from "../src/services/schedule-storage.js";

const NOW = 1_800_000_000_000;

test("예약 시간은 현재 이후만 허용한다", () => {
  assert.equal(validateScheduleTime(NOW + MIN_LEAD_TIME_MS + 1000, NOW), null);
  assert.match(validateScheduleTime(NOW - 1000, NOW), /이후 시간/);
  assert.match(validateScheduleTime(NaN, NOW), /선택해 주세요/);
});

test("예약 시간이 지나면 시작 대상으로 판정한다", () => {
  assert.equal(isScheduleDue(NOW - 1, NOW), true);
  assert.equal(isScheduleDue(NOW + 60_000, NOW), false);
  assert.equal(isScheduleDue(null, NOW), false);
});

test("남은 시간 표기는 분과 시간 단위로 나뉜다", () => {
  assert.equal(formatRemainingLabel(-100), "곧 시작");
  assert.equal(formatRemainingLabel(5 * 60000), "5분 후");
  assert.equal(formatRemainingLabel(60 * 60000), "1시간 후");
  assert.equal(formatRemainingLabel(90 * 60000), "1시간 30분 후");
});

test("예약을 저장하고 복원하고 지운다", () => {
  const map = new Map();
  const storage = createScheduleStorage({
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  });

  assert.equal(storage.load(), null);
  assert.equal(storage.save(NOW), true);
  assert.equal(storage.load(), NOW);
  assert.equal(storage.clear(), true);
  assert.equal(storage.load(), null);

  map.set("office.meeting-schedule", "{broken");
  assert.equal(storage.load(), null);
});
