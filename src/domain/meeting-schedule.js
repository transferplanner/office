export const MIN_LEAD_TIME_MS = 30 * 1000;

export function validateScheduleTime(timestamp, now = Date.now()) {
  if (!Number.isFinite(timestamp)) {
    return "예약 시간을 선택해 주세요.";
  }
  if (timestamp < now + MIN_LEAD_TIME_MS) {
    return "현재보다 이후 시간을 선택해 주세요.";
  }
  return null;
}

export function isScheduleDue(at, now = Date.now()) {
  return Number.isFinite(at) && now >= at;
}

export function formatRemainingLabel(msRemaining) {
  if (!Number.isFinite(msRemaining) || msRemaining <= 0) {
    return "곧 시작";
  }

  const totalMinutes = Math.ceil(msRemaining / 60000);
  if (totalMinutes < 60) {
    return `${totalMinutes}분 후`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours}시간 후` : `${hours}시간 ${minutes}분 후`;
}
