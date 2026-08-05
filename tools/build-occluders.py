#!/usr/bin/env python3
"""사물 레이어를 세로 칸으로 잘라 src/data/office-occluders.js를 만든다.

가로 띠로 자르면 책상 하나가 여러 조각으로 쪼개져, 앉은 사람 발밑보다 위에 있는
상판과 모니터가 사람 뒤로 밀린다. 반대로 이어진 덩어리를 통째로 잡으면
붙어 있는 책상과 입구가 한 덩어리가 되어 기준선이 엉뚱하게 내려간다.

세로로 자르면 칸마다 그 칸에서 제일 아래에 있는 픽셀이 곧 앞모서리가 된다.
책상 칸은 책상 앞모서리, 입구 칸은 입구 바닥으로 각자 판정된다.

사물 그림을 바꾼 뒤에는 이 도구를 다시 돌려야 한다.
사용법: python3 tools/build-occluders.py
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets/office-objects.png"
TARGET = ROOT / "src/data/office-occluders.js"

WORK_WIDTH = 600   # 기준선을 읽을 때 쓰는 작업 해상도
STRIP_COUNT = 120  # 세로로 자를 칸 수. 늘리면 앞뒤가 정교해지고 요소가 많아진다
ALPHA_FLOOR = 24   # 이보다 옅은 픽셀은 없는 것으로 본다


def strips(solid, count):
    """세로 칸마다 (왼쪽, 폭, 위, 높이)를 픽셀 단위로 돌려준다."""
    height, width = solid.shape
    for index in range(count):
        x0 = index * width // count
        x1 = max(x0 + 1, (index + 1) * width // count)
        window = solid[:, x0:x1]
        rows = np.flatnonzero(window.any(axis=1))
        if rows.size == 0:
            continue  # 아무것도 없는 칸은 만들지 않는다
        yield x0, x1 - x0, int(rows[0]), int(rows[-1]) - int(rows[0]) + 1


def main():
    image = Image.open(SOURCE).convert("RGBA")
    scale = WORK_WIDTH / image.width
    work = image.resize((WORK_WIDTH, max(1, round(image.height * scale))))
    solid = np.asarray(work.getchannel("A")) > ALPHA_FLOOR

    height, width = solid.shape

    pieces = [
        {
            "left": x * 100 / width,
            "width": w * 100 / width,
            "top": y * 100 / height,
            "height": h * 100 / height,
        }
        for x, w, y, h in strips(solid, STRIP_COUNT)
    ]

    if not pieces:
        print("사물을 하나도 찾지 못했습니다.", file=sys.stderr)
        return 1

    lines = [
        "// 사물 레이어를 세로 칸으로 자른 목록. tools/build-occluders.py가 만듭니다.",
        "// baseline은 그 칸에서 사물이 바닥에 닿는 지점입니다. 캐릭터 발밑이 baseline보다",
        "// 위에 있으면 사물이 캐릭터를 앞에서 가립니다. 손대지 말고 도구를 다시 돌리세요.",
        "export const officeOccluders = Object.freeze([",
    ]
    for piece in pieces:
        lines.append(
            "  Object.freeze({{ top: {top:.3f}, left: {left:.3f}, "
            "width: {width:.3f}, height: {height:.3f}, baseline: {baseline:.3f} }}),".format(
                baseline=piece["top"] + piece["height"], **piece,
            )
        )
    lines.append("]);")
    lines.append("")

    TARGET.write_text("\n".join(lines), encoding="utf-8")
    print(f"{TARGET} 에 세로 칸 {len(pieces)}개를 적었습니다.")
    return 0


sys.exit(main())
