import { departments, employees, projectTeams } from "../data/office-data.js";
import { applyTeamNames, EMPLOYEE_NAME_MAX_LENGTH } from "../domain/organization.js";

const STORAGE_KEY = "office.organization.v4";
const LEGACY_V3_STORAGE_KEY = "office.organization.v3";
const LEGACY_V2_STORAGE_KEY = "office.organization.v2";
const ORGANIZATION_ID_PATTERN = /^[a-z0-9_-]{1,80}$/i;
const ORGANIZATION_NAME_MAX_LENGTH = 30;
const ORGANIZATION_DESCRIPTION_MAX_LENGTH = 120;
const MAX_ORGANIZATIONS = 100;
const MAX_TEAM_MEMBERS = 100;
const MAX_EMPLOYEES = 100;
const projectStatuses = new Set(["준비 중", "진행 중", "검토", "완료", "취소"]);
const baseEmployeeIds = new Set(employees.map(({ id }) => id));

const emptySnapshot = () => ({
  assignments: {},
  clones: [],
  employeeNames: {},
  departments,
  projectTeams,
});

function isRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function hasUniqueStringIds(items) {
  const ids = items.map(({ id }) => id);
  return ids.every((id) => typeof id === "string" && ORGANIZATION_ID_PATTERN.test(id))
    && new Set(ids).size === ids.length;
}

function isBoundedText(value, maxLength) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function isValidDepartment(department) {
  return isRecord(department)
    && typeof department.id === "string"
    && isBoundedText(department.name, ORGANIZATION_NAME_MAX_LENGTH)
    && isBoundedText(department.description, ORGANIZATION_DESCRIPTION_MAX_LENGTH)
    && /^#[0-9a-f]{6}$/i.test(department.accent);
}

function isValidProjectTeam(team) {
  return isRecord(team)
    && typeof team.id === "string"
    && isBoundedText(team.name, ORGANIZATION_NAME_MAX_LENGTH)
    && isBoundedText(team.description, ORGANIZATION_DESCRIPTION_MAX_LENGTH)
    && projectStatuses.has(team.status)
    && Array.isArray(team.memberIds)
    && team.memberIds.length <= MAX_TEAM_MEMBERS
    && team.memberIds.every((id) => typeof id === "string" && ORGANIZATION_ID_PATTERN.test(id));
}

function isValidIdCounters(value) {
  return value === undefined || (
    isRecord(value)
    && Number.isSafeInteger(value.department)
    && value.department >= 0
    && Number.isSafeInteger(value.project)
    && value.project >= 0
  );
}

function collectValidEmployeeIds(clones) {
  if (!Array.isArray(clones) || clones.length > MAX_EMPLOYEES - employees.length) return null;
  const employeeIds = new Set(baseEmployeeIds);
  const cloneIndexes = new Set();

  for (const clone of clones) {
    if (!isRecord(clone)) return null;
    const { id, baseEmployeeId, instanceIndex } = clone;
    const indexKey = `${baseEmployeeId}:${instanceIndex}`;
    if (
      typeof id !== "string"
      || !baseEmployeeIds.has(baseEmployeeId)
      || !Number.isSafeInteger(instanceIndex)
      || instanceIndex < 2
      || id !== `${baseEmployeeId}--${instanceIndex}`
      || employeeIds.has(id)
      || cloneIndexes.has(indexKey)
    ) return null;
    employeeIds.add(id);
    cloneIndexes.add(indexKey);
  }
  return employeeIds;
}

function isValidRecordEntries(record, predicate, maxEntries = MAX_EMPLOYEES) {
  const entries = Object.entries(record);
  return entries.length <= maxEntries && entries.every(([key, value]) => predicate(key, value));
}

function isValidSnapshot(value) {
  if (!isRecord(value)) return false;
  if (!isRecord(value.assignments) || !isRecord(value.employeeNames)) return false;
  const employeeIds = collectValidEmployeeIds(value.clones);
  if (!employeeIds) return false;
  if (!Array.isArray(value.departments)
    || value.departments.length > MAX_ORGANIZATIONS
    || !value.departments.every(isValidDepartment)
    || !hasUniqueStringIds(value.departments)) return false;
  const departmentIds = new Set(value.departments.map(({ id }) => id));
  return isValidRecordEntries(value.assignments, (employeeId, departmentId) => (
    employeeIds.has(employeeId) && (departmentId === null || departmentIds.has(departmentId))
  ))
    && isValidRecordEntries(value.employeeNames, (employeeId, name) => (
      baseEmployeeIds.has(employeeId) && isBoundedText(name, EMPLOYEE_NAME_MAX_LENGTH)
    ))
    && Array.isArray(value.clones)
    && Array.isArray(value.projectTeams)
    && value.projectTeams.length <= MAX_ORGANIZATIONS
    && value.projectTeams.every(isValidProjectTeam)
    && hasUniqueStringIds(value.projectTeams)
    && value.projectTeams.every(({ memberIds }) => (
      new Set(memberIds).size === memberIds.length
      && memberIds.every((employeeId) => employeeIds.has(employeeId))
    ))
    && isValidIdCounters(value.idCounters);
}

function migrateAssignments(assignments) {
  const migrated = { ...assignments };
  if (migrated.jinwoo === null) migrated.jinwoo = "accounting";
  if (migrated.doyoon === null) migrated.doyoon = "support";
  return migrated;
}

function migrateV3(parsed) {
  if (!isRecord(parsed) || !isRecord(parsed.assignments) || !Array.isArray(parsed.clones)) {
    return null;
  }
  return {
    assignments: migrateAssignments(parsed.assignments),
    clones: parsed.clones,
    employeeNames: isRecord(parsed.employeeNames) ? parsed.employeeNames : {},
    departments,
    projectTeams: applyTeamNames(projectTeams, parsed.teamNames),
  };
}

function parseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function createOrganizationStorage(storage) {
  const load = () => {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = parseJson(raw);
        if (isValidSnapshot(parsed)) return parsed;
      }

      const v3Raw = storage.getItem(LEGACY_V3_STORAGE_KEY);
      if (v3Raw) {
        const migrated = migrateV3(parseJson(v3Raw));
        if (isValidSnapshot(migrated)) return migrated;
      }

      const v2Raw = storage.getItem(LEGACY_V2_STORAGE_KEY);
      if (!v2Raw) return emptySnapshot();
      const assignments = parseJson(v2Raw);
      return isRecord(assignments)
        ? {
          ...emptySnapshot(),
          assignments: migrateAssignments(assignments),
        }
        : emptySnapshot();
    } catch {
      return emptySnapshot();
    }
  };

  const save = (snapshot) => {
    try {
      if (!isValidSnapshot(snapshot)) return false;
      storage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      return true;
    } catch {
      return false;
    }
  };

  return Object.freeze({ load, save });
}
