import { findPath, meetingSeats, randomWalkableNear } from "../domain/pathfinding.js";
import { characterDepth } from "./character-depth.js";

const WALK_SPEED = 3.4;
const FRAME_INTERVAL_MS = 150;
const IDLE_MIN_MS = 2600;
const IDLE_EXTRA_MS = 4800;
const WANDER_RADIUS_CELLS = 4;

export function moveToward(current, target, maxDistance) {
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= maxDistance || distance === 0) {
    return { x: target.x, y: target.y, arrived: true };
  }
  return {
    x: current.x + (dx / distance) * maxDistance,
    y: current.y + (dy / distance) * maxDistance,
    arrived: false,
  };
}

export function frameIndexAt(elapsedMs, frameCount, intervalMs = FRAME_INTERVAL_MS) {
  if (frameCount <= 1) return 0;
  return Math.floor(Math.max(elapsedMs, 0) / intervalMs) % frameCount;
}

export function createCharacterAnimator(root, { now = () => performance.now() } = {}) {
  const runtime = new Map();
  const elements = new Map();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let context = { meetingActive: false, participantIds: [] };
  let rafId = null;
  let lastTime = null;

  function ensureLoop() {
    if (rafId === null && elements.size > 0 && !reducedMotion.matches) {
      lastTime = null;
      rafId = requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function assignedSeats() {
    if (!context.meetingActive) return new Map();
    const seats = meetingSeats(context.participantIds.length);
    return new Map(context.participantIds.map((id, index) => [id, seats[index] ?? seats[0]]));
  }

  function applyToElement(id, item) {
    const el = elements.get(id);
    if (!el) return;
    el.style.setProperty("--x", `${item.x}%`);
    el.style.setProperty("--y", `${item.y}%`);
    el.style.zIndex = `${characterDepth(item.y, el.dataset.front === "true")}`;

    const walking = item.path.length > 0 && item.hasWalk;
    el.classList.toggle("is-walking", walking);
    // 자리에 있는 동안만 앉은 그림을 쓴다. 걷기 시작하면 걷는 띠로 넘긴다.
    el.classList.toggle("is-sitting", item.hasSit && !walking);
    const walkEl = el.querySelector(".character-walk");
    if (walkEl && walking) {
      const frame = frameIndexAt(now() - item.walkStart, item.walkFrames);
      walkEl.style.backgroundPositionX = item.walkFrames > 1
        ? `${(frame / (item.walkFrames - 1)) * 100}%`
        : "0%";
      const movingRight = item.facing === "right";
      walkEl.classList.toggle(
        "is-flipped",
        (item.spriteFacing === "left" && movingRight) || (item.spriteFacing === "right" && !movingRight),
      );
    }
  }

  function startPath(item, destination, time) {
    const path = findPath(item, destination);
    if (!path || path.length === 0) return false;
    item.path = path;
    item.walkStart = time;
    return true;
  }

  function tick(time) {
    if (lastTime === null) lastTime = time;
    const delta = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;
    const seats = assignedSeats();

    for (const [id, item] of runtime) {
      const el = elements.get(id);
      if (!el) continue;

      if (el.classList.contains("is-selected") || el.matches(":hover")) {
        item.path = [];
        item.waitUntil = time + IDLE_MIN_MS;
        applyToElement(id, item);
        continue;
      }

      if (!item.hasWalk) {
        applyToElement(id, item);
        continue;
      }

      const seat = seats.get(id) ?? null;
      const seatKey = seat ? `${seat.x.toFixed(2)},${seat.y.toFixed(2)}` : null;
      if (seatKey && item.seatKey !== seatKey) {
        item.seatKey = seatKey;
        startPath(item, seat, time);
      }
      if (!seatKey && item.seatKey) {
        item.seatKey = null;
        startPath(item, item.home, time);
      }

      if (item.path.length === 0) {
        // 자리가 있는 사람은 돌아다니지 않는다. 회의 때만 일어난다.
        if (!seat && !item.hasSit && time >= item.waitUntil) {
          startPath(item, randomWalkableNear(item.home, WANDER_RADIUS_CELLS), time);
        }
      } else {
        const waypoint = item.path[0];
        const step = moveToward(item, waypoint, WALK_SPEED * delta);
        if (Math.abs(waypoint.x - item.x) > 0.05) {
          item.facing = waypoint.x >= item.x ? "right" : "left";
        }
        item.x = step.x;
        item.y = step.y;
        if (step.arrived) {
          item.path.shift();
          if (item.path.length === 0) {
            item.waitUntil = time + IDLE_MIN_MS + Math.random() * IDLE_EXTRA_MS;
          }
        }
      }
      applyToElement(id, item);
    }

    rafId = elements.size > 0 && !reducedMotion.matches ? requestAnimationFrame(tick) : null;
  }

  function sync({ characters = [], meetingActive = false, participantIds = [] } = {}) {
    context = { meetingActive, participantIds };

    elements.clear();
    for (const el of root.querySelectorAll(".office-character[data-employee-id]")) {
      elements.set(el.dataset.employeeId, el);
    }

    const seen = new Set();
    characters.forEach((character, index) => {
      seen.add(character.id);
      const existing = runtime.get(character.id);
      if (existing) {
        existing.home = { ...character.position };
        existing.hasWalk = Boolean(character.walkSprite);
        existing.hasSit = Boolean(character.sitSprite);
        existing.walkFrames = character.walkSprite?.frames ?? 1;
        existing.spriteFacing = character.walkSprite?.facing ?? "left";
      } else {
        runtime.set(character.id, {
          x: character.position.x,
          y: character.position.y,
          home: { ...character.position },
          path: [],
          seatKey: null,
          facing: "left",
          waitUntil: now() + IDLE_MIN_MS + index * 900 + Math.random() * IDLE_EXTRA_MS,
          walkStart: 0,
          hasWalk: Boolean(character.walkSprite),
          hasSit: Boolean(character.sitSprite),
          walkFrames: character.walkSprite?.frames ?? 1,
          spriteFacing: character.walkSprite?.facing ?? "left",
        });
      }
    });
    for (const id of [...runtime.keys()]) {
      if (!seen.has(id)) runtime.delete(id);
    }

    if (reducedMotion.matches) {
      stopLoop();
      return;
    }
    for (const [id, item] of runtime) {
      applyToElement(id, item);
    }
    ensureLoop();
  }

  return Object.freeze({
    sync,
    stop: stopLoop,
  });
}
