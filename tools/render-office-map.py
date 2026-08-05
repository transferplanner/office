#!/usr/bin/env python3
"""office-map.js의 통행 지도를 배경 그림 위에 겹쳐 그려 확인용 이미지를 만든다.

사용법: python3 tools/render-office-map.py <출력.png>
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent


def load_map():
    source = (ROOT / "src/data/office-map.js").read_text()
    rows = re.findall(r'"([.#]+)"', source)
    if not rows:
        raise SystemExit("office-map.js에서 지도를 읽지 못했습니다.")
    return rows


def main(out_path):
    rows = load_map()
    image = Image.open(ROOT / "assets/office-background.png").convert("RGBA")
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    width, height = image.size
    cell_w = width / len(rows[0])
    cell_h = height / len(rows)

    for row_index, row in enumerate(rows):
        for col_index, cell in enumerate(row):
            if cell == ".":
                left = col_index * cell_w
                top = row_index * cell_h
                draw.rectangle(
                    [left + 1, top + 1, left + cell_w - 1, top + cell_h - 1],
                    fill=(40, 200, 90, 110),
                    outline=(20, 120, 50, 200),
                )

    combined = Image.alpha_composite(image, overlay)
    combined.save(out_path)
    print(f"{len(rows[0])}x{len(rows)} 지도 → {out_path}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "office-map-preview.png")
