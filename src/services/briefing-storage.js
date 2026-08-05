const SCHEDULE_KEY = "office.leader-briefing.schedules";
const RESULT_KEY = "office.leader-briefing.results";

function readJson(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function createBriefingStorage(storage) {
  return Object.freeze({
    loadSchedules: () => readJson(storage, SCHEDULE_KEY, {}),
    saveSchedules: (schedules) => writeJson(storage, SCHEDULE_KEY, schedules),
    loadResults: () => readJson(storage, RESULT_KEY, {}),
    saveResults: (results) => writeJson(storage, RESULT_KEY, results),
  });
}
