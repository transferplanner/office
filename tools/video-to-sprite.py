#!/usr/bin/env python3
"""크로마키 배경 걷기 영상을 걷기 스프라이트 띠 이미지로 바꾼다.

사용법:
  python3 tools/video-to-sprite.py <영상.mp4> <출력-띠.png> [프레임수]

동작:
  1. ffmpeg으로 영상에서 프레임을 고르게 뽑는다.
  2. 배경 초록색과 가까운 픽셀을 투명하게 만들고, 테두리에 남은
     초록 물빠짐(spill)을 걷어낸다.
  3. 워터마크 등 구석 잔여물을 제거하고 캐릭터 영역만 잘라
     같은 크기 칸의 가로 띠 이미지로 저장한다.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageFilter

ALPHA_THRESHOLD = 12
KEY_DISTANCE = 110
SPILL_DISTANCE = 190
EDGE_MARGIN = 2


def extract_frames(video_path, directory, frame_count):
    subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(video_path)],
        check=True, capture_output=True, text=True,
    )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(video_path),
         "-vf", f"select='not(mod(n\\,{max(1, 96 // frame_count)}))'",
         "-frames:v", str(frame_count), "-vsync", "0",
         str(Path(directory) / "%03d.png")],
        check=True,
    )
    return sorted(Path(directory).glob("*.png"))


def sample_key_color(image):
    width, height = image.size
    points = [(1, 1), (width - 2, 1), (1, height - 2), (width - 2, height - 2),
              (width // 2, 1), (1, height // 2)]
    samples = [image.getpixel(point)[:3] for point in points]
    return tuple(sum(channel) // len(samples) for channel in zip(*samples))


def color_distance(pixel, key):
    return sum((pixel[index] - key[index]) ** 2 for index in range(3)) ** 0.5


def remove_chroma(image, key):
    image = image.convert("RGBA")
    pixels = image.load()
    width, height = image.size

    for y in range(height):
        for x in range(width):
            red, green, blue, alpha = pixels[x, y]
            if alpha == 0:
                continue
            distance = color_distance((red, green, blue), key)
            if distance < KEY_DISTANCE:
                pixels[x, y] = (0, 0, 0, 0)
            elif distance < SPILL_DISTANCE and green > red and green > blue:
                # 테두리에 남은 초록 물빠짐을 이웃 색으로 눌러 준다.
                limit = (red + blue) // 2
                pixels[x, y] = (red, min(green, limit + 12), blue, alpha)
    return image


def drop_small_components(image, keep_ratio=0.05):
    """캐릭터에서 떨어져 나온 작은 찌꺼기(그림자 조각, 워터마크)를 지운다."""
    width, height = image.size
    alpha = image.getchannel("A").load()
    visited = bytearray(width * height)
    components = []

    for start_y in range(height):
        for start_x in range(width):
            index = start_y * width + start_x
            if visited[index] or alpha[start_x, start_y] <= ALPHA_THRESHOLD:
                continue
            stack = [(start_x, start_y)]
            visited[index] = 1
            pixels = []
            while stack:
                x, y = stack.pop()
                pixels.append((x, y))
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < width and 0 <= ny < height:
                        neighbor = ny * width + nx
                        if not visited[neighbor] and alpha[nx, ny] > ALPHA_THRESHOLD:
                            visited[neighbor] = 1
                            stack.append((nx, ny))
            components.append(pixels)

    if not components:
        return image
    largest = max(len(pixels) for pixels in components)
    for pixels in components:
        if len(pixels) < largest * keep_ratio:
            for x, y in pixels:
                image.putpixel((x, y), (0, 0, 0, 0))
    return image


def feet_anchor(image, box):
    """발 위치(아래쪽 20% 구간의 가로 중심, 바닥선)를 돌려준다."""
    left, top, right, bottom = box
    alpha = image.getchannel("A").load()
    band_top = max(top, bottom - max(4, int((bottom - top) * 0.2)))
    total = 0
    count = 0
    for y in range(band_top, bottom):
        for x in range(left, right):
            if alpha[x, y] > ALPHA_THRESHOLD:
                total += x
                count += 1
    center_x = total / count if count else (left + right) / 2
    return center_x, bottom


def largest_component_bbox(image):
    """가장 큰 알파 덩어리(캐릭터)의 경계 상자를 돌려준다."""
    width, height = image.size
    mask = image.getchannel("A").filter(ImageFilter.MinFilter(3))
    alpha = mask.load()
    visited = bytearray(width * height)
    best = None
    best_size = 0

    for start_y in range(0, height):
        for start_x in range(0, width):
            index = start_y * width + start_x
            if visited[index] or alpha[start_x, start_y] <= ALPHA_THRESHOLD:
                continue
            stack = [(start_x, start_y)]
            visited[index] = 1
            size = 0
            left = right = start_x
            top = bottom = start_y
            while stack:
                x, y = stack.pop()
                size += 1
                left, right = min(left, x), max(right, x)
                top, bottom = min(top, y), max(bottom, y)
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < width and 0 <= ny < height:
                        neighbor = ny * width + nx
                        if not visited[neighbor] and alpha[nx, ny] > ALPHA_THRESHOLD:
                            visited[neighbor] = 1
                            stack.append((nx, ny))
            if size > best_size:
                best_size = size
                best = (left, top, right + 1, bottom + 1)
    return best


def build(video_path, strip_path, frame_count):
    with tempfile.TemporaryDirectory() as directory:
        frame_paths = extract_frames(video_path, directory, frame_count)
        if not frame_paths:
            raise SystemExit("영상에서 프레임을 뽑지 못했습니다.")

        first = Image.open(frame_paths[0]).convert("RGBA")
        key = sample_key_color(first)
        print(f"배경색 {key} 기준으로 제거합니다.")

        frames = [drop_small_components(remove_chroma(Image.open(path), key))
                  for path in frame_paths]

    boxes = [largest_component_bbox(frame) for frame in frames]
    if any(box is None for box in boxes):
        raise SystemExit("캐릭터를 찾지 못했습니다.")

    # 발 위치를 기준으로 모든 프레임을 겹쳐 놓아 좌우로 밀리지 않게 한다.
    anchors = [feet_anchor(frame, box) for frame, box in zip(frames, boxes)]
    left_reach = max(anchor[0] - box[0] for anchor, box in zip(anchors, boxes))
    right_reach = max(box[2] - anchor[0] for anchor, box in zip(anchors, boxes))
    top_reach = max(anchor[1] - box[1] for anchor, box in zip(anchors, boxes))

    cell_width = int(left_reach + right_reach) + EDGE_MARGIN * 2
    cell_height = int(top_reach) + EDGE_MARGIN * 2
    anchor_x = int(left_reach) + EDGE_MARGIN
    anchor_y = cell_height - EDGE_MARGIN

    strip = Image.new("RGBA", (cell_width * len(frames), cell_height), (0, 0, 0, 0))
    for position, (frame, box, anchor) in enumerate(zip(frames, boxes, anchors)):
        piece = frame.crop(box)
        offset_x = position * cell_width + anchor_x - int(anchor[0] - box[0])
        offset_y = anchor_y - (box[3] - box[1])
        strip.paste(piece, (offset_x, offset_y), piece)
    strip.save(strip_path)
    print(f"칸 크기 {cell_width}x{cell_height}, 프레임 {len(frames)}개 → {strip_path}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    build(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 8)
