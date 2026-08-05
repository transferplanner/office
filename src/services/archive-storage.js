const STORAGE_KEY = "office.meeting-archive";

export function createArchiveStorage(storage) {
  const load = () => {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  const save = (entries) => {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(entries));
      return true;
    } catch {
      return false;
    }
  };

  return Object.freeze({ load, save });
}
