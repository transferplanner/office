// 직원마다 앉는 책상 자리. 값은 무대 크기 대비 백분율입니다.
// 기준점은 그림의 발밑(의자 바닥)이라, 이 값이 곧 앞뒤 순서가 됩니다.
// 사물 띠의 baseline이 이 값보다 아래면 책상이 앞에서 사람을 가립니다.
export const officeSeats = Object.freeze({
  // 위쪽 마주보는 책상
  doyoon: Object.freeze({ x: 46, y: 43 }),
  jihoon: Object.freeze({ x: 59, y: 40 }),
  sua: Object.freeze({ x: 55.5, y: 53 }),
  // 가운데 왼쪽 책상
  yujin: Object.freeze({ x: 34.5, y: 66 }),
  seoyeon: Object.freeze({ x: 43, y: 73 }),
  // 가운데 오른쪽 책상
  hyunwoo: Object.freeze({ x: 64, y: 63 }),
  jia: Object.freeze({ x: 74, y: 60 }),
  minji: Object.freeze({ x: 71, y: 70 }),
  // 아래쪽 책상
  junho: Object.freeze({ x: 49, y: 80 }),
  jinwoo: Object.freeze({ x: 57, y: 90 }),
});

// 책상 뒷자리. 책상 그림이 이 사람들 앞을 가립니다.
const BEHIND_DESK = Object.freeze(["doyoon", "jihoon", "yujin", "hyunwoo", "jia", "junho"]);

// 책상 앞자리. 책상 그림보다 위에 올라옵니다.
const IN_FRONT_OF_DESK = Object.freeze(["sua", "seoyeon", "minji", "jinwoo"]);

export const stagedIds = Object.freeze([...BEHIND_DESK, ...IN_FRONT_OF_DESK]);

// 같은 사람이 여러 팀에 복제돼도 원본 자리를 따라갑니다.
export function seatFor(employee) {
  return officeSeats[employee?.baseEmployeeId ?? employee?.id] ?? null;
}

export function isStaged(employee) {
  return stagedIds.includes(employee?.baseEmployeeId ?? employee?.id);
}

export function isInFrontOfDesk(employee) {
  return IN_FRONT_OF_DESK.includes(employee?.baseEmployeeId ?? employee?.id);
}
