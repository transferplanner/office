const COMPANY_KEY = "office.companyKnowledge";

export function createCompanyKnowledgeStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(COMPANY_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    },
    save: (products) => {
      try {
        storage.setItem(COMPANY_KEY, JSON.stringify(products));
        return true;
      } catch {
        return false;
      }
    },
  });
}
