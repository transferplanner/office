// 회사 소개에 붙이는 파일. 직원들은 글자만 읽으므로, 붙일 때 본문을 뽑아 두고 그 글자를 넘긴다.
// 파일 자체를 서버에 두지 않는다. 뽑아 둔 글자만 브라우저에 남는다.

export const ATTACHMENT_LIMIT = 5;
export const ATTACHMENT_TEXT_LIMIT = 20000;
export const NAME_MAX_LENGTH = 80;

// 글자로 읽어도 뜻이 통하는 확장자들.
const TEXT_EXTENSIONS = new Set([
  "txt", "md", "markdown", "csv", "tsv", "json", "yml", "yaml", "xml",
  "html", "htm", "css", "js", "mjs", "ts", "tsx", "jsx", "py", "sh", "sql",
]);

function extensionOf(name) {
  const text = typeof name === "string" ? name.trim() : "";
  const cut = text.lastIndexOf(".");
  return cut === -1 ? "" : text.slice(cut + 1).toLowerCase();
}

export function attachmentKind(name) {
  const extension = extensionOf(name);
  if (extension === "docx") return "docx";
  return TEXT_EXTENSIONS.has(extension) ? "text" : "unsupported";
}

export function isReadableFile(name) {
  return attachmentKind(name) !== "unsupported";
}

export function createAttachment({ id, name, text }) {
  const fileName = typeof name === "string" ? name.trim().slice(0, NAME_MAX_LENGTH) : "";
  if (fileName.length === 0) {
    throw new Error("파일 이름을 확인해 주세요.");
  }

  const body = typeof text === "string" ? text.trim() : "";
  if (body.length === 0) {
    throw new Error("파일에서 읽을 내용을 찾지 못했습니다.");
  }

  const kept = body.slice(0, ATTACHMENT_TEXT_LIMIT);
  return {
    // 같은 파일을 다시 붙이면 덮어쓰도록 이름을 그대로 식별자로 쓴다.
    id: typeof id === "string" && id.length > 0 ? id : fileName,
    name: fileName,
    text: kept,
    chars: kept.length,
    truncated: body.length > kept.length,
  };
}

export function addAttachment(attachments, attachment) {
  const list = Array.isArray(attachments) ? attachments : [];
  const others = list.filter(({ id }) => id !== attachment.id);
  return [...others, attachment].slice(0, ATTACHMENT_LIMIT);
}

export function removeAttachment(attachments, attachmentId) {
  return (Array.isArray(attachments) ? attachments : []).filter(({ id }) => id !== attachmentId);
}

export function sanitizeAttachments(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      try {
        return createAttachment(entry);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .slice(0, ATTACHMENT_LIMIT);
}

// 직접 쓴 글과 붙인 파일을 하나의 자료 묶음으로 만든다.
// 이 묶음이 그대로 직원 프롬프트의 상세 자료가 된다.
export function toDocs(written, attachments) {
  const body = typeof written === "string" ? written.trim() : "";
  const files = Array.isArray(attachments) ? attachments : [];

  const docs = [];
  if (body.length > 0) {
    docs.push({ id: "written", title: "상세 자료", body });
  }
  for (const file of files) {
    docs.push({ id: file.id, title: file.name, body: file.text });
  }
  return docs;
}
