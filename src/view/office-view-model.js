import { isProviderConnected, providerCatalog } from "../domain/connections.js";
import { DEPARTMENT_APPS, departmentConfigOf } from "../domain/department-work.js";
import { resolveEmployeeModel } from "../domain/model-selection.js";
import { createDashboardMetrics, systemStatus } from "../domain/metrics.js";
import { DAILY_USAGE_BUDGET_KRW } from "../data/usage-config.js";
import {
  baseNameOf,
  fileKind,
  findEmployeeTeam,
  folderOf,
  formatFileSize,
  groupByFolder,
  sortRepositoryFiles,
} from "../domain/repository.js";
import { isLinkFile } from "../domain/repository-links.js";
import { formatRemainingLabel } from "../domain/meeting-schedule.js";
import { filterArchive, formatArchiveDate } from "../domain/meeting-archive.js";
import {
  briefingKey,
  BRIEFING_SECTIONS,
  BRIEFING_STATUS,
  formatBriefingTime,
} from "../domain/leader-briefing.js";
import {
  collectLeaderChain,
  collectSubTreeMemberIds,
  findSuperiorLeader,
  flattenSubTeams,
  leaderTitleForDepth,
} from "../domain/sub-teams.js";
import { ASSIGNMENT_STATUS, workdayProgress } from "../domain/workday.js";
import { DIRECTIVE_STATUS, directiveSourceLabel } from "../domain/directives.js";
import { pendingQuestions, QUESTION_STATUS } from "../domain/questions.js";
import {
  efficiencyBoard,
  efficiencyGrade,
  emptyEmployeeStats,
  formatTokenCount,
  totalTokensOf,
} from "../domain/employee-stats.js";
import { sitSpriteFor, walkSpriteFor } from "../data/sprite-sheets.js";
import { isInFrontOfDesk, isStaged, seatFor } from "../data/office-seats.js";

const modeLabels = {
  functional: "기능 조직",
  project: "프로젝트 팀",
};

const connectionStatusLabels = {
  disconnected: "미연결",
  verifying: "확인 중",
  connected: "연결됨",
  failed: "연결 실패",
};

function toConnectionCard(provider, state) {
  const connection = state.connections[provider.id];
  const assignedEmployees = provider.kind === "llm"
    ? state.employees
      .filter((employee) => resolveEmployeeModel(employee, state.modelSelections).providerId === provider.id)
      .map(({ name }) => name)
    : [];

  return {
    ...provider,
    status: connection.status,
    statusLabel: connectionStatusLabels[connection.status],
    detail: connection.detail,
    error: connection.error,
    assignedEmployees,
    oauthReady: provider.connect !== "oauth" || state.integrations.canvaReady,
    // 서버 열쇠를 쓰는 채널은 함수가 있는 배포본에서만 연결된다.
    serverReady: provider.connect !== "server" || state.integrations.backendReady,
  };
}

function toEmployeeConnection(resolved, state) {
  if (!resolved.providerId) return null;

  const status = state.connections[resolved.providerId].status;
  return { status, label: connectionStatusLabels[status] };
}

function toModelPicker(employee, resolved, state) {
  const groups = providerCatalog
    .filter(({ kind }) => kind === "llm")
    .map((provider) => ({
      providerId: provider.id,
      label: provider.label,
      models: state.connections[provider.id].status === "connected"
        ? state.connections[provider.id].detail?.models ?? []
        : [],
    }))
    .filter((group) => group.models.length > 0);

  const value = resolved.providerId && resolved.modelId
    ? `${resolved.providerId}::${resolved.modelId}`
    : "";
  const currentInGroups = groups.some(
    (group) => group.providerId === resolved.providerId && group.models.includes(resolved.modelId),
  );
  const providerLabel = providerCatalog.find(({ id }) => id === resolved.providerId)?.label
    ?? employee.provider;

  return {
    value,
    currentModelId: resolved.modelId,
    currentInGroups,
    providerLabel,
    groups,
    hasOptions: groups.length > 0,
  };
}

function toCharacter(employee, state) {
  // 자리가 정해진 사람은 그 책상이 기본 위치입니다.
  const seat = seatFor(employee);
  const position = seat ?? employee.defaultPosition;

  if (!Number.isFinite(position?.x) || !Number.isFinite(position?.y)) {
    throw new Error(`${employee.name}의 캐릭터 위치가 올바르지 않습니다.`);
  }

  return {
    id: employee.id,
    baseEmployeeId: employee.baseEmployeeId,
    name: employee.name,
    role: employee.role,
    status: employee.status,
    sprite: employee.sprite,
    walkSprite: walkSpriteFor(employee),
    // 무대에 올린 사람만 앉은 그림을 갖는다. 나머지는 그림이 준비되면 더한다.
    staged: isStaged(employee),
    // 책상 앞자리는 책상 그림보다 위로 올린다.
    inFront: isInFrontOfDesk(employee),
    sitSprite: seat && isStaged(employee) ? sitSpriteFor(employee) : null,
    position,
    accent: employee.accent,
    allocation: employee.allocation,
    selected: state.selectedEmployeeId === employee.id,
  };
}

function toOrganizationMember(employee, state) {
  return {
    ...toCharacter(employee, state),
    department: employee.department,
    departmentId: state.departmentAssignments[employee.id],
    projectRole: employee.projectRole,
    model: employee.model,
  };
}

function toOrganization(state) {
  if (state.organizationMode === "project") {
    return {
      mode: "project",
      error: state.organizationError,
      groups: state.projectTeams.map((team) => {
        const members = team.memberIds
          .map((id) => state.employees.find((employee) => employee.id === id))
          .filter(Boolean)
          .map((employee) => toOrganizationMember(employee, state));
        const memberById = new Map(members.map((member) => [member.id, member]));
        const toNode = (node, depth = 1) => {
          const superior = findSuperiorLeader(team, node.id);
          return {
            id: node.id,
            name: node.name,
            leaderId: node.leaderId ?? null,
            leaderName: memberById.get(node.leaderId)?.name ?? null,
            leaderTitle: leaderTitleForDepth(depth),
            superiorName: superior ? memberById.get(superior.employeeId)?.name ?? null : null,
            superiorTitle: superior ? leaderTitleForDepth(superior.depth) : null,
            members: node.memberIds.map((memberId) => memberById.get(memberId)).filter(Boolean),
            children: (node.children ?? []).map((child) => toNode(child, depth + 1)),
          };
        };
        const subTeams = (team.subTeams ?? []).map((node) => toNode(node));
        const flat = flattenSubTeams(team.subTeams ?? []);
        const assignedIds = new Set(flat.flatMap(({ memberIds }) => memberIds));
        return {
          ...team,
          members,
          subTeams,
          subTeamOptions: flat.map(({ id, path }) => ({ id, label: path.join(" › ") })),
          unassignedMembers: members.filter(({ id }) => !assignedIds.has(id)),
          leaderId: team.leaderId ?? null,
          leaderName: memberById.get(team.leaderId)?.name ?? null,
          leaderTitle: leaderTitleForDepth(0),
          leaderChain: collectLeaderChain(team).map((entry) => ({
            ...entry,
            employeeName: memberById.get(entry.employeeId)?.name ?? entry.employeeId,
            title: leaderTitleForDepth(entry.depth),
          })),
          count: members.length,
          renamable: true,
          editing: state.editingTeamId === team.id,
          viewing: state.activeProjectTeamId === team.id,
          editable: true,
        };
      }),
      departments: state.departments,
      availableEmployees: state.employees.map((employee) => toOrganizationMember(employee, state)),
    };
  }

  const departmentGroups = state.departments.map((department) => {
    const members = state.employees
      .filter((employee) => state.departmentAssignments[employee.id] === department.id)
      .map((employee) => toOrganizationMember(employee, state));
    const config = departmentConfigOf(state.departmentWork.configs, department.id);
    return {
      ...department,
      members,
      count: members.length,
      editable: true,
      work: {
        prompt: config.prompt,
        repo: config.repo ?? "",
        apps: DEPARTMENT_APPS.map(({ id, label }) => ({
          id,
          label,
          selected: config.apps.includes(id),
          connected: isProviderConnected(state.connections, id),
        })),
        running: state.departmentWork.running.includes(department.id),
        reports: (state.departmentWork.reports[department.id] ?? []).slice(0, 8).map((entry) => ({
          ...entry,
          statusLabel: ASSIGNMENT_STATUS[entry.status] ?? entry.status,
          dateLabel: entry.at ? formatArchiveDate(entry.at) : "",
        })),
        reportCount: (state.departmentWork.reports[department.id] ?? []).length,
      },
    };
  });
  const unassignedMembers = state.employees
    .filter((employee) => state.departmentAssignments[employee.id] === null)
    .map((employee) => toOrganizationMember(employee, state));

  return {
    mode: "functional",
    error: state.organizationError,
    workError: state.departmentWork.error,
    groups: [
      ...departmentGroups,
      {
        id: "unassigned",
        name: "미배치",
        description: "기본 소속 부서를 선택할 수 있습니다.",
        accent: "#91877a",
        members: unassignedMembers,
        count: unassignedMembers.length,
      },
    ],
    departments: state.departments,
    availableEmployees: state.employees.map((employee) => toOrganizationMember(employee, state)),
  };
}

function toRepositoryView(state) {
  const dateFormatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "short", timeStyle: "short" });
  const toFileView = (file) => ({
    ...file,
    kind: fileKind(file.name, file.contentType),
    baseName: baseNameOf(file.name),
    folder: folderOf(file.name),
    sizeLabel: formatFileSize(file.size),
    dateLabel: file.updatedAt ? dateFormatter.format(new Date(file.updatedAt)) : "-",
  });
  const toLinkView = (file) => ({
    path: file.path,
    inheritedFrom: file.inheritedFrom ?? null,
    title: file.link?.title ?? baseNameOf(file.name).replace(/\.link\.json$/, ""),
    url: file.link?.url ?? "",
    note: file.link?.note ?? "",
    broken: !file.link,
    dateLabel: file.updatedAt ? dateFormatter.format(new Date(file.updatedAt)) : "-",
  });
  const splitLinks = (files) => ({
    links: files.filter((file) => isLinkFile(file.name)).map(toLinkView),
    documents: sortRepositoryFiles(files.filter((file) => !isLinkFile(file.name))).map(toFileView),
  });
  const activeTeam = state.projectTeams.find(({ id }) => id === state.repository.teamId) ?? null;
  const activeSubTeamId = state.repository.subTeamId;

  // 프로젝트 팀과 그 아래 세부 팀을 모두 저장소 탭으로 펼친다.
  const teams = state.projectTeams.flatMap((team) => [
    {
      key: team.id,
      teamId: team.id,
      subTeamId: null,
      name: team.name,
      depth: 0,
      active: team.id === state.repository.teamId && activeSubTeamId === null,
    },
    ...flattenSubTeams(team.subTeams ?? []).map((node) => ({
      key: node.id,
      teamId: team.id,
      subTeamId: node.id,
      name: node.path.join(" › "),
      depth: node.depth + 1,
      active: team.id === state.repository.teamId && node.id === activeSubTeamId,
    })),
  ]);
  const activeSubTeam = activeTeam && activeSubTeamId
    ? flattenSubTeams(activeTeam.subTeams ?? []).find(({ id }) => id === activeSubTeamId) ?? null
    : null;

  return {
    teams,
    teamId: state.repository.teamId,
    subTeamId: activeSubTeamId,
    teamName: activeSubTeam
      ? `${activeTeam.name} · ${activeSubTeam.path.join(" › ")}`
      : activeTeam?.name ?? "",
    status: state.repository.status,
    error: state.repository.error,
    busy: state.repository.busy,
    configured: state.authConfigured,
    signedIn: Boolean(state.authUser),
    viewer: state.repository.viewer,
    ...(() => {
      const own = splitLinks(state.repository.files);
      const inherited = splitLinks(state.repository.inheritedFiles ?? []);
      return {
        files: own.documents,
        folders: groupByFolder(own.documents),
        links: own.links,
        inheritedFiles: inherited.documents,
        inheritedFolders: groupByFolder(inherited.documents),
        inheritedLinks: inherited.links,
      };
    })(),
    linkError: state.repository.linkError ?? null,
  };
}

// 팀장이 있는 조직마다 일일 보고 카드를 만든다.
function toBriefingUnits(state) {
  const employeeById = new Map(state.employees.map((employee) => [employee.id, employee]));

  return state.projectTeams.flatMap((team) => {
    const units = [];
    const push = (subTeamId, name, leaderId, depth, memberIds) => {
      if (!leaderId) return;
      const key = briefingKey(team.id, subTeamId);
      const schedule = state.briefings.schedules[key] ?? null;
      const result = state.briefings.results[key] ?? null;
      units.push({
        key,
        teamId: team.id,
        subTeamId,
        name,
        depth,
        leaderName: employeeById.get(leaderId)?.name ?? leaderId,
        leaderTitle: leaderTitleForDepth(depth),
        memberCount: memberIds.length,
        time: schedule?.time ?? "",
        timeLabel: schedule ? formatBriefingTime(schedule.time) : "",
        running: state.briefings.running.includes(key),
        result: result ? {
          dateLabel: result.dateLabel,
          status: result.status ?? "pending",
          statusLabel: BRIEFING_STATUS[result.status ?? "pending"],
          revisionNote: result.revisionNote ?? "",
          sections: BRIEFING_SECTIONS
            .map(({ key: sectionKey, label }) => ({ label, text: result[sectionKey] ?? "" }))
            .filter(({ text }) => text.length > 0),
        } : null,
      });
    };

    push(null, team.name, team.leaderId ?? null, 0, team.memberIds);
    for (const node of flattenSubTeams(team.subTeams ?? [])) {
      push(node.id, node.path.join(" › "), node.leaderId ?? null, node.depth + 1, node.memberIds);
    }
    return units;
  });
}

// 직원 하나의 지표 카드를 만든다. 관리 탭과 직원 패널이 같이 쓴다.
function toEmployeeStatsView(employee, stats, scoreOf) {
  const entry = stats[employee.id] ?? emptyEmployeeStats();
  const score = scoreOf(entry);
  const grade = efficiencyGrade(score);
  return {
    tokensLabel: `입력 ${formatTokenCount(entry.tokensIn)} · 출력 ${formatTokenCount(entry.tokensOut)}`,
    totalTokens: totalTokensOf(entry),
    totalTokensLabel: formatTokenCount(totalTokensOf(entry)),
    calls: entry.calls,
    done: entry.done,
    blocked: entry.blocked,
    meetingTurns: entry.meetingTurns,
    briefings: entry.briefings,
    toolCalls: entry.toolCalls,
    workLabel: `완료 ${entry.done} · 막힘 ${entry.blocked} · 발언 ${entry.meetingTurns} · 보고 ${entry.briefings} · 도구 ${entry.toolCalls}`,
    score,
    grade,
  };
}

// 합동 작업반: 부서를 가로질러 묶은 사람들과 그들이 낸 관점.
function toTaskforceView(state) {
  const employeeById = new Map(state.employees.map((employee) => [employee.id, employee]));
  const departmentName = (employeeId) => {
    const id = state.departmentAssignments[employeeId];
    return state.departments.find((department) => department.id === id)?.name ?? "미배치";
  };

  const draftFilter = state.taskforces.draftFilter;
  const everyone = state.employees.map((employee) => ({
    id: employee.id,
    name: employee.name,
    role: employee.role,
    departmentId: state.departmentAssignments[employee.id] ?? null,
    department: departmentName(employee.id),
    picked: state.taskforces.draftMemberIds.includes(employee.id),
  }));

  // 부서와 프로젝트 팀을 나란히 걸러 볼 수 있게 묶음 탭을 만든다.
  const toFilter = (kind, id, name, memberIds) => {
    const members = everyone.filter(({ id: employeeId }) => memberIds.includes(employeeId));
    return {
      key: `${kind}:${id}`,
      kind,
      id,
      name,
      count: members.length,
      pickedCount: members.filter(({ picked }) => picked).length,
      active: draftFilter === `${kind}:${id}`,
      allPicked: members.length > 0 && members.every(({ picked }) => picked),
      memberIds,
    };
  };

  const departmentFilters = state.departments
    .map((department) => toFilter(
      "department",
      department.id,
      department.name,
      everyone.filter(({ departmentId }) => departmentId === department.id).map(({ id }) => id),
    ))
    .filter(({ count }) => count > 0);

  const teamFilters = state.projectTeams
    .map((team) => toFilter("team", team.id, team.name, team.memberIds ?? []))
    .filter(({ count }) => count > 0);

  const activeFilter = [...departmentFilters, ...teamFilters].find(({ active }) => active) ?? null;

  return {
    error: state.taskforces.error,
    draftMemberIds: state.taskforces.draftMemberIds,
    draftFilter,
    departmentFilters,
    teamFilters,
    totalCount: everyone.length,
    candidates: activeFilter
      ? everyone.filter(({ id }) => activeFilter.memberIds.includes(id))
      : everyone,
    entries: state.taskforces.entries.map((entry) => {
      const members = entry.memberIds
        .map((id) => employeeById.get(id))
        .filter(Boolean)
        .map((employee) => ({
          id: employee.id,
          name: employee.name,
          department: departmentName(employee.id),
          reported: entry.reports.some((report) => report.employeeId === employee.id),
        }));
      return {
        id: entry.id,
        name: entry.name,
        instruction: entry.instruction,
        running: state.taskforces.running.includes(entry.id),
        meetingCount: entry.meetingCount,
        members,
        departments: [...new Set(members.map(({ department }) => department))],
        doneCount: members.filter(({ reported }) => reported).length,
        ready: members.length >= 2 && members.every(({ reported }) => reported),
        reports: entry.reports.slice(0, 10).map((report) => ({
          ...report,
          dateLabel: report.at ? formatArchiveDate(report.at) : "",
        })),
      };
    }),
  };
}

// 직원 관리 탭: 전 직원 지표와 해고 명단.
function toManagementView(state) {
  const { scoreOf } = efficiencyBoard(state.management.stats);

  const rows = state.employees.map((employee) => ({
    id: employee.id,
    name: employee.name,
    role: employee.role,
    department: employee.department,
    stats: toEmployeeStatsView(employee, state.management.stats, scoreOf),
    dismissing: state.management.dismissingId === employee.id,
  }));

  const sorted = state.management.sort === "name"
    ? [...rows].sort((a, b) => a.name.localeCompare(b.name, "ko"))
    : [...rows].sort((a, b) => (a.stats.score ?? 101) - (b.stats.score ?? 101));

  return {
    rows: sorted,
    sort: state.management.sort,
    error: state.management.error,
    dismissals: state.management.dismissals.map((entry) => ({
      ...entry,
      dateLabel: entry.firedAt ? formatArchiveDate(entry.firedAt) : "",
    })),
  };
}

// 사장 지시 목록과 작성 폼에 필요한 값들을 만든다.
function toDirectivesView(state) {
  const employeeById = new Map(state.employees.map((employee) => [employee.id, employee]));
  const teamNames = new Map(state.projectTeams.map(({ id, name }) => [id, name]));

  const targetLabel = (target) => {
    if (target.type === "team") return teamNames.get(target.teamId) ?? "삭제된 팀";
    if (target.type === "employee") return employeeById.get(target.employeeId)?.name ?? "퇴사한 직원";
    return "전 직원";
  };

  return {
    draft: state.directives.draft,
    error: state.directives.error,
    activeCount: state.directives.entries.filter(({ status }) => status === "active").length,
    questions: {
      error: state.questions.error,
      answeringId: state.questions.answeringId,
      pendingCount: pendingQuestions(state.questions.entries).length,
      entries: state.questions.entries.map((entry) => ({
        id: entry.id,
        employeeName: employeeById.get(entry.employeeId)?.name ?? entry.employeeName,
        task: entry.task,
        unitName: entry.unitName,
        text: entry.text,
        answer: entry.answer,
        status: entry.status,
        statusLabel: QUESTION_STATUS[entry.status],
        dateLabel: entry.askedAt ? formatArchiveDate(entry.askedAt) : "",
      })),
    },
    teams: state.projectTeams.map(({ id, name }) => ({ id, name })),
    employees: state.employees.map(({ id, name, role }) => ({ id, name, role })),
    entries: state.directives.entries.map((entry) => ({
      id: entry.id,
      text: entry.text,
      status: entry.status,
      statusLabel: DIRECTIVE_STATUS[entry.status],
      targetLabel: targetLabel(entry.target),
      sourceLabel: directiveSourceLabel(entry.source),
      dateLabel: entry.createdAt ? formatArchiveDate(entry.createdAt) : "",
      replies: (entry.replies ?? []).map((reply) => ({
        employeeName: reply.employeeName ?? reply.employeeId,
        text: reply.text ?? "",
      })),
    })),
  };
}

// 승인된 계획이 실제로 어떻게 굴러가고 있는지 보여 준다.
function toWorkdayView(state) {
  const employeeById = new Map(state.employees.map((employee) => [employee.id, employee]));
  const units = toBriefingUnits(state);
  const running = state.workdays.running;

  const cards = units
    .map((unit) => {
      const workday = state.workdays.entries[unit.key] ?? null;
      const approved = unit.result?.status === "approved";
      if (!workday && !approved) return null;

      const progress = workday ? workdayProgress(workday) : { done: 0, total: 0 };
      return {
        key: unit.key,
        unitName: unit.name,
        leaderName: unit.leaderName,
        leaderTitle: unit.leaderTitle,
        approved,
        running: running.some((entry) => entry.startsWith(`${unit.key}::`)),
        meetingActive: state.meeting.auto === true && state.meeting.workdayKey === unit.key,
        dateKey: workday?.dateKey ?? "",
        progress,
        progressLabel: `${progress.done}/${progress.total} 완료`,
        wrapUpDone: workday?.wrapUpDone === true,
        meetingCount: workday?.meetings.length ?? 0,
        assignments: (workday?.assignments ?? []).map((assignment) => ({
          id: assignment.id,
          employeeId: assignment.employeeId,
          name: employeeById.get(assignment.employeeId)?.name ?? assignment.employeeName,
          role: employeeById.get(assignment.employeeId)?.role ?? "",
          task: assignment.task,
          status: assignment.status,
          statusLabel: ASSIGNMENT_STATUS[assignment.status],
          note: assignment.note,
          deliverable: assignment.deliverable ?? "",
          nextStep: assignment.nextStep ?? "",
          working: running.includes(`${unit.key}::${assignment.id}`),
          waitingAnswer: state.questions.entries.some((entry) => (
            entry.status === "pending"
            && entry.employeeId === assignment.employeeId
            && entry.assignmentId === assignment.id
          )),
        })),
        log: (workday?.log ?? []).slice(-12).reverse().map((entry) => ({
          id: entry.id,
          name: entry.employeeName,
          statusLabel: ASSIGNMENT_STATUS[entry.status] ?? entry.status,
          status: entry.status,
          note: entry.note,
        })),
      };
    })
    .filter(Boolean);

  return {
    cards,
    error: state.workdays.error,
    pendingCount: units.filter((unit) => unit.result && unit.result.status !== "approved").length,
  };
}

export function createOfficeViewModel(state) {
  const selectedEmployee = state.employees.find(({ id }) => id === state.selectedEmployeeId) ?? null;
  const isMeetingVisible = state.meeting.status !== "idle";
  const currentTurn = state.meeting.visibleTurns.at(-1) ?? null;
  const activeTeam = state.projectTeams.find(({ id }) => id === state.activeProjectTeamId) ?? null;
  const activeSubTeam = activeTeam && state.activeSubTeamId
    ? flattenSubTeams(activeTeam.subTeams ?? []).find(({ id }) => id === state.activeSubTeamId) ?? null
    : null;
  const filterMemberIds = activeSubTeam
    ? collectSubTreeMemberIds(activeSubTeam)
    : activeTeam?.memberIds ?? null;
  const visibleEmployees = filterMemberIds
    ? state.employees.filter(({ id }) => filterMemberIds.includes(id))
    : state.employees;
  const filterLabel = activeSubTeam
    ? `${activeTeam.name} · ${activeSubTeam.name}`
    : activeTeam?.name ?? null;
  const todayUsage = state.todayUsage && state.exchangeRate?.rate
    ? { ...state.todayUsage, costKrw: state.todayUsage.costUsd * state.exchangeRate.rate }
    : state.todayUsage;
  // 지금 돌고 있는 것. 업무와 부서 일을 함께 센다.
  const runningIds = [...state.workdays.running, ...state.departmentWork.running];
  const dashboardMetrics = createDashboardMetrics({
    employees: state.employees,
    workdays: state.workdays.entries,
    runningIds,
    todayUsage,
    budgetKrw: DAILY_USAGE_BUDGET_KRW,
  });
  if (state.usageError) dashboardMetrics[2].detail = state.usageError;

  const status = systemStatus({
    errors: [
      state.workdays.error,
      state.briefings.error,
      state.departmentWork.error,
      state.questions.error,
      state.organizationError,
      state.companyKnowledge.error,
      state.usageError,
    ],
    employeeCount: state.employees.length,
    runningCount: runningIds.length,
  });

  return {
    employeeCount: state.employees.length,
    auth: {
      configured: state.authConfigured,
      user: state.authUser,
      error: state.authError,
    },
    activeScene: state.activeScene,
    brand: state.companyKnowledge.profile,
    companyKnowledge: {
      products: state.companyKnowledge.products,
      profile: state.companyKnowledge.profile,
      editingId: state.companyKnowledge.editingId,
      error: state.companyKnowledge.error,
    },
    organizationMode: state.organizationMode,
    organizationLabel: modeLabels[state.organizationMode],
    organization: toOrganization(state),
    metrics: dashboardMetrics,
    systemStatus: status,
    scene: {
      // 아래에서 위로 쌓는 순서입니다. 빈 방 위에 가구, 그 위에 서랍.
      background: "assets/office-room.jpg",
      layers: ["assets/office-furniture.png", "assets/offic_drawer.png"],
      // 캐릭터보다 앞에 덮는 그림. 책상이 앉은 사람의 아랫도리를 가립니다.
      frontLayers: ["assets/office_desk.png"],
      characters: visibleEmployees.map((employee) => toCharacter(employee, state)),
      teamFilter: filterLabel ? { id: activeTeam.id, name: filterLabel } : null,
    },
    teamPanel: {
      title: filterLabel ?? "전체 인원",
      count: visibleEmployees.length,
    },
    repository: toRepositoryView(state),
    archive: (() => {
      const teamNames = new Map(state.projectTeams.map(({ id, name }) => [id, name]));
      const visible = filterArchive(state.archive.entries, {
        teamId: state.archive.teamId,
        query: state.archive.query,
      });
      return {
        teamId: state.archive.teamId,
        query: state.archive.query,
        total: state.archive.entries.length,
        teams: state.projectTeams.map(({ id, name }) => ({
          id,
          name,
          count: state.archive.entries.filter((entry) => entry.teamId === id).length,
        })),
        entries: visible.map((entry) => ({
          ...entry,
          teamName: entry.teamId ? teamNames.get(entry.teamId) ?? "삭제된 팀" : "전사",
          dateLabel: formatArchiveDate(entry.recordedAt),
        })),
      };
    })(),
    briefings: {
      units: toBriefingUnits(state),
      error: state.briefings.error,
      available: state.authConfigured && Boolean(state.authUser),
    },
    workday: toWorkdayView(state),
    directives: toDirectivesView(state),
    management: toManagementView(state),
    taskforces: toTaskforceView(state),
    employeePanel: (() => {
      const resolved = selectedEmployee
        ? resolveEmployeeModel(selectedEmployee, state.modelSelections)
        : null;
      const memberTeam = selectedEmployee
        ? findEmployeeTeam(state.projectTeams, selectedEmployee.id)
        : null;
      const memberTeams = selectedEmployee
        ? state.projectTeams.filter(({ memberIds }) => memberIds.includes(selectedEmployee.id))
        : [];
      return {
        visible: Boolean(selectedEmployee),
        employee: selectedEmployee,
        stats: selectedEmployee
          ? toEmployeeStatsView(selectedEmployee, state.management.stats, efficiencyBoard(state.management.stats).scoreOf)
          : null,
        error: selectedEmployee ? state.organizationError : null,
        connection: resolved ? toEmployeeConnection(resolved, state) : null,
        modelPicker: selectedEmployee ? toModelPicker(selectedEmployee, resolved, state) : null,
        team: memberTeam
          ? {
            id: memberTeam.id,
            name: memberTeam.name,
            fileCount: state.repository.teamId === memberTeam.id && state.repository.status === "ready"
              ? state.repository.files.length
              : null,
          }
          : null,
        teams: memberTeams.map((team) => ({
          id: team.id,
          name: team.name,
          fileCount: state.repository.teamId === team.id && state.repository.status === "ready"
            ? state.repository.files.length
            : null,
        })),
      };
    })(),
    connections: providerCatalog.map((provider) => toConnectionCard(provider, state)),
    meeting: {
      visible: isMeetingVisible,
      status: state.meeting.status,
      title: state.meeting.title ?? "",
      agenda: state.meeting.agenda ?? "",
      phase: state.meeting.phase ?? "",
      turns: state.meeting.visibleTurns,
      speakers: state.employees.map(({ id, name, role, sprite }) => ({ id, name, role, sprite })),
      participantIds: [...new Set((state.meeting.turns ?? []).map(({ speakerId }) => speakerId))],
      currentSpeakerId: currentTurn?.speakerId ?? null,
      currentContent: currentTurn?.content ?? "",
      units: [
        { value: "all", label: "전체 인원" },
        ...state.projectTeams.flatMap((team) => flattenSubTeams(team.subTeams ?? [])
          .map((node) => ({ node, count: collectSubTreeMemberIds(node).length }))
          .filter(({ count }) => count > 0)
          .map(({ node, count }) => ({
            value: `${team.id}::${node.id}`,
            label: `${team.name} · ${node.path.join(" › ")} (${count}명)`,
          }))),
      ],
      activeUnit: state.meeting.custom ? `${state.meeting.teamId}::${state.meeting.subTeamId}` : "all",
      schedule: toMeetingSchedule(state),
      minutes: {
        status: state.minutes.status,
        error: state.minutes.error,
        defaultTo: state.authUser?.email ?? "",
        available: state.authConfigured && Boolean(state.authUser),
      },
    },
  };
}

function toMeetingSchedule(state, now = Date.now()) {
  const at = state.meetingSchedule.at;
  if (!Number.isFinite(at)) {
    return { at: null, error: state.meetingSchedule.error, label: null, remainingLabel: null };
  }

  const formatter = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" });
  return {
    at,
    error: state.meetingSchedule.error,
    label: formatter.format(new Date(at)),
    remainingLabel: formatRemainingLabel(at - now),
  };
}
