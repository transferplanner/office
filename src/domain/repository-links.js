// 저장소에 담는 링크 참조. 브라우저에서 외부 본문을 읽을 수 없으므로
// 주소와 메모를 그대로 팀 지식에 넘긴다.

export const LINK_FILE_SUFFIX = ".link.json";
export const LINK_NOTE_LIMIT = 200;
export const KNOWLEDGE_MAX_LINKS = 12;

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

export function isLinkFile(name) {
  return typeof name === "string" && name.endsWith(LINK_FILE_SUFFIX);
}

export function normalizeLinkUrl(rawUrl) {
  const text = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (text.length === 0) {
    throw new Error("링크 주소를 입력해 주세요.");
  }

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(text) ? text : `https://${text}`;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("링크 주소 형식이 올바르지 않습니다.");
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error("http 또는 https 주소만 등록할 수 있습니다.");
  }
  if (!parsed.hostname.includes(".")) {
    throw new Error("링크 주소 형식이 올바르지 않습니다.");
  }
  return parsed.toString();
}

// 파일 이름으로 쓸 수 있게 제목을 다듬는다.
export function linkFileName(title, url) {
  const base = (typeof title === "string" && title.trim().length > 0)
    ? title.trim()
    : new URL(url).hostname;
  const safe = base
    .replace(/[\\/:*?"<>|#[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return `${safe.length > 0 ? safe : "link"}${LINK_FILE_SUFFIX}`;
}

export function createLinkPayload({ title, url, note, addedBy, addedAt }) {
  const normalizedUrl = normalizeLinkUrl(url);
  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  return {
    kind: "link",
    title: trimmedTitle.length > 0 ? trimmedTitle : new URL(normalizedUrl).hostname,
    url: normalizedUrl,
    note: typeof note === "string" ? note.trim().slice(0, LINK_NOTE_LIMIT) : "",
    addedBy: addedBy ?? null,
    addedAt: addedAt ?? null,
  };
}

export function parseLinkPayload(rawText, fallbackName = "") {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return null;
  }
  if (!parsed || parsed.kind !== "link" || typeof parsed.url !== "string") return null;

  let url;
  try {
    url = normalizeLinkUrl(parsed.url);
  } catch {
    return null;
  }
  return {
    kind: "link",
    title: typeof parsed.title === "string" && parsed.title.trim().length > 0
      ? parsed.title.trim()
      : fallbackName.replace(LINK_FILE_SUFFIX, ""),
    url,
    note: typeof parsed.note === "string" ? parsed.note : "",
    addedBy: typeof parsed.addedBy === "string" ? parsed.addedBy : null,
    addedAt: typeof parsed.addedAt === "string" ? parsed.addedAt : null,
  };
}

// 링크는 본문을 읽지 못하므로 주소와 메모만 지식에 넣는다.
export function buildLinkKnowledge(links) {
  const usable = (Array.isArray(links) ? links : []).slice(0, KNOWLEDGE_MAX_LINKS);
  if (usable.length === 0) return null;

  return [
    "[참고 링크]",
    "아래 주소는 본문을 읽어 오지 못합니다. 제목과 메모만 참고하고, 내용을 지어내지 마세요.",
    ...usable.map(({ title, url, note }) => `- ${title}: ${url}${note ? ` (${note})` : ""}`),
  ].join("\n");
}
