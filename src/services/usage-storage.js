import { calculateUsageCost } from "../domain/metrics.js";

const STORAGE_KEY = "office.usage.v1";

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function emptyDay(date) {
  return {
    date,
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    totalTokens: 0,
    costUsd: 0,
    costKrw: 0,
    modelUsage: {},
  };
}

function isRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function safeNumber(value) {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function round(value) {
  return Math.round(value * 1e12) / 1e12;
}

function normalizeNullableCost(value, fallback = 0) {
  if (value === null) return null;
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function normalizeDay(saved, requestedDate) {
  if (!isRecord(saved)) return emptyDay(requestedDate);
  const hasValidUsage = (usage) => (
    isRecord(usage)
    && ["inputTokens", "outputTokens", "cachedInputTokens", "totalTokens"]
      .every((key) => Number.isFinite(usage[key]) && usage[key] >= 0)
  );
  const modelUsage = Object.fromEntries(
    Object.entries(isRecord(saved.modelUsage) ? saved.modelUsage : {})
      .filter(([, entry]) => (
        isRecord(entry)
        && typeof entry.providerId === "string"
        && typeof entry.model === "string"
        && ["priced", "pending"].includes(entry.pricingStatus)
        && hasValidUsage(entry.usage)
      )),
  );
  return {
    date: requestedDate,
    inputTokens: safeNumber(saved.inputTokens),
    outputTokens: safeNumber(saved.outputTokens),
    cachedInputTokens: safeNumber(saved.cachedInputTokens),
    totalTokens: safeNumber(saved.totalTokens),
    costUsd: normalizeNullableCost(saved.costUsd),
    costKrw: normalizeNullableCost(saved.costKrw),
    modelUsage,
  };
}

export function repriceUsageDay(day, resolvePricing, usdKrwRate) {
  const normalized = normalizeDay(day, day?.date ?? "");
  const modelUsage = Object.fromEntries(Object.entries(normalized.modelUsage).map(([key, entry]) => {
    if (entry.pricingStatus !== "pending") return [key, entry];
    const pricing = resolvePricing(entry.providerId, entry.model);
    if (!pricing) return [key, entry];
    const cost = calculateUsageCost(entry.usage, pricing, usdKrwRate);
    return [key, { ...entry, pricingStatus: "priced", ...cost }];
  }));
  const entries = Object.values(modelUsage);
  const representsWholeDay = (entries.length > 0 || normalized.totalTokens === 0)
    && entries.reduce((sum, entry) => sum + safeNumber(entry.usage.totalTokens), 0)
      === normalized.totalTokens
    && entries.reduce((sum, entry) => sum + safeNumber(entry.usage.inputTokens), 0)
      === normalized.inputTokens
    && entries.reduce((sum, entry) => sum + safeNumber(entry.usage.outputTokens), 0)
      === normalized.outputTokens;
  if (!representsWholeDay) return { ...normalized, modelUsage };
  const hasPending = entries.some(({ pricingStatus }) => pricingStatus === "pending");
  const sumCost = (key) => round(entries.reduce((sum, entry) => sum + safeNumber(entry[key]), 0));
  return {
    ...normalized,
    costUsd: hasPending ? null : sumCost("costUsd"),
    costKrw: hasPending || entries.some(({ costKrw }) => costKrw === null)
      ? null
      : sumCost("costKrw"),
    modelUsage,
  };
}

function addNullableCost(current, addition) {
  if (current === null || addition === null) return null;
  return round(safeNumber(current) + safeNumber(addition));
}

function mergeUsage(current = {}, addition = {}) {
  const keys = new Set([...Object.keys(current), ...Object.keys(addition)]);
  return Object.fromEntries([...keys].map((key) => [
    key,
    safeNumber(current[key]) + safeNumber(addition[key]),
  ]));
}

function addEntry(current, entry) {
  const usage = isRecord(entry.usage) ? entry.usage : {};
  const providerId = typeof entry.providerId === "string" ? entry.providerId : "unknown";
  const model = typeof entry.model === "string" ? entry.model : "unknown";
  const modelKey = `${providerId}:${model}`;
  const priorModel = current.modelUsage[modelKey];
  const pricingStatus = entry.pricingStatus === "pending" ? "pending" : "priced";
  const modelCostUsd = normalizeNullableCost(entry.costUsd, null);
  const modelCostKrw = normalizeNullableCost(entry.costKrw, null);
  const nextModel = priorModel
    ? {
      providerId,
      model,
      pricingStatus: priorModel.pricingStatus === "pending" || pricingStatus === "pending"
        ? "pending"
        : "priced",
      usage: mergeUsage(priorModel.usage, usage),
      costUsd: addNullableCost(priorModel.costUsd, modelCostUsd),
      costKrw: addNullableCost(priorModel.costKrw, modelCostKrw),
    }
    : { providerId, model, pricingStatus, usage: { ...usage }, costUsd: modelCostUsd, costKrw: modelCostKrw };

  return {
    date: current.date,
    inputTokens: current.inputTokens + safeNumber(usage.inputTokens),
    outputTokens: current.outputTokens + safeNumber(usage.outputTokens),
    cachedInputTokens: current.cachedInputTokens + safeNumber(usage.cachedInputTokens),
    totalTokens: current.totalTokens + safeNumber(usage.totalTokens),
    costUsd: addNullableCost(current.costUsd, modelCostUsd),
    costKrw: addNullableCost(current.costKrw, modelCostKrw),
    modelUsage: { ...current.modelUsage, [modelKey]: nextModel },
  };
}

export function createUsageStorage(storage, { now = () => new Date() } = {}) {
  let memoryAll = null;
  let lastPersistedAll = null;
  let pendingOperations = [];

  const readPersistentAll = () => {
    try {
      const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
      lastPersistedAll = isRecord(parsed) ? parsed : {};
      return lastPersistedAll;
    } catch {
      return lastPersistedAll ?? {};
    }
  };

  const applyOperation = (all, operation) => {
    if (operation.type === "record") {
      const current = normalizeDay(all[operation.date], operation.date);
      return { ...all, [operation.date]: addEntry(current, operation.entry) };
    }
    const current = normalizeDay(all[operation.date], operation.date);
    return {
      ...all,
      [operation.date]: repriceUsageDay(current, operation.resolvePricing, operation.usdKrwRate),
    };
  };

  const rebase = () => {
    memoryAll = pendingOperations.reduce(applyOperation, readPersistentAll());
    return memoryAll;
  };

  const loadAll = () => {
    if (memoryAll) return memoryAll;
    memoryAll = readPersistentAll();
    return memoryAll;
  };

  const loadDay = (requestedDate = dateKey(now()), { fresh = false } = {}) => {
    const all = fresh ? rebase() : loadAll();
    return normalizeDay(all[requestedDate], requestedDate);
  };

  const record = (entry) => {
    const currentDate = dateKey(now());
    const operation = { type: "record", date: currentDate, entry: entry ?? {} };
    memoryAll = applyOperation(rebase(), operation);
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(memoryAll));
      lastPersistedAll = memoryAll;
      pendingOperations = [];
      return true;
    } catch {
      pendingOperations = [...pendingOperations, operation];
      return false;
    }
  };

  const repriceDay = (resolvePricing, usdKrwRate, requestedDate = dateKey(now())) => {
    const operation = {
      type: "reprice",
      date: requestedDate,
      resolvePricing,
      usdKrwRate,
    };
    memoryAll = applyOperation(rebase(), operation);
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(memoryAll));
      lastPersistedAll = memoryAll;
      pendingOperations = [];
      return true;
    } catch {
      pendingOperations = [...pendingOperations, operation];
      return false;
    }
  };

  return Object.freeze({ loadDay, record, repriceDay });
}
