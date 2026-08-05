import { MAP_COLS, MAP_ROWS, meetingSpot, officeMap } from "../data/office-map.js";

export const CELL_WIDTH = 100 / MAP_COLS;
export const CELL_HEIGHT = 100 / MAP_ROWS;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const NEIGHBORS = Object.freeze([[0, -1], [0, 1], [-1, 0], [1, 0]]);

export function toCell(point) {
  return {
    col: clamp(Math.floor(point.x / CELL_WIDTH), 0, MAP_COLS - 1),
    row: clamp(Math.floor(point.y / CELL_HEIGHT), 0, MAP_ROWS - 1),
  };
}

export function cellCenter(cell) {
  return {
    x: (cell.col + 0.5) * CELL_WIDTH,
    y: (cell.row + 0.5) * CELL_HEIGHT,
  };
}

export function isWalkableCell(col, row) {
  return row >= 0 && row < MAP_ROWS && col >= 0 && col < MAP_COLS
    && officeMap[row][col] === ".";
}

export function isWalkablePoint(point) {
  const cell = toCell(point);
  return isWalkableCell(cell.col, cell.row);
}

export function nearestWalkableCell(point) {
  const start = toCell(point);
  if (isWalkableCell(start.col, start.row)) return start;

  const queue = [start];
  const visited = new Set([`${start.col},${start.row}`]);
  while (queue.length > 0) {
    const current = queue.shift();
    for (const [dc, dr] of NEIGHBORS) {
      const col = current.col + dc;
      const row = current.row + dr;
      if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) continue;
      const key = `${col},${row}`;
      if (visited.has(key)) continue;
      visited.add(key);
      if (isWalkableCell(col, row)) return { col, row };
      queue.push({ col, row });
    }
  }
  return start;
}

function simplify(points) {
  if (points.length <= 2) return points;
  const result = [points[0]];
  for (let index = 1; index < points.length - 1; index += 1) {
    const prev = result[result.length - 1];
    const next = points[index + 1];
    const current = points[index];
    const collinear = (current.x - prev.x) * (next.y - current.y)
      === (current.y - prev.y) * (next.x - current.x);
    if (!collinear) result.push(current);
  }
  result.push(points[points.length - 1]);
  return result;
}

// 시작점에서 도착점까지 걸을 수 있는 칸만 밟는 경유지 목록을 돌려준다. 길이 없으면 null.
export function findPath(fromPoint, toPoint) {
  const start = nearestWalkableCell(fromPoint);
  const goal = nearestWalkableCell(toPoint);
  const goalKey = `${goal.col},${goal.row}`;

  const cameFrom = new Map([[`${start.col},${start.row}`, null]]);
  const queue = [start];
  let found = `${start.col},${start.row}` === goalKey;

  while (queue.length > 0 && !found) {
    const current = queue.shift();
    for (const [dc, dr] of NEIGHBORS) {
      const col = current.col + dc;
      const row = current.row + dr;
      const key = `${col},${row}`;
      if (!isWalkableCell(col, row) || cameFrom.has(key)) continue;
      cameFrom.set(key, current);
      if (key === goalKey) {
        found = true;
        break;
      }
      queue.push({ col, row });
    }
  }
  if (!found) return null;

  const cells = [];
  let cursor = goal;
  while (cursor) {
    cells.push(cursor);
    cursor = cameFrom.get(`${cursor.col},${cursor.row}`);
  }
  cells.reverse();

  const waypoints = cells.map(cellCenter);
  const goalCenter = cellCenter(goal);
  if (isWalkablePoint(toPoint)) {
    waypoints[waypoints.length - 1] = { x: toPoint.x, y: toPoint.y };
  } else {
    waypoints[waypoints.length - 1] = goalCenter;
  }
  return simplify(waypoints);
}

export function randomWalkableNear(point, radiusCells = 4, random = Math.random) {
  const center = nearestWalkableCell(point);
  const candidates = [];
  for (let row = center.row - radiusCells; row <= center.row + radiusCells; row += 1) {
    for (let col = center.col - radiusCells; col <= center.col + radiusCells; col += 1) {
      if (isWalkableCell(col, row) && (col !== center.col || row !== center.row)) {
        candidates.push({ col, row });
      }
    }
  }
  if (candidates.length === 0) return cellCenter(center);
  return cellCenter(candidates[Math.floor(random() * candidates.length)]);
}

// 회의 지점 주변에서 가까운 순서로 걸을 수 있는 자리 목록을 돌려준다.
export function meetingSeats(count) {
  const start = nearestWalkableCell(meetingSpot);
  const seats = [];
  const visited = new Set([`${start.col},${start.row}`]);
  const queue = [start];
  while (queue.length > 0 && seats.length < count) {
    const current = queue.shift();
    seats.push(cellCenter(current));
    for (const [dc, dr] of NEIGHBORS) {
      const col = current.col + dc;
      const row = current.row + dr;
      const key = `${col},${row}`;
      if (!isWalkableCell(col, row) || visited.has(key)) continue;
      visited.add(key);
      queue.push({ col, row });
    }
  }
  return seats;
}
