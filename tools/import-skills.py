#!/usr/bin/env python3
"""로컬에 설치된 Claude 스킬을 앱 안으로 복사한다.

사용법:
  python3 tools/import-skills.py

동작:
  1. ~/.claude/skills 아래의 SKILL.md를 모두 찾는다.
  2. 앞머리(frontmatter)에서 이름과 설명을 뽑는다.
  3. assets/skills/<이름>.md 로 본문을 복사한다.
  4. src/data/skill-index.js 에 이름과 설명 목록을 만든다.

브라우저에서 도는 앱이므로 로컬 파일을 직접 읽을 수 없다. 그래서 복사해 둔다.
"""
import json
import re
import sys
from pathlib import Path

SOURCE = Path.home() / ".claude" / "skills"
ASSET_DIR = Path("assets/skills")
INDEX_FILE = Path("src/data/skill-index.js")

# 모든 스킬 맨 앞에 붙일 경고. 직원은 문서 속 명령을 실행할 수단이 없다.
EXECUTION_NOTE = (
    "> 참고: 이 문서에 나오는 명령 실행 절차는 참고만 하세요.\n"
    "> 당신이 쓸 수 있는 도구는 앞에서 안내된 것뿐입니다.\n\n"
)


def read_frontmatter(text):
    if not text.startswith("---"):
        return {}
    end = text.find("\n---", 3)
    if end == -1:
        return {}

    fields = {}
    key = None
    for line in text[3:end].splitlines():
        if not line.strip():
            continue
        match = re.match(r"^([a-zA-Z_-]+):\s*(.*)$", line)
        if match:
            key = match.group(1)
            fields[key] = match.group(2).strip()
        elif key:
            fields[key] += " " + line.strip()
    return fields


def clean_description(raw):
    text = re.sub(r"^[>|]-?\s*", "", raw or "").strip().strip('"').strip("'")
    text = re.sub(r"\s+", " ", text)
    # 설명이 길면 목록이 무거워진다. 첫 문장 위주로 자른다.
    if len(text) > 160:
        cut = text[:160]
        dot = cut.rfind(". ")
        text = (cut[: dot + 1] if dot > 60 else cut).rstrip() + "..."
    return text


def main():
    if not SOURCE.is_dir():
        print(f"스킬 폴더가 없습니다: {SOURCE}", file=sys.stderr)
        return 1

    ASSET_DIR.mkdir(parents=True, exist_ok=True)
    for stale in ASSET_DIR.glob("*.md"):
        stale.unlink()

    entries = []
    for skill_file in sorted(SOURCE.glob("*/SKILL.md")):
        name = skill_file.parent.name
        try:
            body = skill_file.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            print(f"건너뜀(읽기 실패): {name}", file=sys.stderr)
            continue

        fields = read_frontmatter(body)
        description = clean_description(fields.get("description", ""))
        if not description:
            description = f"{name} 참고 문서"

        (ASSET_DIR / f"{name}.md").write_text(EXECUTION_NOTE + body, encoding="utf-8")
        entries.append({"name": name, "description": description})

    lines = [
        "// 앱에 실린 스킬 목록. tools/import-skills.py 가 만듭니다. 직접 고치지 마세요.",
        "// 본문은 assets/skills/<name>.md 에 있습니다.",
        "export const skillIndex = Object.freeze([",
    ]
    for entry in entries:
        lines.append(f"  Object.freeze({json.dumps(entry, ensure_ascii=False)}),")
    lines.append("]);")
    INDEX_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")

    total_kb = sum((ASSET_DIR / f"{e['name']}.md").stat().st_size for e in entries) / 1024
    print(f"스킬 {len(entries)}개를 옮겼습니다. ({total_kb:.0f}KB)")
    print(f"목록: {INDEX_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
