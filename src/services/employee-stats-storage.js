const STATS_KEY = "office.employee-stats";

export function createEmployeeStatsStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(STATS_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    },
    save: (stats) => {
      try {
        storage.setItem(STATS_KEY, JSON.stringify(stats));
        return true;
      } catch {
        return false;
      }
    },
  });
}
