const TASKFORCE_KEY = "office.taskforces";

export function createTaskforceStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(TASKFORCE_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    },
    save: (entries) => {
      try {
        storage.setItem(TASKFORCE_KEY, JSON.stringify(entries));
        return true;
      } catch {
        return false;
      }
    },
  });
}
