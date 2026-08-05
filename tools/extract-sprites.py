#!/usr/bin/env python3
"""스프라이트 시트나 영상 프레임에서 배경을 지우고 걷기 프레임 띠 이미지를 만든다.

사용법:
  python3 tools/extract-sprites.py inspect <시트.png> <확인용.png>
      배경을 투명하게 만든 뒤 감지된 프레임 목록을 출력하고,
      번호가 붙은 확인용 이미지를 저장한다.
  python3 tools/extract-sprites.py build <시트.png> <출력-띠.png> <번호,번호,...>
      고른 프레임들을 같은 크기 칸으로 정규화해 가로 띠 이미지를 만든다.
  python3 tools/extract-sprites.py frames <출력-띠.png> <허용오차> <프레임.png> [프레임.png ...]
      영상에서 뽑은 프레임들(ffmpeg 등)의 배경을 지우고, 공통 영역으로 잘라
      가로 띠 이미지를 만든다. 캐릭터가 제자리 걷기인 영상에 적합하다.
"""
import sys

from PIL import Image, ImageDraw, ImageFilter

ALPHA_THRESHOLD = 12
FILL_TOLERANCE = 24
MIN_BOX_SIZE = 40


def remove_background(image, tolerance=FILL_TOLERANCE):
    image = image.convert("RGBA")
    corner = image.getpixel((0, 0))
    if corner[3] == 0:
        return image

    width, height = image.size
    seeds = []
    for x in range(0, width, 8):
        seeds.append((x, 0))
        seeds.append((x, height - 1))
    for y in range(0, height, 8):
        seeds.append((0, y))
        seeds.append((width - 1, y))
    for seed in seeds:
        if image.getpixel(seed)[3] > 0:
            ImageDraw.floodfill(image, seed, (0, 0, 0, 0), thresh=tolerance)
    return image


def keep_main_components(image, keep_ratio=0.25):
    """가장 큰 알파 덩어리(캐릭터)와 그에 준하는 덩어리(그림자 등)만 남긴다.

    얇은 다리로 캐릭터에 붙은 배경 찌꺼기를 떼어내기 위해, 연결 판정은
    열림(침식 후 팽창) 처리한 알파를 기준으로 한다.
    """
    width, height = image.size
    original_alpha = image.getchannel("A")
    decision = original_alpha.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    alpha = decision.load()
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

    keep_mask = Image.new("L", (width, height), 0)
    mask_pixels = keep_mask.load()
    for pixels in components:
        if len(pixels) >= largest * keep_ratio:
            for x, y in pixels:
                mask_pixels[x, y] = 255
    keep_mask = keep_mask.filter(ImageFilter.MaxFilter(9))

    cleaned = Image.composite(
        original_alpha,
        Image.new("L", (width, height), 0),
        keep_mask,
    )
    image.putalpha(cleaned)
    return image


def build_from_frames(strip_path, tolerance, frame_paths):
    images = [keep_main_components(remove_background(Image.open(path), tolerance)) for path in frame_paths]
    boxes = [image.getbbox() for image in images]
    if any(box is None for box in boxes):
        raise SystemExit("배경 제거 후 내용이 없는 프레임이 있습니다. 허용오차를 낮춰 보세요.")

    union = (
        min(box[0] for box in boxes),
        min(box[1] for box in boxes),
        max(box[2] for box in boxes),
        max(box[3] for box in boxes),
    )
    frames = [image.crop(union) for image in images]
    cell_width, cell_height = frames[0].size
    strip = Image.new("RGBA", (cell_width * len(frames), cell_height), (0, 0, 0, 0))
    for position, frame in enumerate(frames):
        strip.paste(frame, (position * cell_width, 0), frame)
    strip.save(strip_path)
    print(f"칸 크기 {cell_width}x{cell_height}, 프레임 {len(frames)}개 → {strip_path}")


def find_boxes(image):
    alpha = image.getchannel("A")
    width, height = image.size
    pixels = alpha.load()

    def row_has_content(y):
        return any(pixels[x, y] > ALPHA_THRESHOLD for x in range(width))

    def column_has_content(x, top, bottom):
        return any(pixels[x, y] > ALPHA_THRESHOLD for y in range(top, bottom))

    bands = []
    y = 0
    while y < height:
        if row_has_content(y):
            top = y
            while y < height and row_has_content(y):
                y += 1
            bands.append((top, y))
        else:
            y += 1

    boxes = []
    for top, bottom in bands:
        x = 0
        while x < width:
            if column_has_content(x, top, bottom):
                left = x
                while x < width and column_has_content(x, top, bottom):
                    x += 1
                cropped = image.crop((left, top, x, bottom))
                bbox = cropped.getbbox()
                if bbox and (bbox[2] - bbox[0]) >= MIN_BOX_SIZE and (bbox[3] - bbox[1]) >= MIN_BOX_SIZE:
                    boxes.append((left + bbox[0], top + bbox[1], left + bbox[2], top + bbox[3]))
            else:
                x += 1
    return boxes


def inspect(sheet_path, contact_path):
    image = remove_background(Image.open(sheet_path))
    boxes = find_boxes(image)

    thumb_height = 140
    gap = 12
    thumbs = []
    for box in boxes:
        frame = image.crop(box)
        scale = thumb_height / frame.height
        thumbs.append(frame.resize((max(1, int(frame.width * scale)), thumb_height)))

    total_width = sum(thumb.width for thumb in thumbs) + gap * (len(thumbs) + 1)
    contact = Image.new("RGBA", (total_width, thumb_height + 40), (255, 255, 255, 255))
    draw = ImageDraw.Draw(contact)
    x = gap
    for index, thumb in enumerate(thumbs):
        contact.paste(thumb, (x, 30), thumb)
        draw.text((x + thumb.width // 2 - 6, 6), str(index), fill=(20, 20, 20, 255))
        x += thumb.width + gap
    contact.save(contact_path)

    for index, (left, top, right, bottom) in enumerate(boxes):
        print(f"{index}: x={left} y={top} w={right - left} h={bottom - top}")
    print(f"총 {len(boxes)}개 프레임, 확인용 이미지: {contact_path}")


def build(sheet_path, strip_path, index_list):
    image = remove_background(Image.open(sheet_path))
    boxes = find_boxes(image)
    chosen = [boxes[index] for index in index_list]
    frames = [image.crop(box) for box in chosen]

    cell_width = max(frame.width for frame in frames)
    cell_height = max(frame.height for frame in frames)
    strip = Image.new("RGBA", (cell_width * len(frames), cell_height), (0, 0, 0, 0))
    for position, frame in enumerate(frames):
        x = position * cell_width + (cell_width - frame.width) // 2
        y = cell_height - frame.height
        strip.paste(frame, (x, y), frame)
    strip.save(strip_path)
    print(f"칸 크기 {cell_width}x{cell_height}, 프레임 {len(frames)}개 → {strip_path}")


if __name__ == "__main__":
    if len(sys.argv) >= 4 and sys.argv[1] == "inspect":
        inspect(sys.argv[2], sys.argv[3])
    elif len(sys.argv) >= 5 and sys.argv[1] == "build":
        build(sys.argv[2], sys.argv[3], [int(value) for value in sys.argv[4].split(",")])
    elif len(sys.argv) >= 5 and sys.argv[1] == "frames":
        build_from_frames(sys.argv[2], int(sys.argv[3]), sys.argv[4:])
    else:
        print(__doc__)
        sys.exit(1)
