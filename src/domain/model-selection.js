import { providerCatalog, providerIdForEmployee } from "./connections.js";

export const defaultModelIds = Object.freeze({
  "GPT-5": "gpt-5",
  "Claude Sonnet": "claude-sonnet-5",
  "Gemini 2.5 Pro": "gemini-2.5-pro",
});

const llmProviderIds = new Set(
  providerCatalog.filter(({ kind }) => kind === "llm").map(({ id }) => id),
);

export function resolveEmployeeModel(employee, selections = {}) {
  const selection = selections[employee.id];
  if (selection?.providerId && selection?.modelId) {
    return { providerId: selection.providerId, modelId: selection.modelId, isDefault: false };
  }

  return {
    providerId: providerIdForEmployee(employee),
    modelId: defaultModelIds[employee.model] ?? null,
    isDefault: true,
  };
}

export function selectEmployeeModel(selections, employeeId, providerId, modelId) {
  if (typeof employeeId !== "string" || employeeId.length === 0) {
    throw new Error("유효한 직원 식별자가 필요합니다.");
  }
  if (
    typeof providerId !== "string" ||
    typeof modelId !== "string" ||
    modelId.length === 0 ||
    !llmProviderIds.has(providerId)
  ) {
    throw new Error("유효한 모델 선택이 필요합니다.");
  }

  return { ...selections, [employeeId]: { providerId, modelId } };
}

export function sanitizeModelSelections(raw, employees) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  const employeeIds = new Set(employees.map(({ id }) => id));
  return Object.fromEntries(
    Object.entries(raw).filter(([employeeId, selection]) =>
      employeeIds.has(employeeId) &&
      typeof selection?.providerId === "string" &&
      llmProviderIds.has(selection.providerId) &&
      typeof selection?.modelId === "string" &&
      selection.modelId.length > 0),
  );
}
