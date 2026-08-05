import test from "node:test";
import assert from "node:assert/strict";

import { frameIndexAt, moveToward } from "../src/view/character-animator.js";
import { walkSprites, walkSpriteFor } from "../src/data/sprite-sheets.js";

test("목표를 향해 일정 거리만큼 이동하고 도착을 판정한다", () => {
  const step = moveToward({ x: 0, y: 0 }, { x: 10, y: 0 }, 4);
  const arrived = moveToward({ x: 9, y: 0 }, { x: 10, y: 0 }, 4);
  const stay = moveToward({ x: 5, y: 5 }, { x: 5, y: 5 }, 4);

  assert.equal(step.x, 4);
  assert.equal(step.arrived, false);
  assert.equal(arrived.x, 10);
  assert.equal(arrived.arrived, true);
  assert.equal(stay.arrived, true);
});

test("걷기 프레임은 시간에 따라 순환한다", () => {
  assert.equal(frameIndexAt(0, 4, 100), 0);
  assert.equal(frameIndexAt(150, 4, 100), 1);
  assert.equal(frameIndexAt(450, 4, 100), 0);
  assert.equal(frameIndexAt(500, 1, 100), 0);
});

test("걷기 스프라이트 메타데이터가 유효하다", () => {
  for (const [id, sheet] of Object.entries(walkSprites)) {
    assert.ok(sheet.src.startsWith("assets/sprites/"), `${id} 경로`);
    assert.ok(sheet.frames >= 2, `${id} 프레임 수`);
    assert.ok(sheet.frameWidth > 0 && sheet.frameHeight > 0, `${id} 크기`);
    assert.ok(["left", "right"].includes(sheet.facing), `${id} 방향`);
  }
});

test("복제 직원도 원본 걷기 스프라이트를 쓴다", () => {
  assert.equal(walkSpriteFor({ id: "jinwoo--2", baseEmployeeId: "jinwoo" }), walkSprites.jinwoo);
  assert.equal(walkSpriteFor({ id: "unknown-employee" }), null);
  assert.equal(walkSpriteFor(null), null);
});
