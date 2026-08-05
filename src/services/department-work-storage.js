const DEPARTMENT_WORK_KEY = "office.department-work";

export function createDepartmentWorkStorage(storage) {
  return Object.freeze({
    load: () => {
      try {
        const raw = storage.getItem(DEPARTMENT_WORK_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    },
    save: (work) => {
      try {
        storage.setItem(DEPARTMENT_WORK_KEY, JSON.stringify(work));
        return true;
      } catch {
        return false;
      }
    },
  });
}
