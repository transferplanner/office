import { meetings } from "../data/office-data.js";
import {
  addDirective,
  createDirective,
  setDirectiveStatus,
} from "./directives.js";
import { createDismissal, removeEmployeeFromState } from "./dismissal.js";
import { answerQuestion, dismissQuestion } from "./questions.js";
import {
  addTaskforce,
  createTaskforce,
  removeTaskforce,
  updateTaskforce,
} from "./taskforce.js";
import { setDepartmentPrompt, setDepartmentRepo, toggleDepartmentApp } from "./department-work.js";
import { briefingKey, isApprovalStatus, isValidDailyTime } from "./leader-briefing.js";
import { advanceMeeting, startCustomMeeting, startMeeting } from "./meeting.js";
import {
  addSubTeam,
  collectSubTreeMemberIds,
  deleteSubTeam,
  findSubTeam,
  renameSubTeam,
  setSubTeamLeader,
  assignSubTeamMember,
} from "./sub-teams.js";
import {
  addDepartment,
  addProjectTeam,
  beginTeamRename,
  cancelTeamRename,
  clearProjectTeamFilter,
  duplicateEmployee,
  deleteDepartment,
  deleteProjectTeam,
  moveEmployeeDepartment,
  renameEmployee,
  renameProjectTeam,
  selectEmployee,
  selectProjectTeam,
  setRepositoryTeam,
  switchOrganization,
  updateOrganizationError,
  updateDepartment,
  updateProjectTeam,
} from "./office-state.js";
import {
  serializeEmployeeClones,
  serializeEmployeeNames,
} from "./organization.js";

function meetingFocusSelector(meeting) {
  return meeting.status === "running"
    ? '[data-action="advance-meeting"]'
    : '[data-action="restart-meeting"]';
}

export function commitOrganizationChange(previousState, nextState, saveAssignments) {
  const snapshot = {
    assignments: nextState.departmentAssignments,
    clones: serializeEmployeeClones(nextState.employees),
    employeeNames: serializeEmployeeNames(nextState.employees),
    departments: nextState.departments,
    removedDepartmentIds: nextState.removedDepartmentIds ?? [],
    projectTeams: nextState.projectTeams,
    idCounters: nextState.organizationIdCounters,
  };
  return saveAssignments(snapshot)
    ? updateOrganizationError(nextState, null)
    : updateOrganizationError(previousState, "조직 변경을 저장하지 못했습니다. 다시 시도해 주세요.");
}

export function handleUiAction(state, action) {
  if (action.type === "scene") {
    const base = { ...state, activeScene: action.scene, selectedEmployeeId: null };
    const defaultTeamId = state.projectTeams[0]?.id;
    return {
      state: action.scene === "repository" && !state.repository.teamId && defaultTeamId
        ? setRepositoryTeam(base, defaultTeamId)
        : base,
      focusSelector: `[data-action="scene"][data-scene="${action.scene}"]`,
    };
  }

  if (action.type === "open-team-repository") {
    return {
      state: {
        ...setRepositoryTeam(state, action.teamId, action.subTeamId ?? null),
        activeScene: "repository",
        selectedEmployeeId: null,
      },
      focusSelector: `[data-action="repository-team"][data-repo-key="${action.subTeamId ?? action.teamId}"]`,
    };
  }

  if (action.type === "repository-team") {
    return {
      state: setRepositoryTeam(state, action.teamId, action.subTeamId ?? null),
      focusSelector: `[data-action="repository-team"][data-repo-key="${action.subTeamId ?? action.teamId}"]`,
    };
  }

  if (action.type === "organization") {
    return {
      state: switchOrganization(state, action.mode),
      focusSelector: `[data-action="organization"][data-mode="${action.mode}"]`,
    };
  }

  if (action.type === "add-department") {
    return {
      state: addDepartment(state, action.input),
      focusSelector: '[data-form="add-department"] input[name="name"]',
    };
  }

  if (action.type === "update-department") {
    return {
      state: updateDepartment(state, action.departmentId, action.input),
      focusSelector: `[data-organization-summary="department-${action.departmentId}"]`,
    };
  }

  if (action.type === "delete-department") {
    return {
      state: deleteDepartment(state, action.departmentId),
      focusSelector: '[data-form="add-department"] input[name="name"]',
    };
  }

  if (action.type === "add-project-team") {
    return {
      state: addProjectTeam(state, action.input),
      focusSelector: '[data-form="add-project-team"] input[name="name"]',
    };
  }

  if (action.type === "update-project-team") {
    return {
      state: updateProjectTeam(state, action.teamId, action.input),
      focusSelector: `[data-organization-summary="project-${action.teamId}"]`,
    };
  }

  if (action.type === "delete-project-team") {
    return {
      state: deleteProjectTeam(state, action.teamId),
      focusSelector: '[data-form="add-project-team"] input[name="name"]',
    };
  }

  if (action.type === "employee") {
    return {
      state: {
        ...selectEmployee(state, action.employeeId),
        employeeInvokerKey: action.invokerKey,
      },
      focusSelector: ".drawer-close",
    };
  }

  if (action.type === "move-department") {
    return {
      state: moveEmployeeDepartment(state, action.employeeId, action.departmentId),
      focusSelector: `[data-action="move-department"][data-employee-id="${action.employeeId}"]`,
    };
  }

  if (action.type === "duplicate-employee") {
    return {
      state: duplicateEmployee(state, action.employeeId),
      focusSelector: `[data-action="duplicate-employee"][data-employee-id="${action.employeeId}"]`,
    };
  }

  if (action.type === "rename-employee") {
    return {
      state: renameEmployee(state, action.employeeId, action.name),
      focusSelector: `.employee-name-input[data-employee-id="${action.employeeId}"]`,
    };
  }

  if (action.type === "view-project-team") {
    return {
      state: {
        ...selectProjectTeam(state, action.teamId, action.subTeamId ?? null),
        activeScene: "office",
        selectedEmployeeId: null,
      },
      focusSelector: '[data-action="clear-team-filter"]',
    };
  }

  if (action.type === "clear-team-filter") {
    return {
      state: clearProjectTeamFilter(state),
      focusSelector: '[data-action="scene"][data-scene="office"]',
    };
  }

  if (action.type === "edit-team-name") {
    return {
      state: beginTeamRename(state, action.teamId),
      focusSelector: `.team-name-input[data-team-id="${action.teamId}"]`,
    };
  }

  if (action.type === "cancel-team-name") {
    return {
      state: cancelTeamRename(state),
      focusSelector: state.editingTeamId
        ? `[data-action="edit-team-name"][data-team-id="${state.editingTeamId}"]`
        : null,
    };
  }

  if (action.type === "rename-team") {
    const nextState = renameProjectTeam(state, action.teamId, action.name);
    const renamed = nextState.editingTeamId === null && state.editingTeamId !== null;
    return {
      state: nextState,
      focusSelector: renamed
        ? `[data-action="edit-team-name"][data-team-id="${action.teamId}"]`
        : `.team-name-input[data-team-id="${action.teamId}"]`,
    };
  }

  if (action.type === "close-employee") {
    return {
      state: { ...state, selectedEmployeeId: null },
      focusSelector: state.employeeInvokerKey
        ? `[data-invoker-key="${state.employeeInvokerKey}"]`
        : null,
    };
  }

  if (action.type === "start-meeting" || action.type === "restart-meeting") {
    const unit = action.type === "restart-meeting" && state.meeting.custom
      ? { teamId: state.meeting.teamId, subTeamId: state.meeting.subTeamId }
      : { teamId: action.teamId, subTeamId: action.subTeamId };
    const located = unit.teamId && unit.subTeamId
      ? findSubTeam(state.projectTeams, unit.teamId, unit.subTeamId)
      : null;

    const meeting = located
      ? startCustomMeeting(
        {
          title: `${located.team.name} · ${located.subTeam.name} 회의`,
          agenda: `${located.subTeam.name} 팀의 진행 상황과 다음 단계를 논의합니다.`,
          teamId: located.team.id,
          subTeamId: located.subTeam.id,
        },
        collectSubTreeMemberIds(located.subTeam)
          .map((memberId) => state.employees.find(({ id }) => id === memberId))
          .filter(Boolean),
      )
      : startMeeting("auth-strategy", meetings);
    return {
      state: { ...state, meeting },
      focusSelector: meetingFocusSelector(meeting),
    };
  }

  if (action.type === "add-sub-team") {
    const parentId = action.parentId ?? null;
    return {
      state: addSubTeam(state, action.teamId, parentId, action.name),
      focusSelector: `.sub-team-add-input[data-parent-key="${parentId ?? action.teamId}"]`,
    };
  }

  if (action.type === "rename-sub-team") {
    return {
      state: renameSubTeam(state, action.teamId, action.subTeamId, action.name),
      focusSelector: `.sub-team-name-input[data-sub-team-id="${action.subTeamId}"]`,
    };
  }

  if (action.type === "delete-sub-team") {
    return {
      state: deleteSubTeam(state, action.teamId, action.subTeamId),
      focusSelector: `.sub-team-add-input[data-parent-key="${action.teamId}"]`,
    };
  }

  if (action.type === "set-department-prompt") {
    return {
      state: {
        ...state,
        departmentWork: {
          ...state.departmentWork,
          configs: setDepartmentPrompt(state.departmentWork.configs, action.departmentId, action.prompt),
          error: null,
        },
      },
      focusSelector: null,
    };
  }

  if (action.type === "set-department-repo") {
    return {
      state: {
        ...state,
        departmentWork: {
          ...state.departmentWork,
          configs: setDepartmentRepo(state.departmentWork.configs, action.departmentId, action.repo),
          error: null,
        },
      },
      focusSelector: null,
    };
  }

  if (action.type === "toggle-department-app") {
    return {
      state: {
        ...state,
        departmentWork: {
          ...state.departmentWork,
          configs: toggleDepartmentApp(state.departmentWork.configs, action.departmentId, action.appId),
          error: null,
        },
      },
      focusSelector: `[data-action="toggle-department-app"][data-department-id="${action.departmentId}"][data-app-id="${action.appId}"]`,
    };
  }

  if (action.type === "sort-management") {
    return {
      state: { ...state, management: { ...state.management, sort: action.sort === "name" ? "name" : "efficiency" } },
      focusSelector: `[data-action="sort-management"][data-sort="${action.sort}"]`,
    };
  }

  if (action.type === "begin-dismiss") {
    return {
      state: { ...state, management: { ...state.management, dismissingId: action.employeeId, error: null } },
      focusSelector: `.dismiss-reason[data-employee-id="${action.employeeId}"]`,
    };
  }

  if (action.type === "cancel-dismiss") {
    const previousId = state.management.dismissingId;
    return {
      state: { ...state, management: { ...state.management, dismissingId: null, error: null } },
      focusSelector: previousId ? `[data-action="begin-dismiss"][data-employee-id="${previousId}"]` : null,
    };
  }

  if (action.type === "dismiss-employee") {
    const employee = state.employees.find(({ id }) => id === action.employeeId);
    if (!employee) return { state, focusSelector: null };

    try {
      const dismissal = createDismissal({
        id: action.id,
        employeeId: employee.id,
        name: employee.name,
        role: employee.role,
        reason: action.reason,
        firedAt: action.firedAt,
      });
      return {
        state: {
          ...removeEmployeeFromState(state, employee.id),
          management: {
            ...state.management,
            dismissals: [dismissal, ...state.management.dismissals],
            dismissingId: null,
            error: null,
          },
        },
        focusSelector: '[data-action="scene"][data-scene="management"]',
      };
    } catch (error) {
      return {
        state: {
          ...state,
          management: {
            ...state.management,
            error: error instanceof Error ? error.message : "해고를 처리하지 못했습니다.",
          },
        },
        focusSelector: `.dismiss-reason[data-employee-id="${action.employeeId}"]`,
      };
    }
  }

  if (action.type === "filter-taskforce-picker") {
    const key = action.groupId ? `${action.groupKind}:${action.groupId}` : null;
    return {
      state: {
        ...state,
        taskforces: {
          ...state.taskforces,
          // 같은 칸을 다시 누르면 전체 보기로 돌아온다.
          draftFilter: state.taskforces.draftFilter === key ? null : key,
        },
      },
      focusSelector: `[data-action="filter-taskforce-picker"][data-group-key="${key ?? ""}"]`,
    };
  }

  if (action.type === "pick-taskforce-group") {
    const memberIds = action.groupKind === "team"
      ? state.projectTeams.find(({ id }) => id === action.groupId)?.memberIds ?? []
      : state.employees
        .filter((employee) => state.departmentAssignments[employee.id] === action.groupId)
        .map(({ id }) => id);

    const current = state.taskforces.draftMemberIds;
    // 그 묶음이 이미 다 담겨 있으면 통째로 뺀다.
    const allPicked = memberIds.length > 0 && memberIds.every((id) => current.includes(id));
    const draftMemberIds = allPicked
      ? current.filter((id) => !memberIds.includes(id))
      : [...new Set([...current, ...memberIds])];

    return {
      state: { ...state, taskforces: { ...state.taskforces, draftMemberIds, error: null } },
      focusSelector: `[data-action="pick-taskforce-group"][data-group-key="${action.groupKind}:${action.groupId}"]`,
    };
  }

  if (action.type === "toggle-taskforce-member") {
    const current = state.taskforces.draftMemberIds;
    const draftMemberIds = current.includes(action.employeeId)
      ? current.filter((id) => id !== action.employeeId)
      : [...current, action.employeeId];
    return {
      state: { ...state, taskforces: { ...state.taskforces, draftMemberIds, error: null } },
      focusSelector: `[data-action="toggle-taskforce-member"][data-employee-id="${action.employeeId}"]`,
    };
  }

  if (action.type === "create-taskforce") {
    try {
      const taskforce = createTaskforce({
        id: action.id,
        name: action.name,
        memberIds: state.taskforces.draftMemberIds,
        instruction: action.instruction,
        createdAt: action.createdAt,
      });
      return {
        state: {
          ...state,
          taskforces: {
            ...state.taskforces,
            entries: addTaskforce(state.taskforces.entries, taskforce),
            draftMemberIds: [],
            draftFilter: null,
            error: null,
          },
        },
        focusSelector: '[data-form="create-taskforce"] input[name="name"]',
      };
    } catch (error) {
      return {
        state: {
          ...state,
          taskforces: {
            ...state.taskforces,
            error: error instanceof Error ? error.message : "작업반을 만들지 못했습니다.",
          },
        },
        focusSelector: '[data-form="create-taskforce"] input[name="name"]',
      };
    }
  }

  if (action.type === "set-taskforce-instruction") {
    return {
      state: {
        ...state,
        taskforces: {
          ...state.taskforces,
          entries: updateTaskforce(state.taskforces.entries, action.taskforceId, {
            instruction: action.instruction ?? "",
          }),
          error: null,
        },
      },
      focusSelector: null,
    };
  }

  if (action.type === "delete-taskforce") {
    return {
      state: {
        ...state,
        taskforces: {
          ...state.taskforces,
          entries: removeTaskforce(state.taskforces.entries, action.taskforceId),
          error: null,
        },
      },
      focusSelector: '[data-form="create-taskforce"] input[name="name"]',
    };
  }

  if (action.type === "begin-answer") {
    return {
      state: { ...state, questions: { ...state.questions, answeringId: action.questionId, error: null } },
      focusSelector: `.question-answer[data-question-id="${action.questionId}"]`,
    };
  }

  if (action.type === "cancel-answer") {
    return {
      state: { ...state, questions: { ...state.questions, answeringId: null, error: null } },
      focusSelector: null,
    };
  }

  if (action.type === "answer-question") {
    try {
      return {
        state: {
          ...state,
          questions: {
            entries: answerQuestion(state.questions.entries, action.questionId, action.answer, action.at ?? null),
            answeringId: null,
            error: null,
          },
        },
        focusSelector: null,
      };
    } catch (error) {
      return {
        state: {
          ...state,
          questions: {
            ...state.questions,
            error: error instanceof Error ? error.message : "답변을 저장하지 못했습니다.",
          },
        },
        focusSelector: `.question-answer[data-question-id="${action.questionId}"]`,
      };
    }
  }

  if (action.type === "dismiss-question") {
    return {
      state: {
        ...state,
        questions: {
          ...state.questions,
          entries: dismissQuestion(state.questions.entries, action.questionId, action.at ?? null),
          answeringId: null,
          error: null,
        },
      },
      focusSelector: null,
    };
  }

  if (action.type === "draft-directive") {
    return {
      state: {
        ...state,
        activeScene: "directives",
        selectedEmployeeId: null,
        directives: {
          ...state.directives,
          draft: {
            text: action.text ?? "",
            source: action.source ?? { type: "manual" },
            target: action.target ?? { type: "all" },
          },
          error: null,
        },
      },
      focusSelector: ".directive-text",
    };
  }

  if (action.type === "create-directive") {
    try {
      const directive = createDirective({
        id: action.id,
        text: action.text,
        source: action.source,
        target: action.target,
        createdAt: action.createdAt,
      });
      return {
        state: {
          ...state,
          directives: {
            entries: addDirective(state.directives.entries, directive),
            draft: null,
            error: null,
          },
        },
        focusSelector: ".directive-text",
      };
    } catch (error) {
      return {
        state: {
          ...state,
          directives: {
            ...state.directives,
            error: error instanceof Error ? error.message : "지시를 만들지 못했습니다.",
          },
        },
        focusSelector: ".directive-text",
      };
    }
  }

  if (action.type === "set-directive-status") {
    return {
      state: {
        ...state,
        directives: {
          ...state.directives,
          entries: setDirectiveStatus(state.directives.entries, action.directiveId, action.status, action.at ?? null),
          error: null,
        },
      },
      focusSelector: `[data-directive-id="${action.directiveId}"]`,
    };
  }

  if (action.type === "filter-archive") {
    return {
      state: {
        ...state,
        archive: {
          ...state.archive,
          teamId: action.teamId ?? null,
          query: typeof action.query === "string" ? action.query : state.archive.query,
        },
      },
      focusSelector: null,
    };
  }

  if (action.type === "review-briefing") {
    if (!isApprovalStatus(action.status)) {
      throw new Error(`알 수 없는 승인 상태입니다: ${action.status ?? ""}`);
    }
    const current = state.briefings.results[action.key];
    if (!current) return { state, focusSelector: null };

    const results = {
      ...state.briefings.results,
      [action.key]: {
        ...current,
        status: action.status,
        revisionNote: action.status === "revision" ? (action.note ?? "") : "",
        reviewedAt: action.reviewedAt ?? null,
      },
    };
    return {
      state: { ...state, briefings: { ...state.briefings, results, error: null } },
      focusSelector: `[data-briefing-key="${action.key}"][data-action="review-briefing"]`,
    };
  }

  if (action.type === "set-briefing-time") {
    const key = briefingKey(action.teamId, action.subTeamId ?? null);
    const time = action.time;
    if (time && !isValidDailyTime(time)) {
      return {
        state: updateOrganizationError(state, "보고 시각을 24시간 형식으로 입력해 주세요."),
        focusSelector: null,
      };
    }
    const schedules = { ...state.briefings.schedules };
    if (time) {
      schedules[key] = { time, lastRunDate: schedules[key]?.lastRunDate ?? null };
    } else {
      delete schedules[key];
    }
    return {
      state: { ...state, briefings: { ...state.briefings, schedules, error: null } },
      focusSelector: `[data-action="set-briefing-time"][data-briefing-key="${key}"]`,
    };
  }

  if (action.type === "set-team-leader") {
    return {
      state: setSubTeamLeader(state, action.teamId, action.subTeamId ?? null, action.employeeId || null),
      focusSelector: `[data-action="set-team-leader"][data-leader-key="${action.subTeamId ?? action.teamId}"]`,
    };
  }

  if (action.type === "assign-sub-team") {
    return {
      state: assignSubTeamMember(state, action.teamId, action.employeeId, action.subTeamId),
      focusSelector: `[data-action="assign-sub-team"][data-employee-id="${action.employeeId}"]`,
    };
  }

  if (action.type === "advance-meeting") {
    const meeting = advanceMeeting(state.meeting);
    return {
      state: { ...state, meeting },
      focusSelector: meetingFocusSelector(meeting),
    };
  }

  return { state, focusSelector: null };
}

export function resolveFocusWrap({ shiftKey, activeIndex, focusableCount }) {
  if (focusableCount === 0 || activeIndex < 0) return null;
  if (shiftKey && activeIndex === 0) return focusableCount - 1;
  if (!shiftKey && activeIndex === focusableCount - 1) return 0;
  return null;
}
