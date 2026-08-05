// 직원이 고친 코드를 GitHub에 올리는 규칙.
// 기본 브랜치는 건드리지 않는다. 항상 새 가지를 치고 Pull Request로만 낸다.
// 대표가 GitHub에서 바뀐 줄을 보고 승인하거나 닫는다.

const REPO_PATTERN = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const BRANCH_PREFIX = "office";
const MAX_FILES = 20;
const MAX_FILE_BYTES = 200_000;

export function parseRepo(raw) {
  const value = String(raw ?? "").trim().replace(/^https:\/\/github\.com\//i, "").replace(/\.git$/i, "");
  if (!REPO_PATTERN.test(value)) {
    throw Object.assign(
      new Error("저장소는 소유자/이름 형식으로 적어 주세요. 예: myname/office"),
      { status: 400 },
    );
  }
  const [owner, repo] = value.split("/");
  return { owner, repo };
}

// 브랜치 이름에 쓸 수 없는 글자를 걷어낸다. 빈 이름이면 안 된다.
export function branchName(label, stamp) {
  const slug = String(label ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = String(stamp ?? "").replace(/[^0-9]/g, "").slice(0, 14);
  return `${BRANCH_PREFIX}/${slug || "change"}-${suffix || "0"}`;
}

// 저장소 안쪽으로만 쓴다. 위로 올라가거나 절대 경로로 새는 것을 막는다.
export function assertFilePath(path) {
  const value = String(path ?? "").trim().replace(/^\.\//, "");
  if (value === "" || value.startsWith("/") || value.startsWith("~")) {
    throw Object.assign(new Error("파일 경로는 저장소 기준 상대 경로여야 합니다."), { status: 400 });
  }
  if (value.includes("..") || value.includes("\\") || value.startsWith(".git/")) {
    throw Object.assign(new Error(`쓸 수 없는 경로입니다: ${value}`), { status: 400 });
  }
  return value;
}

export function assertFiles(files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw Object.assign(new Error("올릴 파일이 없습니다."), { status: 400 });
  }
  if (files.length > MAX_FILES) {
    throw Object.assign(new Error(`한 번에 ${MAX_FILES}개까지만 올릴 수 있습니다.`), { status: 400 });
  }

  return files.map((file) => {
    const content = typeof file?.content === "string" ? file.content : "";
    if (content === "") {
      throw Object.assign(new Error("빈 파일은 올리지 않습니다."), { status: 400 });
    }
    if (Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) {
      throw Object.assign(new Error(`파일 하나가 너무 큽니다: ${file?.path}`), { status: 400 });
    }
    return { path: assertFilePath(file?.path), content };
  });
}

export function pullRequestBody({ author, summary, changes }) {
  return [
    `작성: ${author ?? "AI 직원"}`,
    "",
    summary ? summary.trim() : "",
    "",
    "### 바뀐 것",
    ...(Array.isArray(changes) && changes.length > 0
      ? changes.map((line) => `- ${String(line).trim()}`)
      : ["- (설명 없음)"]),
    "",
    "이 PR은 office 앱의 AI 직원이 만들었습니다. 병합 전에 코드를 확인해 주세요.",
  ].join("\n");
}
