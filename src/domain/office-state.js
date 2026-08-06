import { createProfile } from "./company-profile.js";
import {
  departments,
  employees,
  initialDepartmentAssignments,
  meetings,
  projectTeams,
} from "../data/office-data.js";
import { createConnectionsState } from "./connections.js";
import { sanitizeSubTeams } from "./sub-teams.js";
import {
  applyDepartmentAssignments,
  applyTeamNames,
  createDepartmentAssignments,
  createEmployeeRoster,
  duplicateEmployeeRoster,
  isValidTeamName,
  moveEmployeeToDepartment,
  renameEmployeeRoster,
  TEAM_NAME_MAX_LENGTH,
} from "./organization.js";

const organizationModes = new Set(["functional", "project"]);
const projectStatuses = new Set(["준비 중", "진행 중", "검토", "완료", "취소"]);
const ORGANIZATION_NAME_MAX_LENGTH = 30;
const ORGANIZATION_DESCRIPTION_MAX_LENGTH = 120;

function deriveOrganizationCounter(prefix, items) {
  return items.reduce((highest, { id }) => {
    const match = new RegExp(`^${prefix}-(\\d+)$`).exec(id);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
}

function createOrganizationIdCounters(snapshot, restoredDepartments, restoredProjectTeams) {
  const saved = snapshot?.idCounters;
  return {
    department: Math.max(
      deriveOrganizationCounter("department", restoredDepartments),
      Number.isSafeInteger(saved?.department) ? saved.department : 0,
    ),
    project: Math.max(
      deriveOrganizationCounter("project", restoredProjectTeams),
      Number.isSafeInteger(saved?.project) ? saved.project : 0,
    ),
  };
}

function createProjectTeamId(counter) {
  const uniquePart = globalThis.crypto.randomUUID();
  return `project-${counter}-${uniquePart}`;
}

function normalizeText(value, label, maxLength) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > maxLength) {
    throw new Error(`${label}은 공백 제외 1~${maxLength}자로 입력해 주세요.`);
  }
  return text;
}

function requireUniqueName(items, name, currentId, label) {
  if (items.some((item) => item.id !== currentId && item.name.toLocaleLowerCase("ko-KR") === name.toLocaleLowerCase("ko-KR"))) {
    throw new Error(`같은 이름의 ${label}이 이미 있습니다.`);
  }
}

function normalizeDepartmentInput(input, departments, currentId = null) {
  const name = normalizeText(input?.name, "부서 이름", ORGANIZATION_NAME_MAX_LENGTH);
  requireUniqueName(departments, name, currentId, "부서");
  const description = normalizeText(
    input?.description,
    "부서 설명",
    ORGANIZATION_DESCRIPTION_MAX_LENGTH,
  );
  const accent = typeof input?.accent === "string" && /^#[0-9a-f]{6}$/i.test(input.accent)
    ? input.accent.toLowerCase()
    : null;
  if (!accent) throw new Error("부서 색상은 6자리 색상 코드로 입력해 주세요.");
  return { name, description, accent };
}

function normalizeProjectTeamInput(input, state, currentId = null) {
  const name = normalizeText(input?.name, "프로젝트 팀 이름", ORGANIZATION_NAME_MAX_LENGTH);
  requireUniqueName(state.projectTeams, name, currentId, "프로젝트 팀");
  const description = normalizeText(
    input?.description,
    "프로젝트 팀 설명",
    ORGANIZATION_DESCRIPTION_MAX_LENGTH,
  );
  const status = typeof input?.status === "string" ? input.status.trim() : "";
  if (!projectStatuses.has(status)) throw new Error("유효한 프로젝트 상태를 선택해 주세요.");
  const employeeIds = new Set(state.employees.map(({ id }) => id));
  const memberIds = [...new Set(Array.isArray(input?.memberIds) ? input.memberIds : [])];
  if (memberIds.some((id) => !employeeIds.has(id))) {
    throw new Error("존재하지 않는 직원은 프로젝트 팀에 배치할 수 없습니다.");
  }
  return { name, description, status, memberIds };
}

export function createInitialState({
  modelSelections = {},
  departmentAssignments = {},
  organizationSnapshot = null,
  todayUsage = null,
  exchangeRate = null,
} = {}) {
  const roster = createEmployeeRoster(
    employees,
    organizationSnapshot?.clones,
    organizationSnapshot?.employeeNames,
  );
  const savedAssignments = organizationSnapshot?.assignments ?? departmentAssignments;
  // 저장본에 없는 기본 부서는 뒤에 붙인다. 앱에 부서가 새로 생겨도 기존 조직이 그대로 유지된다.
  // 사장이 지운 부서는 삭제 목록에 남으므로 되살아나지 않는다.
  const restoredDepartments = Array.isArray(organizationSnapshot?.departments)
    ? (() => {
      const saved = organizationSnapshot.departments.map((department) => ({ ...department }));
      const savedIds = new Set(saved.map(({ id }) => id));
      const removedIds = new Set(organizationSnapshot?.removedDepartmentIds ?? []);
      const missing = departments.filter(({ id }) => !savedIds.has(id) && !removedIds.has(id));
      return [...saved, ...missing.map((department) => ({ ...department }))];
    })()
    : departments;
  const restoredProjectTeams = Array.isArray(organizationSnapshot?.projectTeams)
    ? organizationSnapshot.projectTeams
      .filter((team) => team && typeof team.id === "string")
      .map((team) => {
        const memberIds = Array.isArray(team.memberIds) ? [...team.memberIds] : [];
        const leaderId = memberIds.includes(team.leaderId) ? team.leaderId : null;
        return { ...team, memberIds, leaderId, subTeams: sanitizeSubTeams(team.subTeams, memberIds) };
      })
    : applyTeamNames(projectTeams, organizationSnapshot?.teamNames);
  const restoredAssignments = createDepartmentAssignments(
    savedAssignments,
    roster,
    restoredDepartments,
    initialDepartmentAssignments,
  );
  return {
    authConfigured: false,
    authUser: null,
    authError: null,
    modelSelections,
    activeScene: "office",
    organizationMode: "functional",
    organizationError: null,
    activeProjectTeamId: null,
    activeSubTeamId: null,
    editingTeamId: null,
    editingDepartmentId: null,
    creatingOrganizationMode: null,
    repository: createRepositorySlice(null),
    integrations: { canvaReady: false, backendReady: false },
    todayUsage,
    usageError: null,
    exchangeRate,
    selectedEmployeeId: null,
    employeeInvokerKey: null,
    employees: applyDepartmentAssignments(roster, restoredAssignments, restoredDepartments),
    departments: restoredDepartments,
    departmentAssignments: restoredAssignments,
    removedDepartmentIds: organizationSnapshot?.removedDepartmentIds ?? [],
    projectTeams: restoredProjectTeams,
    organizationIdCounters: createOrganizationIdCounters(
      organizationSnapshot,
      restoredDepartments,
      restoredProjectTeams,
    ),
    meetings,
    meeting: {
      status: "idle",
      visibleTurns: [],
      currentTurnIndex: -1,
    },
    meetingSchedule: { at: null, error: null },
    briefings: { schedules: {}, results: {}, running: [], cooldowns: {}, error: null },
    minutes: { status: "idle", error: null },
    archive: { entries: [], teamId: null, query: "" },
    workdays: { entries: {}, running: [], cooldowns: {}, error: null },
    directives: { entries: [], draft: null, error: null },
    // 회사가 무엇을 파는지. 직원 프롬프트 맨 위에 붙어 나간다.
    companyKnowledge: { products: [], profile: createProfile({}), editingId: null, error: null },
    questions: { entries: [], answeringId: null, error: null },
    taskforces: { entries: [], draftMemberIds: [], draftFilter: null, running: [], error: null },
    management: { stats: {}, dismissals: [], dismissingId: null, sort: "efficiency", error: null },
    departmentWork: { configs: {}, reports: {}, running: [], error: null },
    connections: createConnectionsState(),
  };
}

export function addDepartment(state, input) {
  const nextCounter = state.organizationIdCounters.department + 1;
  const department = {
    id: `department-${nextCounter}`,
    ...normalizeDepartmentInput(input, state.departments),
  };
  return {
    ...state,
    departments: [...state.departments, department],
    organizationIdCounters: { ...state.organizationIdCounters, department: nextCounter },
    creatingOrganizationMode: null,
    organizationError: null,
  };
}

export function updateDepartment(state, departmentId, input) {
  if (!state.departments.some(({ id }) => id === departmentId)) {
    throw new Error(`존재하지 않는 부서입니다: ${departmentId ?? ""}`);
  }
  const normalized = normalizeDepartmentInput(input, state.departments, departmentId);
  const departments = state.departments.map((department) => (
    department.id === departmentId ? { ...department, ...normalized } : department
  ));
  return {
    ...state,
    departments,
    employees: applyDepartmentAssignments(state.employees, state.departmentAssignments, departments),
    editingDepartmentId: null,
    organizationError: null,
  };
}

export function deleteDepartment(state, departmentId) {
  if (!state.departments.some(({ id }) => id === departmentId)) {
    throw new Error(`존재하지 않는 부서입니다: ${departmentId ?? ""}`);
  }
  const departments = state.departments.filter(({ id }) => id !== departmentId);
  const departmentAssignments = Object.fromEntries(Object.entries(state.departmentAssignments).map(
    ([employeeId, assignedDepartmentId]) => [
      employeeId,
      assignedDepartmentId === departmentId ? null : assignedDepartmentId,
    ],
  ));
  return {
    ...state,
    departments,
    departmentAssignments,
    // 지운 기본 부서가 다음 실행 때 되살아나지 않게 기억해 둔다.
    removedDepartmentIds: [...new Set([...(state.removedDepartmentIds ?? []), departmentId])],
    employees: applyDepartmentAssignments(state.employees, departmentAssignments, departments),
    editingDepartmentId: state.editingDepartmentId === departmentId ? null : state.editingDepartmentId,
    organizationError: null,
  };
}

export function addProjectTeam(state, input) {
  const nextCounter = state.organizationIdCounters.project + 1;
  const team = {
    id: createProjectTeamId(nextCounter),
    ...normalizeProjectTeamInput(input, state),
  };
  return {
    ...state,
    projectTeams: [...state.projectTeams, team],
    organizationIdCounters: { ...state.organizationIdCounters, project: nextCounter },
    creatingOrganizationMode: null,
    organizationError: null,
  };
}

export function updateProjectTeam(state, teamId, input) {
  requireProjectTeam(state, teamId);
  const normalized = normalizeProjectTeamInput(input, state, teamId);
  return {
    ...state,
    projectTeams: state.projectTeams.map((team) => (
      team.id === teamId ? { ...team, ...normalized } : team
    )),
    editingTeamId: null,
    organizationError: null,
  };
}

export function deleteProjectTeam(state, teamId) {
  requireProjectTeam(state, teamId);
  const deletesRepositoryTeam = state.repository.teamId === teamId;
  return {
    ...state,
    projectTeams: state.projectTeams.filter(({ id }) => id !== teamId),
    activeProjectTeamId: state.activeProjectTeamId === teamId ? null : state.activeProjectTeamId,
    editingTeamId: state.editingTeamId === teamId ? null : state.editingTeamId,
    repository: deletesRepositoryTeam ? createRepositorySlice(null) : state.repository,
    organizationError: null,
  };
}

export function renameEmployee(state, employeeId, name) {
  return { ...state, employees: renameEmployeeRoster(state.employees, employeeId, name) };
}

export function updateUsageError(state, usageError) {
  return state.usageError === usageError ? state : { ...state, usageError };
}

export function duplicateEmployee(state, employeeId) {
  const source = state.employees.find(({ id }) => id === employeeId);
  if (!source) throw new Error(`존재하지 않는 직원입니다: ${employeeId ?? ""}`);

  const employees = duplicateEmployeeRoster(state.employees, employeeId);
  const previousIds = new Set(state.employees.map(({ id }) => id));
  const clone = employees.find(({ id }) => !previousIds.has(id));
  const departmentAssignments = {
    ...state.departmentAssignments,
    [clone.id]: state.departmentAssignments[employeeId] ?? null,
  };
  return {
    ...state,
    employees: applyDepartmentAssignments(employees, departmentAssignments, state.departments),
    departmentAssignments,
  };
}

export function updateOrganizationError(state, organizationError) {
  return state.organizationError === organizationError
    ? state
    : { ...state, organizationError };
}

export function moveEmployeeDepartment(state, employeeId, departmentId) {
  const departmentAssignments = moveEmployeeToDepartment(
    state.departmentAssignments,
    employeeId,
    departmentId,
    state.employees,
    state.departments,
  );
  if (departmentAssignments === state.departmentAssignments) return state;
  return {
    ...state,
    departmentAssignments,
    employees: applyDepartmentAssignments(state.employees, departmentAssignments, state.departments),
  };
}

export function createRepositorySlice(teamId, subTeamId = null) {
  return {
    teamId,
    subTeamId,
    status: "idle",
    files: [],
    inheritedFiles: [],
    error: null,
    linkError: null,
    busy: false,
    viewer: null,
  };
}

export function setRepositoryTeam(state, teamId, subTeamId = null) {
  if (state.repository.teamId === teamId && state.repository.subTeamId === subTeamId) return state;
  requireProjectTeam(state, teamId);
  return { ...state, repository: createRepositorySlice(teamId, subTeamId) };
}

export function updateRepository(state, patch) {
  return { ...state, repository: { ...state.repository, ...patch } };
}

export function updateIntegrations(state, patch) {
  return { ...state, integrations: { ...state.integrations, ...patch } };
}

function requireProjectTeam(state, teamId) {
  const team = state.projectTeams.find(({ id }) => id === teamId);
  if (!team) {
    throw new Error(`존재하지 않는 프로젝트 팀입니다: ${teamId ?? ""}`);
  }
  return team;
}

export function selectProjectTeam(state, teamId, subTeamId = null) {
  requireProjectTeam(state, teamId);
  if (state.activeProjectTeamId === teamId && state.activeSubTeamId === subTeamId) return state;
  return { ...state, activeProjectTeamId: teamId, activeSubTeamId: subTeamId };
}

export function clearProjectTeamFilter(state) {
  return state.activeProjectTeamId === null && state.activeSubTeamId === null
    ? state
    : { ...state, activeProjectTeamId: null, activeSubTeamId: null };
}

export function beginTeamRename(state, teamId) {
  requireProjectTeam(state, teamId);
  return { ...state, editingTeamId: teamId, organizationError: null };
}

export function cancelTeamRename(state) {
  return { ...state, editingTeamId: null, organizationError: null };
}

export function renameProjectTeam(state, teamId, rawName) {
  const team = requireProjectTeam(state, teamId);
  if (!isValidTeamName(rawName)) {
    return updateOrganizationError(
      state,
      `팀 이름은 공백 제외 1~${TEAM_NAME_MAX_LENGTH}자로 입력해 주세요.`,
    );
  }

  const name = rawName.trim();
  const projectTeams = name === team.name
    ? state.projectTeams
    : state.projectTeams.map((entry) => (entry.id === teamId ? { ...entry, name } : entry));
  return {
    ...state,
    projectTeams,
    editingTeamId: null,
    organizationError: null,
  };
}

export function updateConnections(state, connections) {
  return state.connections === connections ? state : { ...state, connections };
}

export function updateModelSelections(state, modelSelections) {
  return state.modelSelections === modelSelections ? state : { ...state, modelSelections };
}

export function updateAuthConfigured(state, authConfigured) {
  return state.authConfigured === authConfigured ? state : { ...state, authConfigured };
}

export function updateAuthUser(state, authUser) {
  return state.authUser === authUser ? state : { ...state, authUser, authError: null };
}

export function updateAuthError(state, authError) {
  return state.authError === authError ? state : { ...state, authError };
}

export function updateMeetingSchedule(state, patch) {
  return { ...state, meetingSchedule: { ...state.meetingSchedule, ...patch } };
}

export function updateMinutes(state, patch) {
  return { ...state, minutes: { ...state.minutes, ...patch } };
}

export function updateArchive(state, patch) {
  return { ...state, archive: { ...state.archive, ...patch } };
}

export function updateBriefings(state, patch) {
  return { ...state, briefings: { ...state.briefings, ...patch } };
}

export function updateWorkdays(state, patch) {
  return { ...state, workdays: { ...state.workdays, ...patch } };
}

export function updateDirectives(state, patch) {
  return { ...state, directives: { ...state.directives, ...patch } };
}

export function updateCompanyKnowledge(state, patch) {
  return { ...state, companyKnowledge: { ...state.companyKnowledge, ...patch } };
}

export function updateTaskforces(state, patch) {
  return { ...state, taskforces: { ...state.taskforces, ...patch } };
}

export function updateQuestions(state, patch) {
  return { ...state, questions: { ...state.questions, ...patch } };
}

export function updateManagement(state, patch) {
  return { ...state, management: { ...state.management, ...patch } };
}

export function updateDepartmentWork(state, patch) {
  return { ...state, departmentWork: { ...state.departmentWork, ...patch } };
}

export function updateMeeting(state, meeting) {
  return state.meeting === meeting ? state : { ...state, meeting };
}

export function updateTodayUsage(state, todayUsage) {
  return state.todayUsage === todayUsage ? state : { ...state, todayUsage };
}

export function updateExchangeRate(state, exchangeRate) {
  return state.exchangeRate === exchangeRate ? state : { ...state, exchangeRate };
}

export function switchOrganization(state, mode) {
  if (!organizationModes.has(mode)) {
    throw new Error(`지원하지 않는 조직 모드입니다: ${mode}`);
  }

  if (state.organizationMode === mode) {
    return state;
  }

  return { ...state, organizationMode: mode };
}

export function selectEmployee(state, employeeId) {
  if (typeof employeeId !== "string" || employeeId.length === 0) {
    throw new Error("유효한 직원 식별자가 필요합니다.");
  }

  if (!state.employees.some(({ id }) => id === employeeId)) {
    throw new Error(`존재하지 않는 직원입니다: ${employeeId}`);
  }

  if (state.selectedEmployeeId === employeeId) {
    return state;
  }

  return { ...state, selectedEmployeeId: employeeId };
}
