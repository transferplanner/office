// 걷기 스프라이트 띠 메타데이터.
// 새 영상이 생기면 tools/video-to-sprite.py로 띠를 만들고 여기에 한 줄 추가하면 됩니다.
// facing: 원본 그림이 바라보는 방향. 반대로 걸을 때 좌우 반전에 사용합니다.
export const walkSprites = Object.freeze({
  seoyeon: Object.freeze({
    src: "assets/sprites/seoyeon-walk.png",
    frames: 8,
    frameWidth: 138,
    frameHeight: 300,
    facing: "right",
  }),
  jinwoo: Object.freeze({
    src: "assets/sprites/jinwoo-walk.png",
    frames: 8,
    frameWidth: 157,
    frameHeight: 300,
    facing: "right",
  }),
  minji: Object.freeze({
    src: "assets/sprites/minji-walk.png",
    frames: 8,
    frameWidth: 173,
    frameHeight: 300,
    facing: "right",
  }),
  hyunwoo: Object.freeze({
    src: "assets/sprites/hyunwoo-walk.png",
    frames: 8,
    frameWidth: 160,
    frameHeight: 300,
    facing: "right",
  }),
  sua: Object.freeze({
    src: "assets/sprites/sua-walk.png",
    frames: 8,
    frameWidth: 205,
    frameHeight: 300,
    facing: "right",
  }),
  doyoon: Object.freeze({
    src: "assets/sprites/doyoon-walk.png",
    frames: 8,
    frameWidth: 154,
    frameHeight: 300,
    facing: "right",
  }),
  junho: Object.freeze({
    src: "assets/sprites/junho-walk.png",
    frames: 8,
    frameWidth: 139,
    frameHeight: 300,
    facing: "right",
  }),
  yujin: Object.freeze({
    src: "assets/sprites/yujin-walk.png",
    frames: 8,
    frameWidth: 213,
    frameHeight: 300,
    facing: "right",
  }),
  jia: Object.freeze({
    src: "assets/sprites/jia-walk.png",
    frames: 8,
    frameWidth: 191,
    frameHeight: 300,
    facing: "right",
  }),
  jihoon: Object.freeze({
    src: "assets/sprites/jihoon-walk.png",
    frames: 8,
    frameWidth: 131,
    frameHeight: 300,
    facing: "right",
  }),
});

export function walkSpriteFor(employee) {
  return walkSprites[employee?.baseEmployeeId ?? employee?.id] ?? null;
}

// 책상에 앉아 있는 그림. 1024x1024 정사각형이고 배경은 투명합니다.
const SIT_IDS = Object.freeze([
  "seoyeon", "jinwoo", "minji", "hyunwoo", "sua",
  "doyoon", "junho", "yujin", "jia", "jihoon",
]);

export const sitSprites = Object.freeze(Object.fromEntries(
  SIT_IDS.map((id) => [id, `assets/sit/${id}_sit.png`]),
));

export function sitSpriteFor(employee) {
  return sitSprites[employee?.baseEmployeeId ?? employee?.id] ?? null;
}
