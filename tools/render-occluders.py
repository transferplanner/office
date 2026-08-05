#!/usr/bin/env python3
"""office-occluders.js의 가구 윤곽을 배경 위에 그려 확인용 이미지를 만든다.

사용법: python3 tools/render-occluders.py <출력.png>
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent


def load_occluders():
    source = (ROOT / "src/data/office-occluders.js").read_text()
    blocks = re.findall(r'id: "([^"]+)".*?points: Object\.freeze\(\[(.*?)\]\)', source, re.S)
    occluders = []
    for name, body in blocks:
        points = [(float(x), float(y)) for x, y in re.findall(r"\[([\d.]+), ([\d.]+)\]", body)]
        occluders.append((name, points))
    return occluders


def main(out_path):
    image = Image.open(ROOT / "assets/office-background.png").convert("RGBA")
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    width, height = image.size

    for name, points in load_occluders():
        pixels = [(x / 100 * width, y / 100 * height) for x, y in points]
        draw.polygon(pixels, fill=(230, 80, 60, 90), outline=(180, 30, 20, 255))
        draw.text(pixels[0], name, fill=(120, 10, 5, 255))

    Image.alpha_composite(image, overlay).save(out_path)
    print(f"{len(load_occluders())}개 윤곽 → {out_path}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "occluders-preview.png")
