const COMPANY_KEY = "office.companyKnowledge";

// 예전에는 제품 목록만 배열로 저장했다.
// 회사 이름과 로고가 생기면서 { products, profile } 형태로 바뀌었다.
// 예전 저장본을 열어도 제품이 사라지지 않게 배열이면 제품 목록으로 읽는다.
function toStored(raw) {
  if (Array.isArray(raw)) return { products: raw, profile: null };
  if (raw && typeof raw === "object") {
    return {
      products: Array.isArray(raw.products) ? raw.products : [],
      profile: raw.profile ?? null,
    };
  }
  return { products: [], profile: null };
}

export function createCompanyKnowledgeStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(COMPANY_KEY);
        return toStored(raw ? JSON.parse(raw) : null);
      } catch {
        return { products: [], profile: null };
      }
    },
    save: ({ products, profile }) => {
      try {
        storage.setItem(COMPANY_KEY, JSON.stringify({ products, profile }));
        return true;
      } catch {
        return false;
      }
    },
  });
}
