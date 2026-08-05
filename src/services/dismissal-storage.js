const DISMISSAL_KEY = "office.dismissals";

export function createDismissalStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(DISMISSAL_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    },
    save: (dismissals) => {
      try {
        storage.setItem(DISMISSAL_KEY, JSON.stringify(dismissals));
        return true;
      } catch {
        return false;
      }
    },
  });
}
