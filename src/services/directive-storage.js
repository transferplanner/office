const DIRECTIVE_KEY = "office.directives";

export function createDirectiveStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(DIRECTIVE_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    },
    save: (entries) => {
      try {
        storage.setItem(DIRECTIVE_KEY, JSON.stringify(entries));
        return true;
      } catch {
        return false;
      }
    },
  });
}
