const STORAGE_KEY = "office.model-selections";

export function createSelectionStorage(storage) {
  const load = () => {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };

  const save = (selections) => {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(selections));
      return true;
    } catch {
      return false;
    }
  };

  return Object.freeze({ load, save });
}
