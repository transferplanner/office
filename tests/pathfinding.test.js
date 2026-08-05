import test from "node:test";
import assert from "node:assert/strict";

import { employees } from "../src/data/office-data.js";
import { meetingSpot } from "../src/data/office-map.js";
import {
  findPath,
  isWalkablePoint,
  meetingSeats,
  nearestWalkableCell,
  randomWalkableNear,
  toCell,
} from "../src/domain/pathfinding.js";

test("모든 직원의 기본 위치는 걸을 수 있는 바닥이다", () => {
  for (const employee of employees) {
    assert.ok(
      isWalkablePoint(employee.defaultPosition),
      `${employee.name}의 자리 (${employee.defaultPosition.x}, ${employee.defaultPosition.y})`,
    );
  }
  assert.ok(isWalkablePoint(meetingSpot), "회의 지점");
});

test("벽과 책상은 걸을 수 없다", () => {
  assert.equal(isWalkablePoint({ x: 50, y: 10 }), false);
  assert.equal(isWalkablePoint({ x: 50, y: 38 }), false);
  assert.equal(isWalkablePoint({ x: 12, y: 70 }), false);
  assert.equal(isWalkablePoint({ x: 90, y: 80 }), false);
});

test("모든 직원 자리에서 회의 지점까지 길이 있고 경로는 바닥만 밟는다", () => {
  for (const employee of employees) {
    const path = findPath(employee.defaultPosition, meetingSpot);
    assert.ok(path && path.length > 0, `${employee.name} 경로 없음`);
    for (const waypoint of path) {
      assert.ok(isWalkablePoint(waypoint), `${employee.name} 경로가 장애물을 밟음`);
    }
    const last = path[path.length - 1];
    assert.ok(Math.hypot(last.x - meetingSpot.x, last.y - meetingSpot.y) < 6);
  }
});

test("막힌 곳이 목적지면 가장 가까운 바닥 칸으로 보정한다", () => {
  const blockedTarget = { x: 50, y: 38 };
  const cell = nearestWalkableCell(blockedTarget);
  assert.notDeepEqual(cell, toCell(blockedTarget));

  const path = findPath({ x: 49, y: 55 }, blockedTarget);
  assert.ok(path && path.every((waypoint) => isWalkablePoint(waypoint)));
});

test("배회 목표는 항상 걸을 수 있는 바닥이다", () => {
  for (const employee of employees) {
    for (const seedValue of [0, 0.3, 0.6, 0.99]) {
      const target = randomWalkableNear(employee.defaultPosition, 4, () => seedValue);
      assert.ok(isWalkablePoint(target), `${employee.name} 배회 목표`);
    }
  }
});

test("회의 자리는 서로 다른 바닥 칸으로 배정된다", () => {
  const seats = meetingSeats(4);
  assert.equal(seats.length, 4);
  const unique = new Set(seats.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`));
  assert.equal(unique.size, 4);
  for (const seat of seats) {
    assert.ok(isWalkablePoint(seat));
  }
});
