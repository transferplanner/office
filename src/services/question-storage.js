const QUESTION_KEY = "office.questions";

export function createQuestionStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(QUESTION_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    },
    save: (entries) => {
      try {
        storage.setItem(QUESTION_KEY, JSON.stringify(entries));
        return true;
      } catch {
        return false;
      }
    },
  });
}
