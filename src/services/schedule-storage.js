const STORAGE_KEY = "office.meeting-schedule";

export function createScheduleStorage(storage) {
  const load = () => {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Number.isFinite(parsed?.at) ? parsed.at : null;
    } catch {
      return null;
    }
  };

  const save = (at) => {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ at }));
      return true;
    } catch {
      return false;
    }
  };

  const clear = () => {
    try {
      storage.removeItem(STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  };

  return Object.freeze({ load, save, clear });
}
