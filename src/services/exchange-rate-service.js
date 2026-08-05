const EXCHANGE_RATE_URL = "https://api.frankfurter.dev/v2/rate/USD/KRW";
const STORAGE_KEY = "office.exchange-rate.v1";
const defaultFetch = (...args) => fetch(...args);

function isValidRate(value, { requirePair = false } = {}) {
  return value
    && typeof value.date === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(value.date)
    && Number.isFinite(value.rate)
    && value.rate >= 100
    && value.rate <= 10_000
    && (!requirePair || (value.base === "USD" && value.quote === "KRW"));
}

function isFreshCalendarDate(dateText, now, maxAgeDays = 7) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText ?? "");
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const value = new Date(Date.UTC(year, month - 1, day));
  if (
    value.getUTCFullYear() !== year
    || value.getUTCMonth() !== month - 1
    || value.getUTCDate() !== day
  ) return false;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const ageDays = (today - value.getTime()) / 86_400_000;
  return ageDays >= 0 && ageDays <= maxAgeDays;
}

export async function fetchUsdKrwRate(fetchImpl = defaultFetch, { now = () => new Date() } = {}) {
  let response;
  try {
    response = await fetchImpl(EXCHANGE_RATE_URL);
  } catch {
    throw new Error("최신 환율을 불러오지 못했습니다.");
  }
  if (!response.ok) throw new Error("최신 환율을 불러오지 못했습니다.");
  const payload = await response.json();
  if (
    !isValidRate(payload, { requirePair: true })
    || !isFreshCalendarDate(payload.date, now())
  ) {
    throw new Error("USD/KRW 환율 응답이 올바르지 않습니다.");
  }
  return { date: payload.date, rate: payload.rate };
}

export function createExchangeRateStorage(storage, { now = () => new Date() } = {}) {
  const isValidCachedRate = (rate) => isValidRate(rate) && isFreshCalendarDate(rate.date, now());
  const load = () => {
    try {
      const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null");
      return isValidCachedRate(parsed) ? { date: parsed.date, rate: parsed.rate } : null;
    } catch {
      return null;
    }
  };
  const save = (rate) => {
    try {
      if (!isValidCachedRate(rate)) return false;
      storage.setItem(STORAGE_KEY, JSON.stringify(rate));
      return true;
    } catch {
      return false;
    }
  };
  return Object.freeze({ load, save });
}
