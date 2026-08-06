import { sanitizeAttachments } from "./company-attachments.js";
// 회사가 무엇을 파는지 직원들에게 알려 주는 자료칸.
// 팀 저장소는 팀별 자료지만, 이건 전 직원이 똑같이 들고 다니는 회사 소개다.
// 이게 없으면 직원들은 제품을 본 적도 없이 판매 대책을 세우게 된다.

export const PRODUCT_LIMIT = 12;
export const DOC_LIMIT_PER_PRODUCT = 6;
export const FIELD_CHAR_LIMIT = 300;
export const DOC_BODY_CHAR_LIMIT = 20000;
export const COMPANY_BLOCK_CHAR_LIMIT = 14000;

const TEXT_FIELDS = Object.freeze([
  "name", "url", "audience", "pricing", "pitch", "difference", "status",
]);

function trimField(value, limit = FIELD_CHAR_LIMIT) {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > limit ? text.slice(0, limit) : text;
}

function sanitizeDocs(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((doc) => doc && typeof doc.id === "string" && typeof doc.title === "string")
    .map((doc) => ({
      id: doc.id,
      title: trimField(doc.title),
      body: typeof doc.body === "string" ? doc.body.slice(0, DOC_BODY_CHAR_LIMIT) : "",
    }))
    .slice(0, DOC_LIMIT_PER_PRODUCT);
}

export function createProduct(input = {}) {
  const name = trimField(input.name);
  if (name.length === 0) {
    throw new Error("제품 이름을 입력해 주세요.");
  }

  const product = { id: trimField(input.id) || name, name };
  for (const field of TEXT_FIELDS) {
    if (field === "name") continue;
    product[field] = trimField(input[field]);
  }
  product.docs = sanitizeDocs(input.docs);
  // 붙인 파일들. 뽑아 둔 글자만 들고 있는다.
  product.attachments = sanitizeAttachments(input.attachments);
  return product;
}

export function upsertProduct(products, product) {
  const list = Array.isArray(products) ? products : [];
  const found = list.some(({ id }) => id === product.id);
  const next = found
    ? list.map((entry) => (entry.id === product.id ? product : entry))
    : [...list, product];
  return next.slice(0, PRODUCT_LIMIT);
}

export function removeProduct(products, productId) {
  return (Array.isArray(products) ? products : []).filter(({ id }) => id !== productId);
}

export function sanitizeProducts(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      try {
        return createProduct(entry);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .slice(0, PRODUCT_LIMIT);
}

export function productSummary(product) {
  const parts = [product?.name ?? ""];
  if (product?.audience) parts.push(`(${product.audience})`);
  const head = parts.filter(Boolean).join(" ");
  return product?.url ? `${head} — ${product.url}` : head;
}

// 주소에서 도메인만 뽑는다. "https://geulbon.com/demo" -> "geulbon.com"
function domainOf(url) {
  return String(url ?? "")
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[/?#]/)[0]
    .toLowerCase();
}

// 지시문에 어느 제품 이야기가 나오는지 찾는다.
// 이름이나 주소가 먼저 나오는 제품을 담당 제품으로 본다.
export function productIdForText(products, text) {
  const haystack = typeof text === "string" ? text.toLowerCase() : "";
  if (haystack.length === 0) return null;

  let best = null;
  for (const product of Array.isArray(products) ? products : []) {
    // "공동 (空洞)"처럼 이름 뒤에 괄호가 붙어 있으면 그것도 떼고 찾는다.
    const bareName = String(product.name ?? "").replace(/\s*[（(][^）)]*[）)]\s*$/, "").trim();
    const needles = [product.name, bareName, domainOf(product.url)]
      .map((value) => String(value ?? "").toLowerCase())
      .filter((value) => value.length > 1);

    for (const needle of needles) {
      const at = haystack.indexOf(needle);
      if (at === -1) continue;
      if (best === null || at < best.at) best = { at, id: product.id };
    }
  }
  return best?.id ?? null;
}

// 카드 한 장. 직원이 항상 들고 다니는 분량이다.
function productCard(product) {
  return [
    `- ${productSummary(product)}`,
    product.pricing ? `  파는 것: ${product.pricing}` : "",
    product.pitch ? `  내세우는 말: ${product.pitch}` : "",
    product.difference ? `  남과 다른 점: ${product.difference}` : "",
    product.status ? `  지금 상태: ${product.status}` : "",
  ].filter(Boolean).join("\n");
}

// 프롬프트 맨 위에 붙는 블록.
// productId를 주면 그 제품의 문서 전문까지 붙여, 담당자가 깊이 알고 답하게 한다.
export function formatCompanyBlock(products, { productId = null } = {}) {
  const list = Array.isArray(products) ? products : [];
  if (list.length === 0) return "";

  const head = [
    "[우리 회사 제품]",
    "아래는 우리 회사가 실제로 만들어 파는 것입니다. 판매·홍보·기획을 말할 때 반드시 이 내용을 근거로 삼으세요.",
    "여기에 없는 기능이나 숫자는 지어내지 마세요. 모르면 모른다고 적으세요.",
    "",
    ...list.map(productCard),
  ].join("\n");

  const focused = productId ? list.find(({ id }) => id === productId) : null;
  const docs = (focused?.docs ?? []).filter(({ body }) => body.trim().length > 0);
  if (docs.length === 0) return head.slice(0, COMPANY_BLOCK_CHAR_LIMIT);

  const detail = [
    "",
    `[${focused.name} 상세 자료]`,
    ...docs.map(({ title, body }) => `## ${title}\n${body}`),
  ].join("\n");

  const room = COMPANY_BLOCK_CHAR_LIMIT - head.length;
  return room <= 0 ? head.slice(0, COMPANY_BLOCK_CHAR_LIMIT) : head + detail.slice(0, room);
}
