// 왼쪽 위에 걸리는 회사 이름과 로고. 사장이 회사 소개 화면에서 직접 바꾼다.

export const DEFAULT_PROFILE = Object.freeze({
  name: "OFFICE",
  tagline: "AI COMPANY",
});

export const NAME_MAX_LENGTH = 40;
export const TAGLINE_MAX_LENGTH = 60;
// 로고는 브라우저 저장소에 함께 들어간다. 저장소가 꽉 차지 않게 상한을 둔다.
export const LOGO_MAX_BYTES = 300 * 1024;

const IMAGE_DATA_URL = /^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml);/i;
const SAFE_URL = /^(https?:\/\/|\/|\.\/|[\w.-]+\/)/i;

function trim(value, limit) {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > limit ? text.slice(0, limit) : text;
}

// 로고 자리에 넣어도 되는 주소인지 본다.
// 스크립트가 실행되는 주소(javascript:, data:text/html 등)는 받지 않는다.
export function isAllowedLogo(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length === 0) return false;
  if (text.length > LOGO_MAX_BYTES) return false;
  if (text.toLowerCase().startsWith("data:")) return IMAGE_DATA_URL.test(text);
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return /^https?:\/\//i.test(text);
  return SAFE_URL.test(text) || /^[\w.-]+\.(png|jpe?g|gif|webp|svg)$/i.test(text);
}

export function createProfile(input = {}) {
  const name = trim(input?.name, NAME_MAX_LENGTH) || DEFAULT_PROFILE.name;
  const tagline = trim(input?.tagline, TAGLINE_MAX_LENGTH) || DEFAULT_PROFILE.tagline;
  const logo = isAllowedLogo(input?.logo) ? input.logo.trim() : "";

  return {
    name,
    tagline,
    logo,
    // 로고 그림이 없을 때 그 자리에 넣을 글자.
    mark: name[0].toUpperCase(),
  };
}

export function sanitizeProfile(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return createProfile({});
  return createProfile(raw);
}
