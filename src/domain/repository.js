import { isLinkFile } from "./repository-links.js";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const KNOWLEDGE_FILE_CHAR_LIMIT = 4000;
export const KNOWLEDGE_TOTAL_CHAR_LIMIT = 12000;
export const KNOWLEDGE_MAX_FILES = 8;
export const KNOWLEDGE_MAX_FILE_BYTES = 100 * 1024;
export const MAX_FOLDER_UPLOAD_FILES = 100;

// 폴더를 통째로 올릴 때 넣을 이유가 없는 것들.
const SKIPPED_FOLDER_NAMES = new Set([
  "node_modules", ".git", ".svn", "dist", "build", ".next", ".cache",
  "__pycache__", ".venv", "venv", ".DS_Store",
]);

const TEXT_EXTENSIONS = new Set([
  "txt", "md", "markdown", "js", "mjs", "cjs", "ts", "tsx", "jsx", "json",
  "html", "css", "py", "java", "c", "h", "cpp", "cc", "go", "rs", "rb",
  "sh", "yml", "yaml", "xml", "csv", "sql", "kt", "swift", "toml", "ini", "env",
]);

export function isAllowedFileSize(size) {
  return Number.isFinite(size) && size > 0 && size <= MAX_FILE_SIZE_BYTES;
}

export function fileKind(name, contentType = "") {
  if (contentType.startsWith("image/")) return "image";
  if (contentType.startsWith("text/") || contentType === "application/json") return "text";
  const fileName = String(name ?? "");
  const extension = fileName.includes(".") ? fileName.split(".").pop().toLowerCase() : "";
  return TEXT_EXTENSIONS.has(extension) ? "text" : "other";
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function sortRepositoryFiles(files) {
  return [...files].sort((a, b) => new Date(b.updatedAt ?? 0) - new Date(a.updatedAt ?? 0));
}

// 저장소 안에서 파일이 놓인 폴더 경로. 최상단이면 빈 문자열.
export function folderOf(name) {
  const text = String(name ?? "");
  const cut = text.lastIndexOf("/");
  return cut === -1 ? "" : text.slice(0, cut);
}

export function baseNameOf(name) {
  const text = String(name ?? "");
  return text.slice(text.lastIndexOf("/") + 1);
}

// 파일 선택기에서 받은 폴더를 올릴 수 있는 목록으로 다듬는다.
export function selectFolderUploads(files, limit = MAX_FOLDER_UPLOAD_FILES) {
  const usable = [];
  let skipped = 0;

  for (const file of Array.isArray(files) ? files : []) {
    const relativePath = file.webkitRelativePath || file.relativePath || file.name;
    const segments = String(relativePath).split("/").filter(Boolean);
    const isJunk = segments.some((segment, index) => (
      SKIPPED_FOLDER_NAMES.has(segment)
      || (segment.startsWith(".") && index < segments.length - 1)
    ));

    if (isJunk || segments.length === 0 || !isAllowedFileSize(file.size)) {
      skipped += 1;
      continue;
    }
    if (usable.length >= limit) {
      skipped += 1;
      continue;
    }
    usable.push({ file, relativePath: segments.join("/") });
  }

  return { uploads: usable, skipped };
}

// 목록을 폴더별로 묶는다. 최상단 파일은 빈 이름 그룹에 모인다.
export function groupByFolder(files) {
  const groups = new Map();
  for (const file of files) {
    const folder = folderOf(file.name);
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(file);
  }
  return [...groups.entries()]
    .map(([folder, entries]) => ({ folder, files: entries }))
    .sort((a, b) => a.folder.localeCompare(b.folder));
}

// 폴더를 지정하면 그 폴더(하위 포함) 파일을 먼저 채운다.
export function selectKnowledgeFiles(files, { folder = null } = {}) {
  const readable = files.filter((file) => (
    !isLinkFile(file.name)
    && fileKind(file.name, file.contentType) === "text"
    && file.size <= KNOWLEDGE_MAX_FILE_BYTES
  ));

  if (!folder) return readable.slice(0, KNOWLEDGE_MAX_FILES);

  const inFolder = (file) => {
    const owner = folderOf(file.name);
    return owner === folder || owner.startsWith(`${folder}/`);
  };
  return [
    ...readable.filter(inFolder),
    ...readable.filter((file) => !inFolder(file)),
  ].slice(0, KNOWLEDGE_MAX_FILES);
}

export function buildTeamKnowledge(documents) {
  const sections = [];
  let total = 0;

  for (const document of documents) {
    if (typeof document?.content !== "string" || document.content.trim().length === 0) continue;
    const snippet = document.content.trim().slice(0, KNOWLEDGE_FILE_CHAR_LIMIT);
    if (total + snippet.length > KNOWLEDGE_TOTAL_CHAR_LIMIT) break;
    total += snippet.length;
    sections.push(`[${document.name}]\n${snippet}`);
  }

  return sections.length > 0 ? sections.join("\n\n") : null;
}

export function findEmployeeTeam(projectTeams, employeeId) {
  return projectTeams.find(({ memberIds }) => memberIds.includes(employeeId)) ?? null;
}
