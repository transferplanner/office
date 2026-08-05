const WORKDAY_KEY = "office.workday";

export function createWorkdayStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(WORKDAY_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    },
    save: (workdays) => {
      try {
        storage.setItem(WORKDAY_KEY, JSON.stringify(workdays));
        return true;
      } catch {
        return false;
      }
    },
  });
}
