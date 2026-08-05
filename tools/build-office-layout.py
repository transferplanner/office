#!/usr/bin/env python3
"""빈 방 배경에서 통행 지도를 만든다. 화면 표시는 건드리지 않는다.

빈 방의 나무 바닥 = 걸을 수 있는 칸, 사물 레이어에 사물이 있는 칸 = 장애물.

사용법:
  python3 tools/build-office-layout.py generate
  python3 tools/build-office-layout.py preview <확인용.png>
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ROOM_PATH = ROOT / "assets/office-room.jpg"
# 사람이 통과할 수 없는 사물 레이어. 화면에 쌓는 순서와 같습니다.
OBJECT_PATHS = (
    ROOT / "assets/office-furniture.png",
    ROOT / "assets/offic_drawer.png",
    ROOT / "assets/office_desk.png",
)
BACKGROUND_PATH = ROOM_PATH

MAP_COLS = 110
MAP_ROWS = 62
FLOOR_MIN_FRACTION = 0.62
OBJECT_MIN_FRACTION = 0.35
DARK_MAX_FRACTION = 0.14
MEETING_SPOT = (30, 55)


def is_wood(pixel):
    """사무실 나무 바닥 색만 통과시킨다. 벽·타일·유리는 채도와 밝기로 걸러낸다."""
    r, g, b = pixel[:3]
    return 150 <= r <= 228 and (r - b) >= 52 and (r - g) >= 30 and (g - b) >= 20


def is_dark(pixel):
    r, g, b = pixel[:3]
    return (r + g + b) / 3 < 70


def cell_bounds(col, row, width, height):
    return (
        int(col * width / MAP_COLS), int((col + 1) * width / MAP_COLS),
        int(row * height / MAP_ROWS), int((row + 1) * height / MAP_ROWS),
    )


def build_floor_rows():
    room = Image.open(ROOM_PATH).convert("RGB")
    pixels = room.load()
    rows = []
    for row in range(MAP_ROWS):
        line = ""
        for col in range(MAP_COLS):
            x0, x1, y0, y1 = cell_bounds(col, row, room.width, room.height)
            total = wood = dark = 0
            for y in range(y0, y1, 2):
                for x in range(x0, x1, 2):
                    total += 1
                    pixel = pixels[x, y]
                    if is_wood(pixel):
                        wood += 1
                    if is_dark(pixel):
                        dark += 1
            walkable = total > 0 and wood / total >= FLOOR_MIN_FRACTION and dark / total <= DARK_MAX_FRACTION
            line += "." if walkable else "#"
        rows.append(line)
    return rows


def block_object_cells(rows):
    """사물 본체 픽셀이 있는 칸을 장애물로 막는다. (옅은 그림자는 제외)"""
    background = (242, 235, 229)
    grid = [list(row) for row in rows]

    for path in OBJECT_PATHS:
        objects = Image.open(path).convert("RGBA")
        rgb = objects.convert("RGB").load()
        alpha = objects.getchannel("A").load()

        for row in range(MAP_ROWS):
            for col in range(MAP_COLS):
                if grid[row][col] != ".":
                    continue
                x0, x1, y0, y1 = cell_bounds(col, row, objects.width, objects.height)
                total = filled = 0
                for y in range(y0, y1, 2):
                    for x in range(x0, x1, 2):
                        total += 1
                        if alpha[x, y] <= 200:
                            continue
                        r, g, b = rgb[x, y]
                        if ((r - background[0]) ** 2 + (g - background[1]) ** 2
                                + (b - background[2]) ** 2) ** 0.5 > 150:
                            filled += 1
                if total > 0 and filled / total >= OBJECT_MIN_FRACTION:
                    grid[row][col] = "#"
    return ["".join(row) for row in grid]


def keep_largest_region(rows):
    """본 사무실 바닥과 이어지지 않은 자투리 칸을 지운다."""
    grid = [list(row) for row in rows]
    seen = [[False] * MAP_COLS for _ in range(MAP_ROWS)]
    best = []
    for row in range(MAP_ROWS):
        for col in range(MAP_COLS):
            if grid[row][col] != "." or seen[row][col]:
                continue
            stack = [(col, row)]
            seen[row][col] = True
            region = []
            while stack:
                c, r = stack.pop()
                region.append((c, r))
                for nc, nr in ((c - 1, r), (c + 1, r), (c, r - 1), (c, r + 1)):
                    if 0 <= nc < MAP_COLS and 0 <= nr < MAP_ROWS and not seen[nr][nc] and grid[nr][nc] == ".":
                        seen[nr][nc] = True
                        stack.append((nc, nr))
            if len(region) > len(best):
                best = region
    keep = set(best)
    return ["".join("." if (col, row) in keep else "#" for col in range(MAP_COLS))
            for row in range(MAP_ROWS)]


def build_rows():
    return keep_largest_region(block_object_cells(build_floor_rows()))


def generate():
    rows = build_rows()
    body = "\n".join(f'  "{row}", // {index}' for index, row in enumerate(rows))
    (ROOT / "src/data/office-map.js").write_text(f"""// 사무실 바닥 통행 지도. '.'은 걸을 수 있는 바닥, '#'은 벽·사물·다른 방입니다.
// 빈 방 배경의 바닥에서 tools/build-office-layout.py 가 자동 생성했습니다.
// 확인: python3 tools/build-office-layout.py preview <확인용.png>
export const officeMap = Object.freeze([
{body}
]);

export const MAP_COLS = {MAP_COLS};
export const MAP_ROWS = {MAP_ROWS};

// 회의를 열 때 직원들이 모이는 바닥 지점(회의실 문 앞 통로).
export const meetingSpot = Object.freeze({{ x: {MEETING_SPOT[0]}, y: {MEETING_SPOT[1]} }});
""")
    spot_col = int(MEETING_SPOT[0] / 100 * MAP_COLS)
    spot_row = int(MEETING_SPOT[1] / 100 * MAP_ROWS)
    print(f"지도 {MAP_COLS}x{MAP_ROWS} 생성 완료")
    print(f"회의 지점 칸 ({spot_col},{spot_row}):", "통행 가능" if rows[spot_row][spot_col] == "." else "막힘!")


def preview(out_path):
    rows = build_rows()
    image = Image.open(BACKGROUND_PATH).convert("RGBA")
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for row in range(MAP_ROWS):
        for col in range(MAP_COLS):
            x0, x1, y0, y1 = cell_bounds(col, row, image.width, image.height)
            if rows[row][col] == ".":
                draw.rectangle((x0, y0, x1 - 1, y1 - 1), fill=(70, 190, 90, 80), outline=(40, 120, 60, 130))
    Image.alpha_composite(image, overlay).save(out_path)
    print(f"확인용 이미지 → {out_path}")


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "generate":
        generate()
    elif len(sys.argv) >= 3 and sys.argv[1] == "preview":
        preview(sys.argv[2])
    else:
        print(__doc__)
        sys.exit(1)
