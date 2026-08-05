function copyPosition(position, instanceIndex = 1) {
  const offset = instanceIndex - 1;
  return {
    x: Math.min(88, Math.max(12, position.x + (offset * 4))),
    y: Math.min(78, Math.max(30, position.y + (offset * 2))),
  };
}

function numberEmployeeNames(roster) {
  const lineageCounts = roster.reduce((counts, employee) => {
    counts.set(employee.baseEmployeeId, (counts.get(employee.baseEmployeeId) ?? 0) + 1);
    return counts;
  }, new Map());

  return roster.map((employee) => ({
    ...employee,
    name: lineageCounts.get(employee.baseEmployeeId) > 1
      ? `${employee.baseName} ${employee.instanceIndex}`
      : employee.baseName,
  }));
}

export const EMPLOYEE_NAME_MAX_LENGTH = 30;

function isValidEmployeeName(name) {
  return typeof name === "string"
    && name.trim().length > 0
    && name.trim().length <= EMPLOYEE_NAME_MAX_LENGTH;
}

function materializeEmployee(baseEmployee, { id, instanceIndex, baseName = baseEmployee.name }) {
  return {
    ...baseEmployee,
    id,
    baseEmployeeId: baseEmployee.id,
    originalBaseName: baseEmployee.name,
    baseName,
    instanceIndex,
    isClone: instanceIndex > 1,
    defaultPosition: copyPosition(baseEmployee.defaultPosition, instanceIndex),
    projectPosition: copyPosition(baseEmployee.projectPosition, instanceIndex),
  };
}

export function createEmployeeRoster(baseEmployees, savedClones = [], savedNames = {}) {
  const baseById = new Map(baseEmployees.map((employee) => [employee.id, employee]));
  const employeeNames = savedNames && typeof savedNames === "object" && !Array.isArray(savedNames)
    ? savedNames
    : {};
  const usedIds = new Set(baseById.keys());
  const usedIndexes = new Set(baseEmployees.map(({ id }) => `${id}:1`));
  const clones = Array.isArray(savedClones) ? savedClones : [];
  const restoredClones = [];

  for (const clone of clones) {
    if (!clone || typeof clone !== "object") continue;
    const { id, baseEmployeeId, instanceIndex } = clone;
    const indexKey = `${baseEmployeeId}:${instanceIndex}`;
    if (
      typeof id !== "string"
      || !baseById.has(baseEmployeeId)
      || !Number.isSafeInteger(instanceIndex)
      || instanceIndex < 2
      || id !== `${baseEmployeeId}--${instanceIndex}`
      || usedIds.has(id)
      || usedIndexes.has(indexKey)
    ) continue;

    usedIds.add(id);
    usedIndexes.add(indexKey);
    const baseEmployee = baseById.get(baseEmployeeId);
    const savedName = employeeNames[baseEmployeeId];
    restoredClones.push(materializeEmployee(baseEmployee, {
      id,
      instanceIndex,
      baseName: isValidEmployeeName(savedName) ? savedName.trim() : baseEmployee.name,
    }));
  }

  const originals = baseEmployees.map((employee) => materializeEmployee(employee, {
    id: employee.id,
    instanceIndex: 1,
    baseName: isValidEmployeeName(employeeNames[employee.id])
      ? employeeNames[employee.id].trim()
      : employee.name,
  }));
  return numberEmployeeNames([...originals, ...restoredClones]);
}

export function renameEmployeeRoster(roster, employeeId, rawName) {
  const source = roster.find(({ id }) => id === employeeId);
  if (!source) throw new Error(`존재하지 않는 직원입니다: ${employeeId ?? ""}`);
  if (!isValidEmployeeName(rawName)) {
    throw new Error(`직원 이름은 공백 제외 1~${EMPLOYEE_NAME_MAX_LENGTH}자로 입력해 주세요.`);
  }
  const baseName = rawName.trim();
  return numberEmployeeNames(roster.map((employee) => (
    employee.baseEmployeeId === source.baseEmployeeId
      ? { ...employee, baseName }
      : employee
  )));
}

export function serializeEmployeeNames(roster) {
  const names = new Map();
  for (const employee of roster) {
    if (employee.baseName !== employee.originalBaseName) {
      names.set(employee.baseEmployeeId, employee.baseName);
    }
  }
  return Object.fromEntries(names);
}

export function duplicateEmployeeRoster(roster, employeeId) {
  const source = roster.find(({ id }) => id === employeeId);
  if (!source) throw new Error(`존재하지 않는 직원입니다: ${employeeId ?? ""}`);

  const lineage = roster.filter(({ baseEmployeeId }) => baseEmployeeId === source.baseEmployeeId);
  const maximumIndex = Math.max(...lineage.map((employee) => employee.instanceIndex));
  if (maximumIndex >= Number.MAX_SAFE_INTEGER) {
    throw new Error(`${source.baseName} 직원은 더 이상 복제할 수 없습니다.`);
  }
  let instanceIndex = maximumIndex + 1;
  let id = `${source.baseEmployeeId}--${instanceIndex}`;
  const usedIds = new Set(roster.map((employee) => employee.id));
  while (usedIds.has(id)) {
    instanceIndex += 1;
    if (!Number.isSafeInteger(instanceIndex)) {
      throw new Error(`${source.baseName} 직원은 더 이상 복제할 수 없습니다.`);
    }
    id = `${source.baseEmployeeId}--${instanceIndex}`;
  }

  const baseSource = lineage.find(({ instanceIndex: index }) => index === 1) ?? source;
  const clone = {
    ...baseSource,
    id,
    name: baseSource.baseName,
    instanceIndex,
    isClone: true,
    defaultPosition: copyPosition(baseSource.defaultPosition, instanceIndex),
    projectPosition: copyPosition(baseSource.projectPosition, instanceIndex),
  };
  return numberEmployeeNames([...roster, clone]);
}

export function serializeEmployeeClones(roster) {
  return roster
    .filter(({ isClone }) => isClone)
    .map(({ id, baseEmployeeId, instanceIndex }) => ({ id, baseEmployeeId, instanceIndex }));
}

export const TEAM_NAME_MAX_LENGTH = 30;

export function isValidTeamName(name) {
  return typeof name === "string" && name.trim().length > 0 && name.trim().length <= TEAM_NAME_MAX_LENGTH;
}

export function applyTeamNames(teams, savedNames) {
  if (!savedNames || typeof savedNames !== "object" || Array.isArray(savedNames)) {
    return teams;
  }

  return teams.map((team) => {
    const saved = savedNames[team.id];
    if (!isValidTeamName(saved)) return team;
    const name = saved.trim();
    return name === team.name ? team : { ...team, name };
  });
}

export function serializeTeamNames(teams) {
  return Object.fromEntries(teams.map(({ id, name }) => [id, name]));
}

export function createDepartmentAssignments(
  savedAssignments,
  employees,
  departments,
  initialAssignments,
) {
  const employeeIds = new Set(employees.map(({ id }) => id));
  const departmentIds = new Set(departments.map(({ id }) => id));
  const saved = savedAssignments && typeof savedAssignments === "object" && !Array.isArray(savedAssignments)
    ? savedAssignments
    : {};

  return Object.fromEntries([...employeeIds].map((employeeId) => {
    const savedDepartmentId = saved[employeeId];
    const initialDepartmentId = initialAssignments[employeeId] ?? null;
    const departmentId = savedDepartmentId === null || departmentIds.has(savedDepartmentId)
      ? savedDepartmentId
      : initialDepartmentId;
    return [employeeId, departmentId];
  }));
}

export function moveEmployeeToDepartment(assignments, employeeId, departmentId, employees, departments) {
  if (typeof employeeId !== "string" || !employees.some(({ id }) => id === employeeId)) {
    throw new Error(`존재하지 않는 직원입니다: ${employeeId ?? ""}`);
  }
  if (typeof departmentId !== "string" || departmentId.length === 0) {
    throw new Error("유효한 부서 식별자가 필요합니다.");
  }
  if (!departments.some(({ id }) => id === departmentId)) {
    throw new Error(`존재하지 않는 부서입니다: ${departmentId}`);
  }
  if (assignments[employeeId] === departmentId) return assignments;
  return { ...assignments, [employeeId]: departmentId };
}

export function applyDepartmentAssignments(employees, assignments, departments) {
  const departmentNames = new Map(departments.map(({ id, name }) => [id, name]));
  return employees.map((employee) => ({
    ...employee,
    department: departmentNames.get(assignments[employee.id]) ?? "미배치",
  }));
}
