// 캐릭터의 앞뒤 순서. 무대에서 아래에 있을수록(세로 값이 클수록) 앞에 온다.
// 책상 그림은 1500에 깔려 있다. 책상 앞자리에 앉은 사람은 그 위에서 다시 줄을 세운다.
export const FRONT_OF_DESK_BASE = 2000;

export function characterDepth(y, inFront = false) {
  return (inFront ? FRONT_OF_DESK_BASE : 0) + Math.round(y * 10);
}
