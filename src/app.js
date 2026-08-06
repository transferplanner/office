import {
  commitOrganizationChange,
  handleUiAction,
  resolveFocusWrap,
} from "./domain/app-controller.js";
import {
  beginVerification,
  completeVerification,
  disconnectProvider,
  failVerification,
  isProviderConnected,
  providerCatalog,
} from "./domain/connections.js";
import {
  applyTurnContent,
  buildTurnPrompt,
  clearTurnPending,
  markTurnPending,
} from "./domain/live-meeting.js";
import {
  resolveEmployeeModel,
  sanitizeModelSelections,
  selectEmployeeModel,
} from "./domain/model-selection.js";
import {
  createInitialState,
  updateAuthConfigured,
  updateAuthError,
  updateAuthUser,
  updateConnections,
  updateIntegrations,
  updateExchangeRate,
  updateMeeting,
  updateArchive,
  updateBriefings,
  updateMeetingSchedule,
  updateMinutes,
  updateModelSelections,
  updateOrganizationError,
  updateRepository,
  updateTodayUsage,
  updateUsageError,
  updateWorkdays,
  updateCompanyKnowledge,
  updateDirectives,
  updateQuestions,
  updateTaskforces,
  updateManagement,
  updateDepartmentWork,
} from "./domain/office-state.js";
import {
  applyProgress,
  blockedAssignments,
  buildAssignmentPrompt,
  createWorkday,
  isWorkdaySettled,
  chainNextGoal,
  markMeetingHeld,
  parseAssignments,
  parseProgress,
  assignmentKey,
  pendingAssignments,
  resolveBlocked,
  sanitizeWorkdays,
} from "./domain/workday.js";
import {
  autoMeetingDecision,
  buildBlockedMeeting,
  buildWrapUpMeeting,
  isAutoMeetingFinished,
  shouldAdvanceAutoMeeting,
} from "./domain/auto-meeting.js";
import { createWorkdayStorage } from "./services/workday-storage.js";
import { collectDecisions, collectDeliverables } from "./domain/continuity.js";
import { addAttachment, createAttachment, isReadableFile, removeAttachment as removeAttachmentFrom, toDocs } from "./domain/company-attachments.js";
import { extractFileText } from "./services/file-text.js";
import { createProfile, LOGO_MAX_BYTES, sanitizeProfile } from "./domain/company-profile.js";
import {
  createProduct,
  formatCompanyBlock,
  productIdForText,
  removeProduct,
  sanitizeProducts,
  upsertProduct,
} from "./domain/company-knowledge.js";
import { createCompanyKnowledgeStorage } from "./services/company-knowledge-storage.js";
import { createDirectiveStorage } from "./services/directive-storage.js";
import { createQuestionStorage } from "./services/question-storage.js";
import { createTaskforceStorage } from "./services/taskforce-storage.js";
import {
  exchangeCanvaTokenOnServer,
  fetchCanvaConfigFromServer,
  hasBackend,
  openPullRequestOnServer,
  providerFetch,
  proxyPage,
} from "./services/backend.js";
import { SERVER_PROVIDER_IDS, verifyServerProvider } from "./services/server-providers.js";
import { buildDeliverableRules, buildOwnershipRules } from "./domain/deliverable.js";
import {
  addTaskforceReport,
  buildTaskforceMeeting,
  buildTaskforcePrompt,
  parseTaskforceReport,
  pruneTaskforces,
  sanitizeTaskforces,
  taskforceMembers,
  updateTaskforce,
} from "./domain/taskforce.js";
import {
  addQuestion,
  buildAnswerBlock,
  createQuestion,
  isWaitingForAnswer,
  markAnswersDelivered,
  sanitizeQuestions,
  unreadAnswers,
} from "./domain/questions.js";
import {
  addDirectiveReply,
  directivesFor,
  directiveTargetIds,
  formatDirectiveBlock,
  sanitizeDirectives,
} from "./domain/directives.js";
import {
  recordEmployeeActivity,
  recordEmployeeTokens,
  recordToolCalls,
  sanitizeEmployeeStats,
} from "./domain/employee-stats.js";
import {
  dismissedEmployeeIds,
  formatLessonBlock,
  removeEmployeeFromState,
  sanitizeDismissals,
} from "./domain/dismissal.js";
import { createEmployeeStatsStorage } from "./services/employee-stats-storage.js";
import { createDismissalStorage } from "./services/dismissal-storage.js";
import {
  addDepartmentReport,
  buildDepartmentPrompt,
  departmentConfigOf,
  DEPARTMENT_APPS,
  sanitizeDepartmentWork,
} from "./domain/department-work.js";
import { createDepartmentWorkStorage } from "./services/department-work-storage.js";
import { advanceMeeting, startCustomMeeting } from "./domain/meeting.js";
import { calculateUsageCost } from "./domain/metrics.js";
import { getModelPricing } from "./data/model-pricing.js";
import {
  baseNameOf,
  buildTeamKnowledge,
  findEmployeeTeam,
  isAllowedFileSize,
  MAX_FOLDER_UPLOAD_FILES,
  selectFolderUploads,
  selectKnowledgeFiles,
} from "./domain/repository.js";
import {
  buildLinkKnowledge,
  createLinkPayload,
  isLinkFile,
  linkFileName,
  parseLinkPayload,
} from "./domain/repository-links.js";
import {
  deleteTeamFile,
  fetchFileText,
  listTeamFiles,
  saveTeamLink,
  uploadTeamFile,
} from "./services/repository-service.js";
import { collectSubTreeMemberIds, findSubTeam, subTeamAncestors } from "./domain/sub-teams.js";
import { toAuthUser } from "./domain/auth-user.js";
import { loadIntegrationsConfig } from "./data/integrations-config.js";
import {
  isAuthAvailable,
  isPopupClosedError,
  observeAuth,
  requestGoogleAccessToken,
  signInWithGoogle,
  signOutUser,
} from "./services/auth-service.js";
import {
  buildAuthorizeUrl,
  createPkcePair,
  exchangeCanvaToken,
  refreshCanvaToken,
} from "./services/canva-oauth.js";
import { buildGmailRawMessage, buildMeetingMinutes, isValidEmail } from "./domain/meeting-minutes.js";
import { isScheduleDue, validateScheduleTime } from "./domain/meeting-schedule.js";
import { GMAIL_SEND_SCOPE, sendGmailMessage } from "./services/gmail-service.js";
import { createScheduleStorage } from "./services/schedule-storage.js";
import { createArchiveStorage } from "./services/archive-storage.js";
import {
  addArchiveEntry,
  filterArchive,
  sanitizeArchive,
  toArchiveEntry,
} from "./domain/meeting-archive.js";
import { createBriefingStorage } from "./services/briefing-storage.js";
import {
  briefingKey,
  buildBriefingPrompt,
  isBriefingDue,
  sanitizeBriefingSchedules,
  splitBriefing,
  toDateKey,
} from "./domain/leader-briefing.js";
import { createKeyStorage } from "./services/key-storage.js";
import { createOrganizationStorage } from "./services/organization-storage.js";
import { createSelectionStorage } from "./services/selection-storage.js";
import { createUsageStorage } from "./services/usage-storage.js";
import {
  createExchangeRateStorage,
  fetchUsdKrwRate,
} from "./services/exchange-rate-service.js";
import { requestChatCompletion, requestWithTools, verifyProvider } from "./services/provider-api.js";
import { availableTools } from "./domain/tools.js";
import { createToolRunner } from "./services/tool-runner.js";
import {
  readInbox,
  readSearchAnalytics,
  readSheet,
  runBigQuery,
} from "./services/google-workspace.js";
import {
  buildCoreSkillBlock,
  buildSkillMenu,
  coreSkillsFor,
  skillFilePath,
} from "./domain/skills.js";
import { createCharacterAnimator } from "./view/character-animator.js";
import { createOfficeViewModel } from "./view/office-view-model.js";
import { renderOffice } from "./view/render-office.js";

const meetingActions = new Set(["start-meeting", "restart-meeting", "advance-meeting"]);

const root = document.querySelector("#app");
const keyStorage = createKeyStorage(window.localStorage);
const organizationStorage = createOrganizationStorage(window.localStorage);
const selectionStorage = createSelectionStorage(window.localStorage);
const usageStorage = createUsageStorage(window.localStorage);
const exchangeRateStorage = createExchangeRateStorage(window.localStorage);
const initialExchangeRate = exchangeRateStorage.load();
const initialUsage = usageStorage.loadDay();
if (Object.values(initialUsage.modelUsage).some((entry) => entry.pricingStatus === "pending")) {
  usageStorage.repriceDay(getModelPricing, initialExchangeRate?.rate ?? null);
}
// 저장된 조직 정보가 깨져 있어도 빈 화면이 되지 않도록 기본값으로 되살린다.
function createStartingState() {
  const baseOptions = {
    todayUsage: usageStorage.loadDay(),
    exchangeRate: initialExchangeRate,
  };
  try {
    return {
      state: createInitialState({ ...baseOptions, organizationSnapshot: organizationStorage.load() }),
      recovered: false,
    };
  } catch {
    return { state: createInitialState(baseOptions), recovered: true };
  }
}

const startup = createStartingState();
let state = startup.state;
if (startup.recovered) {
  state = updateOrganizationError(
    state,
    "저장된 조직 정보를 읽지 못해 기본 구성으로 시작했습니다.",
  );
}
try {
  state = updateModelSelections(
    state,
    sanitizeModelSelections(selectionStorage.load(), state.employees),
  );
} catch {
  // 저장된 모델 선택이 깨졌으면 기본 모델로 진행한다.
}
let meetingSession = 0;
const knowledgeCache = new Map();
let canvaConfig = null;
const CANVA_SESSION_KEY = "office.canva-oauth";
// 배포본은 이 주소 하나로 돈다. 개발할 때만 localhost를 쓴다.
const HOSTED_ORIGIN = "https://office-9a4d4.web.app";
// Firebase는 같은 앱을 두 주소로 띄운다. 어느 쪽으로 들어와도 배포본이다.
const HOSTED_ORIGINS = Object.freeze([HOSTED_ORIGIN, "https://office-9a4d4.firebaseapp.com"]);
const LOCAL_ORIGIN = "http://localhost:4173";
// Canva에 등록해 둔 예전 주소. 로컬 개발에서는 여전히 이 주소로 돌아온다.
const LOCAL_CANVA_REDIRECT_URI = "http://127.0.0.1:4173/callback";

function isHosted() {
  return HOSTED_ORIGINS.includes(window.location.origin);
}

// Canva 개발자 콘솔에 등록한 주소와 글자 하나까지 같아야 한다.
// 들어온 주소를 그대로 쓴다. 다른 주소를 적으면 Canva가 400으로 거절한다.
const canvaRedirectUri = () => (isHosted()
  ? `${window.location.origin}/callback`
  : LOCAL_CANVA_REDIRECT_URI);

// 로컬에서 Canva가 127.0.0.1로 돌려보내면, 코드를 들고 앱이 사는 localhost로 넘긴다.
// 두 주소는 저장 공간이 갈려서 인증 정보를 저쪽에서 처리할 수 없다.
// 배포본은 주소가 하나라 이 우회가 필요 없다.
function bounceCanvaCallbackToApp() {
  if (isHosted() || window.location.origin === LOCAL_ORIGIN) return false;

  const params = new URLSearchParams(window.location.search);
  if (!params.get("code") && !params.get("error")) return false;

  window.location.replace(`${LOCAL_ORIGIN}/?${params.toString()}`);
  return true;
}
const animator = createCharacterAnimator(root);
const scheduleStorage = createScheduleStorage(window.localStorage);
state = updateMeetingSchedule(state, { at: scheduleStorage.load() });
const briefingStorage = createBriefingStorage(window.localStorage);
const archiveStorage = createArchiveStorage(window.localStorage);
state = updateArchive(state, { entries: sanitizeArchive(archiveStorage.load()) });
state = updateBriefings(state, {
  schedules: sanitizeBriefingSchedules(briefingStorage.loadSchedules()),
  results: briefingStorage.loadResults(),
});
const workdayStorage = createWorkdayStorage(window.localStorage);
state = updateWorkdays(state, { entries: sanitizeWorkdays(workdayStorage.load()) });
const directiveStorage = createDirectiveStorage(window.localStorage);
state = updateDirectives(state, { entries: sanitizeDirectives(directiveStorage.load()) });

const companyKnowledgeStorage = createCompanyKnowledgeStorage(window.localStorage);
const savedCompany = companyKnowledgeStorage.load();
state = updateCompanyKnowledge(state, {
  products: sanitizeProducts(savedCompany.products),
  profile: sanitizeProfile(savedCompany.profile),
});

function saveCompanyKnowledge(products, profile = state.companyKnowledge.profile) {
  companyKnowledgeStorage.save({ products, profile });
  state = updateCompanyKnowledge(state, { products, profile, error: null });
}
const questionStorage = createQuestionStorage(window.localStorage);
state = updateQuestions(state, { entries: sanitizeQuestions(questionStorage.load()) });
const taskforceStorage = createTaskforceStorage(window.localStorage);
state = updateTaskforces(state, { entries: sanitizeTaskforces(taskforceStorage.load()) });
const employeeStatsStorage = createEmployeeStatsStorage(window.localStorage);
const dismissalStorage = createDismissalStorage(window.localStorage);
state = updateManagement(state, {
  stats: sanitizeEmployeeStats(employeeStatsStorage.load()),
  dismissals: sanitizeDismissals(dismissalStorage.load()),
});
// 해고된 직원은 새로고침해도 돌아오지 않는다.
for (const firedId of dismissedEmployeeIds(state.management.dismissals)) {
  state = removeEmployeeFromState(state, firedId);
}
const departmentWorkStorage = createDepartmentWorkStorage(window.localStorage);
{
  const restoredWork = sanitizeDepartmentWork(departmentWorkStorage.load());
  state = updateDepartmentWork(state, { configs: restoredWork.configs, reports: restoredWork.reports });
}

function renderRecoveryScreen(message) {
  root.innerHTML = `
    <div class="startup-error" role="alert">
      <h1>화면을 그리지 못했습니다</h1>
      <p>${message}</p>
      <button class="primary-button" data-action="reset-organization">저장된 조직 정보 초기화</button>
    </div>
  `;
}

const EDITABLE_SELECTOR = "input, textarea, select";

// 화면을 다시 그려도 사용자가 적고 있던 글과 커서 위치를 잃지 않게 한다.
// 타이머가 주기적으로 화면을 갱신하므로 이것이 없으면 타이핑 중에 입력이 사라진다.
function captureEditingField() {
  const element = document.activeElement;
  if (!element || !root.contains(element) || !element.matches?.(EDITABLE_SELECTOR)) return null;

  const identifier = element.id
    ? `#${CSS.escape(element.id)}`
    : [...element.classList].map((name) => `.${CSS.escape(name)}`).join("");
  if (!identifier) return null;

  return {
    selector: identifier,
    value: element.value,
    start: element.selectionStart ?? null,
    end: element.selectionEnd ?? null,
  };
}

function restoreEditingField(snapshot) {
  if (!snapshot) return;
  const element = root.querySelector(snapshot.selector);
  if (!element || !element.matches?.(EDITABLE_SELECTOR)) return;

  if (typeof element.value === "string" && element.value !== snapshot.value) {
    element.value = snapshot.value;
  }
  element.focus();
  if (snapshot.start !== null && typeof element.setSelectionRange === "function") {
    try {
      element.setSelectionRange(snapshot.start, snapshot.end);
    } catch {
      // 커서 위치를 지원하지 않는 입력이면 그냥 넘어간다.
    }
  }
}

function render(focusSelector = null) {
  const editing = focusSelector ? null : captureEditingField();
  let viewModel;
  try {
    viewModel = createOfficeViewModel(state);
    renderOffice(root, viewModel);
  } catch (error) {
    renderRecoveryScreen(error instanceof Error ? error.message : "알 수 없는 오류입니다.");
    return;
  }
  animator.sync({
    characters: state.activeScene === "office" ? viewModel.scene.characters : [],
    meetingActive: viewModel.meeting.status === "running",
    participantIds: viewModel.meeting.participantIds ?? [],
  });
  restoreEditingField(editing);
  if (focusSelector) {
    requestAnimationFrame(() => root.querySelector(focusSelector)?.focus());
  }
}

function readOrganizationForm(form, mode) {
  const value = (name) => form?.elements.namedItem(name)?.value ?? "";
  if (mode === "functional") {
    return { name: value("name"), description: value("description"), accent: value("accent") };
  }
  return {
    name: value("name"),
    description: value("description"),
    status: value("status"),
    memberIds: [...(form?.querySelectorAll('input[name="memberIds"]:checked') ?? [])]
      .map((input) => input.value),
  };
}

async function connectProvider(providerId, key, { persistOnSuccess = false } = {}) {
  state = updateConnections(state, beginVerification(state.connections, providerId));
  render();

  try {
    const detail = await verifyProvider(providerId, key);
    if (persistOnSuccess) {
      keyStorage.setKey(providerId, key);
    }
    state = updateConnections(state, completeVerification(state.connections, providerId, detail));
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
    state = updateConnections(state, failVerification(state.connections, providerId, message));
  }
  render();
}

// 글을 파일로 만들어 내려받게 한다. 서버를 거치지 않는다.
function downloadText(fileName, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// 열쇠가 서버에 있는 채널. 브라우저는 키를 만지지 않고 확인만 시킨다.
async function connectServerProvider(providerId) {
  state = updateConnections(state, beginVerification(state.connections, providerId));
  render();

  try {
    const detail = await verifyServerProvider(providerId, providerFetch);
    state = updateConnections(state, completeVerification(state.connections, providerId, detail));
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
    state = updateConnections(state, failVerification(state.connections, providerId, message));
  }
  render();
}

// 세부 팀 회의는 자기 자료와 상위 조직 자료를 함께 읽는다.
// 링크 파일은 작으니 목록을 받을 때 내용까지 붙여 둔다.
async function hydrateLinks(files) {
  return Promise.all(files.map(async (file) => {
    if (!isLinkFile(file.name)) return file;
    try {
      const text = await fetchFileText(file.downloadUrl);
      return { ...file, link: parseLinkPayload(text, baseNameOf(file.name)) };
    } catch {
      return { ...file, link: null };
    }
  }));
}

async function getTeamKnowledge(teamId, subTeamId = null) {
  const cacheKey = `${teamId}::${subTeamId ?? ""}`;
  if (knowledgeCache.has(cacheKey)) return knowledgeCache.get(cacheKey);

  try {
    const team = state.projectTeams.find(({ id }) => id === teamId);
    const sources = subTeamId
      ? [
        null,
        ...(subTeamAncestors(team?.subTeams ?? [], subTeamId) ?? []).map(({ id }) => id),
        subTeamId,
      ]
      : [null];
    const groups = await Promise.all(sources.map((source) => (
      listTeamFiles(teamId, source).catch(() => [])
    )));
    const all = groups.flat();
    const documents = await Promise.all(
      selectKnowledgeFiles(all).map(async (file) => ({
        name: file.name,
        content: await fetchFileText(file.downloadUrl),
      })),
    );
    const links = (await hydrateLinks(all.filter((file) => isLinkFile(file.name))))
      .map(({ link }) => link)
      .filter(Boolean);

    const knowledge = [buildTeamKnowledge(documents), buildLinkKnowledge(links)]
      .filter(Boolean)
      .join("\n\n") || null;
    knowledgeCache.set(cacheKey, knowledge);
    return knowledge;
  } catch {
    return null;
  }
}

function maybeLoadRepository() {
  const repositoryTeamId = state.repository.teamId;
  const repositorySubTeamId = state.repository.subTeamId;
  if (state.activeScene !== "repository" || !repositoryTeamId) return;
  if (!state.authConfigured || !state.authUser) return;
  if (state.repository.status !== "idle") return;

  state = updateRepository(state, { status: "loading", error: null });
  render();

  // 세부 팀은 자기 자료와 함께 상위 조직 자료도 읽기 전용으로 함께 본다.
  const team = state.projectTeams.find(({ id }) => id === repositoryTeamId);
  const ancestors = repositorySubTeamId
    ? [
      { subTeamId: null, name: team?.name ?? "팀" },
      ...(subTeamAncestors(team?.subTeams ?? [], repositorySubTeamId) ?? [])
        .map((node) => ({ subTeamId: node.id, name: node.name })),
    ]
    : [];

  Promise.all([
    listTeamFiles(repositoryTeamId, repositorySubTeamId),
    ...ancestors.map((source) => listTeamFiles(repositoryTeamId, source.subTeamId)
      .then((files) => files.map((file) => ({ ...file, inheritedFrom: source.name })))
      .catch(() => [])),
  ])
    .then(async ([ownFiles, ...inheritedGroups]) => {
      const [files, inherited] = await Promise.all([
        hydrateLinks(ownFiles),
        hydrateLinks(inheritedGroups.flat()),
      ]);
      if (state.repository.teamId !== repositoryTeamId
        || state.repository.subTeamId !== repositorySubTeamId) return;
      state = updateRepository(state, {
        status: "ready",
        files,
        inheritedFiles: inherited,
      });
      render();
    })
    .catch((error) => {
      if (state.repository.teamId !== repositoryTeamId
        || state.repository.subTeamId !== repositorySubTeamId) return;
      state = updateRepository(state, {
        status: "error",
        error: error instanceof Error ? error.message : "파일 목록을 불러오지 못했습니다.",
      });
      render();
    });
}

function refreshRepository(teamId) {
  for (const key of [...knowledgeCache.keys()]) {
    if (key.startsWith(`${teamId}::`)) knowledgeCache.delete(key);
  }
  if (state.repository.teamId === teamId) {
    state = updateRepository(state, { status: "idle" });
    maybeLoadRepository();
  }
}

async function startCanvaOAuth() {
  if (!canvaConfig) return;

  const { verifier, challenge } = await createPkcePair();
  const oauthState = crypto.randomUUID();
  window.sessionStorage.setItem(CANVA_SESSION_KEY, JSON.stringify({ verifier, state: oauthState }));
  window.location.assign(buildAuthorizeUrl({
    clientId: canvaConfig.clientId,
    redirectUri: canvaRedirectUri(),
    challenge,
    state: oauthState,
  }));
}

// 인증이 왜 안 끝났는지 화면에 남긴다. 조용히 메인으로 돌아가면 원인을 알 수 없다.
function failCanvaOAuth(message) {
  state = {
    ...updateConnections(state, failVerification(state.connections, "canva", message)),
    activeScene: "connections",
  };
  render();
  return true;
}

async function completeCanvaOAuth() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const oauthError = params.get("error");
  if (!code && !oauthError) return false;

  const storedRaw = window.sessionStorage.getItem(CANVA_SESSION_KEY);
  window.sessionStorage.removeItem(CANVA_SESSION_KEY);
  // 코드가 붙은 주소를 지우고 앱 첫 화면으로 되돌린다.
  window.history.replaceState(null, "", "/");

  if (oauthError) {
    return failCanvaOAuth(`Canva가 거절했습니다: ${params.get("error_description") ?? oauthError}`);
  }
  // 첫 시도가 로그인 복원보다 빨랐을 수 있다. 한 번 더 물어본다.
  if (!canvaConfig) {
    canvaConfig = await loadCanvaConfig();
    state = updateIntegrations(state, { canvaReady: Boolean(canvaConfig) });
  }
  if (!canvaConfig) {
    return failCanvaOAuth("Canva 설정을 읽지 못했습니다. 새로고침 후 다시 시도해 주세요.");
  }
  if (!storedRaw) {
    return failCanvaOAuth("인증을 시작한 기록이 사라졌습니다. 같은 탭에서 다시 눌러 주세요.");
  }

  state = { ...state, activeScene: "connections" };
  const stored = JSON.parse(storedRaw);
  if (params.get("state") !== stored.state) {
    state = updateConnections(state, failVerification(state.connections, "canva", "인증 상태 값이 일치하지 않습니다. 다시 시도해 주세요."));
    render();
    return true;
  }

  state = updateConnections(state, beginVerification(state.connections, "canva"));
  render();
  try {
    // 배포본은 시크릿이 서버에만 있으므로 함수가 교환한다.
    const tokens = hasBackend()
      ? await exchangeCanvaTokenOnServer({
        code,
        verifier: stored.verifier,
        redirectUri: canvaRedirectUri(),
      })
      : await exchangeCanvaToken(canvaConfig, {
        code,
        verifier: stored.verifier,
        redirectUri: canvaRedirectUri(),
      });
    keyStorage.setKey("canva", tokens.accessToken);
    if (tokens.refreshToken) keyStorage.setKey("canva-refresh", tokens.refreshToken);
    await connectProvider("canva", tokens.accessToken);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Canva 연결에 실패했습니다.";
    state = updateConnections(state, failVerification(state.connections, "canva", message));
    render();
  }
  return true;
}

async function connectCanvaWithRefresh() {
  const accessToken = keyStorage.getKey("canva");
  if (!accessToken) return;

  await connectProvider("canva", accessToken);
  if (state.connections.canva.status !== "failed") return;

  const refreshToken = keyStorage.getKey("canva-refresh");
  if (!refreshToken || !canvaConfig) return;
  try {
    const tokens = hasBackend()
      ? await exchangeCanvaTokenOnServer({ refreshToken })
      : await refreshCanvaToken(canvaConfig, refreshToken);
    keyStorage.setKey("canva", tokens.accessToken);
    if (tokens.refreshToken) keyStorage.setKey("canva-refresh", tokens.refreshToken);
    await connectProvider("canva", tokens.accessToken);
  } catch {
    // 갱신 실패 시 실패 상태를 그대로 둔다.
  }
}

// 스킬 본문은 한 번 읽으면 다시 받지 않는다.
const skillBodyCache = new Map();

async function loadSkillBody(name) {
  if (skillBodyCache.has(name)) return skillBodyCache.get(name);
  const path = skillFilePath(name);
  if (!path) throw new Error(`없는 문서입니다: ${name}. 목록의 제목을 그대로 쓰세요.`);

  const response = await fetch(path);
  if (!response.ok) throw new Error(`${name} 문서를 불러오지 못했습니다.`);
  const body = await response.text();
  skillBodyCache.set(name, body);
  return body;
}

// 부서 핵심 스킬 본문 + 나머지 목록을 한 덩어리로 만든다.
async function buildSkillBlock(departmentId) {
  const department = state.departments.find(({ id }) => id === departmentId) ?? departmentId;
  const core = coreSkillsFor(department);
  await Promise.all(core.map(({ name }) => loadSkillBody(name).catch(() => null)));
  const coreBlock = buildCoreSkillBlock(department, (name) => skillBodyCache.get(name) ?? "");
  return [coreBlock, buildSkillMenu(department)].filter(Boolean).join("\n\n");
}

// 직원이 도구로 실제 자료에 손댈 수 있게 이어 준다.
function createEmployeeTools({
  teamId = null, subTeamId = null, departmentId = null, employeeId = null, employeeName = null,
} = {}) {
  const signedIn = state.authConfigured && Boolean(state.authUser);
  const repositoryReady = Boolean(teamId) && signedIn;

  // 코드를 올릴 저장소는 그 사람이 속한 부서에 걸어 둔 값을 쓴다.
  const homeDepartmentId = departmentId ?? state.departmentAssignments[employeeId] ?? null;
  const repo = homeDepartmentId
    ? departmentConfigOf(state.departmentWork.configs, homeDepartmentId).repo
    : "";
  const githubReady = signedIn && hasBackend() && Boolean(repo);
  const tools = availableTools({ repositoryReady, googleReady: signedIn, githubReady });

  const runTool = createToolRunner({
    listFiles: () => (repositoryReady ? listTeamFiles(teamId, subTeamId) : []),
    readFile: (file) => fetchFileText(file.downloadUrl),
    saveFile: async (name, content) => {
      const blob = new Blob([content], { type: "text/plain" });
      await uploadTeamFile(teamId, subTeamId, blob, state.authUser?.name ?? null, name);
      refreshRepository(teamId);
    },
    searchArchive: (query) => filterArchive(state.archive.entries, { query }).slice(0, 5),
    readSkill: (name) => loadSkillBody(name),
    fetchPage: async (url) => {
      // 배포본에는 우리 중계 함수가 있다. 남의 중계 서비스를 거치지 않는다.
      if (hasBackend()) return proxyPage(url);

      // 로컬에서는 Jina Reader를 쓴다. 브라우저에서 유일하게 열려 있는 길이다.
      const response = await fetch(`https://r.jina.ai/${url}`);
      if (!response.ok) {
        throw new Error(`페이지를 읽지 못했습니다. (HTTP ${response.status})`);
      }
      return response.text();
    },
    google: signedIn ? { readSheet, readSearchAnalytics, readInbox, runBigQuery } : null,
    openPullRequest: githubReady
      ? (payload) => openPullRequestOnServer({ ...payload, repo, author: employeeName })
      : null,
    readReports: () => (departmentId
      ? (state.departmentWork.reports[departmentId] ?? []).slice(0, 5)
      : Object.values(state.workdays.entries)
        .flatMap((workday) => workday.assignments)
        .filter(({ deliverable }) => deliverable)
        .slice(0, 5)
        .map(({ employeeName, deliverable, note }) => ({ employeeName, deliverable, note }))),
  });

  return { tools, runTool };
}

function saveEmployeeStats(stats) {
  employeeStatsStorage.save(stats);
  state = updateManagement(state, { stats });
}

// 직원이 실제로 도구를 몇 번 썼는지 쌓는다.
function recordToolUse(employeeId, toolCalls) {
  if (!Array.isArray(toolCalls) || toolCalls.length === 0) return;
  saveEmployeeStats(recordToolCalls(state.management.stats, employeeId, toolCalls.length));
}

// 직원의 활동(완료, 막힘, 발언, 보고)을 지표에 쌓는다.
function recordActivity(employeeId, kind) {
  saveEmployeeStats(recordEmployeeActivity(state.management.stats, employeeId, kind));
}

// 모델 호출 비용을 오늘 사용량에 반영하고, 직원별 토큰 지표에도 쌓는다.
function recordUsage(providerId, modelId, usage, employeeId = null) {
  if (employeeId) {
    saveEmployeeStats(recordEmployeeTokens(state.management.stats, employeeId, usage));
  }
  const pricing = getModelPricing(providerId, modelId);
  const cost = pricing
    ? calculateUsageCost(usage, pricing, state.exchangeRate?.rate ?? null)
    : { costUsd: null, costKrw: null };
  const saved = usageStorage.record({
    providerId,
    model: modelId,
    pricingStatus: pricing ? "priced" : "pending",
    usage,
    ...cost,
  });
  state = updateTodayUsage(state, usageStorage.loadDay());
  state = updateUsageError(state, saved ? null : "사용량 저장 실패 · 현재 세션에만 반영됨");
}

function failBriefing(key, message) {
  state = updateBriefings(state, {
    running: state.briefings.running.filter((entry) => entry !== key),
    error: message,
  });
  render();
}

// 팀장이 회고하고 오늘 계획을 세운다.
async function runBriefing(key) {
  const unit = createOfficeViewModel(state).briefings.units.find((entry) => entry.key === key);
  if (!unit) {
    failBriefing(key, "보고를 쓸 조직을 찾지 못했습니다. 팀장이 지정되어 있는지 확인해 주세요.");
    return;
  }
  if (state.briefings.running.includes(key)) return;

  const team = state.projectTeams.find(({ id }) => id === unit.teamId);
  const located = unit.subTeamId ? findSubTeam(state.projectTeams, unit.teamId, unit.subTeamId) : null;
  const memberIds = located ? collectSubTreeMemberIds(located.subTeam) : team?.memberIds ?? [];
  const members = memberIds
    .map((id) => state.employees.find((employee) => employee.id === id))
    .filter(Boolean);
  const leader = members.find(({ name }) => name === unit.leaderName) ?? members[0];
  if (!leader) {
    failBriefing(key, `${unit.name}에 배치된 팀원이 없어 보고를 쓸 수 없습니다.`);
    return;
  }

  const { providerId, modelId } = resolveEmployeeModel(leader, state.modelSelections);
  const apiKey = providerId ? keyStorage.getKey(providerId) : null;
  if (!providerId || !modelId || !apiKey || !isProviderConnected(state.connections, providerId)) {
    state = updateBriefings(state, { error: `${unit.leaderName} ${unit.leaderTitle}의 모델이 연결되어 있지 않습니다.` });
    render();
    return;
  }

  state = updateBriefings(state, { running: [...state.briefings.running, key], error: null });
  render();

  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long" }).format(now);
  try {
    const knowledge = await getTeamKnowledge(unit.teamId, unit.subTeamId);
    const { system, prompt } = buildBriefingPrompt({
      leader,
      unitName: unit.name,
      title: unit.leaderTitle,
      members,
      knowledge,
      companyBlock: companyBlock(unit.name),
      directiveBlock: formatDirectiveBlock(directivesFor(state.directives.entries, { teamId: unit.teamId })),
      lessonBlock: formatLessonBlock(state.management.dismissals),
      lastDeliverables: collectDeliverables(state.workdays.entries[key]),
      lastDecisions: collectDecisions(state.archive.entries, {
        teamId: unit.teamId,
        subTeamId: unit.subTeamId,
      }),
      previousPlan: state.briefings.results[key]?.plan ?? null,
      revisionNote: state.briefings.results[key]?.status === "revision"
        ? state.briefings.results[key]?.revisionNote ?? null
        : null,
      dateLabel,
    });
    // 네 항목에 팀원 수만큼 줄이 붙으므로 다른 요청보다 넉넉히 준다.
    const { tools, runTool } = createEmployeeTools({
      teamId: unit.teamId,
      subTeamId: unit.subTeamId,
      employeeId: leader.id,
      employeeName: leader.name,
    });
    const { content, usage, toolCalls } = await requestWithTools(
      providerId,
      apiKey,
      { model: modelId, system, prompt, maxTokens: 8000 },
      { tools, runTool },
    );
    recordUsage(providerId, modelId, usage, leader.id);
    recordToolUse(leader.id, toolCalls);
    recordActivity(leader.id, "briefing");
    const sections = splitBriefing(content);

    const results = {
      ...state.briefings.results,
      [key]: {
        dateLabel,
        ...sections,
        status: "pending",
        revisionNote: "",
        createdAt: now.toISOString(),
      },
    };
    const schedules = {
      ...state.briefings.schedules,
      ...(state.briefings.schedules[key]
        ? { [key]: { ...state.briefings.schedules[key], lastRunDate: toDateKey(now) } }
        : {}),
    };
    briefingStorage.saveResults(results);
    briefingStorage.saveSchedules(schedules);
    const cooldowns = { ...state.briefings.cooldowns };
    delete cooldowns[key];
    state = updateBriefings(state, {
      results,
      schedules,
      cooldowns,
      running: state.briefings.running.filter((entry) => entry !== key),
    });
  } catch (error) {
    // 실패하면 한동안 자동 재시도를 멈춘다. (한도 초과 시 무한 반복 방지)
    state = updateBriefings(state, {
      running: state.briefings.running.filter((entry) => entry !== key),
      cooldowns: { ...state.briefings.cooldowns, [key]: Date.now() + BRIEFING_RETRY_COOLDOWN_MS },
      error: `${unit.name}: ${error instanceof Error ? error.message : "보고를 작성하지 못했습니다."} (10분 뒤 자동으로 다시 시도합니다)`,
    });
  }
  render();
}

// 요청 한도를 넘지 않도록 한 번에 하나씩만 작성한다.
const BRIEFING_RETRY_COOLDOWN_MS = 10 * 60 * 1000;
const BRIEFING_GAP_MS = 2000;
let briefingQueue = Promise.resolve();

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// 응답이 영영 안 오는 요청 하나가 대기줄 전체를 막지 않도록 한계 시간을 둔다.
// 한도를 올린 만큼 답이 길어져 오래 걸린다.
const BRIEFING_TIMEOUT_MS = 180 * 1000;

function withTimeout(promise, ms, onTimeout) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((resolve) => {
      timer = setTimeout(() => {
        onTimeout();
        resolve();
      }, ms);
    }),
  ]);
}

function enqueueBriefing(key) {
  if (state.briefings.running.includes(key)) return;
  briefingQueue = briefingQueue
    .then(() => withTimeout(
      runBriefing(key),
      BRIEFING_TIMEOUT_MS,
      () => failBriefing(key, "응답이 너무 오래 걸려 중단했습니다. 다시 시도해 주세요."),
    ))
    .then(() => pause(BRIEFING_GAP_MS))
    .catch(() => {});
}

function checkDueBriefings() {
  const now = Date.now();
  for (const [key, schedule] of Object.entries(state.briefings.schedules)) {
    const cooldownUntil = state.briefings.cooldowns[key] ?? 0;
    if (now < cooldownUntil) continue;
    if (isBriefingDue(schedule)) enqueueBriefing(key);
  }
}

function saveWorkday(workday) {
  const entries = { ...state.workdays.entries, [workday.key]: workday };
  workdayStorage.save(entries);
  state = updateWorkdays(state, { entries });
  return workday;
}

function findUnit(key) {
  return createOfficeViewModel(state).briefings.units.find((entry) => entry.key === key) ?? null;
}

function unitMembers(teamId, subTeamId) {
  const located = subTeamId ? findSubTeam(state.projectTeams, teamId, subTeamId) : null;
  const memberIds = located
    ? collectSubTreeMemberIds(located.subTeam)
    : state.projectTeams.find(({ id }) => id === teamId)?.memberIds ?? [];
  return memberIds
    .map((id) => state.employees.find((employee) => employee.id === id))
    .filter(Boolean);
}

// 승인된 계획만 지시로 바뀐다. 승인 전에는 아무것도 만들지 않는다.
function ensureWorkday(key) {
  const result = state.briefings.results[key];
  if (result?.status !== "approved") return null;

  const today = toDateKey(new Date());
  const existing = state.workdays.entries[key];
  if (existing && existing.dateKey === today) return existing;

  const unit = findUnit(key);
  if (!unit) return null;

  const memberIds = unitMembers(unit.teamId, unit.subTeamId).map(({ id }) => id);
  try {
    return saveWorkday(createWorkday({
      key,
      dateKey: today,
      teamId: unit.teamId,
      subTeamId: unit.subTeamId,
      unitName: unit.name,
      assignments: parseAssignments(result.plan ?? "", state.employees, memberIds),
    }));
  } catch {
    state = updateWorkdays(state, {
      cooldowns: { ...state.workdays.cooldowns, [key]: Date.now() + BRIEFING_RETRY_COOLDOWN_MS },
      error: `${unit.name}: 계획에서 담당자를 찾지 못했습니다. "이름: 할 일" 형식으로 다시 받아 보세요.`,
    });
    return null;
  }
}

// 답을 받은 일을 막힘에서 풀어 다시 진행 상태로 돌린다.
function releaseAnsweredWork(questionId) {
  const question = state.questions.entries.find(({ id }) => id === questionId);
  if (!question?.assignmentId) return;

  for (const [key, workday] of Object.entries(state.workdays.entries)) {
    const target = workday.assignments.find(({ id }) => id === question.assignmentId);
    if (!target || target.employeeId !== question.employeeId || target.status !== "blocked") continue;

    saveWorkday(applyProgress(workday, target.id, {
      status: "working",
      note: question.answer
        ? `사장 답변을 받았습니다: ${question.answer}`
        : "사장이 이 질문을 보류했습니다. 스스로 판단해 진행합니다.",
      at: new Date().toISOString(),
    }));
    const cooldowns = { ...state.workdays.cooldowns };
    delete cooldowns[key];
    state = updateWorkdays(state, { cooldowns });
    return;
  }
}

function saveTaskforces(entries) {
  taskforceStorage.save(entries);
  state = updateTaskforces(state, { entries });
}

// 작업반원 한 명이 자기 자리에서 본 것을 낸다.
async function runTaskforceMember(taskforce, employee) {
  const { providerId, modelId } = resolveEmployeeModel(employee, state.modelSelections);
  const apiKey = providerId ? keyStorage.getKey(providerId) : null;
  if (!providerId || !modelId || !apiKey || !isProviderConnected(state.connections, providerId)) {
    state = updateTaskforces(state, { error: `${employee.name}의 모델이 연결되어 있지 않아 건너뛰었습니다.` });
    render();
    return;
  }

  const departmentId = state.departmentAssignments[employee.id] ?? null;
  const department = state.departments.find(({ id }) => id === departmentId) ?? null;
  const memberTeam = findEmployeeTeam(state.projectTeams, employee.id);

  try {
    const current = state.taskforces.entries.find(({ id }) => id === taskforce.id) ?? taskforce;
    const { system, prompt } = buildTaskforcePrompt({
      employee,
      taskforceName: current.name,
      instruction: current.instruction,
      departmentName: department?.name ?? null,
      otherReports: current.reports,
      knowledge: memberTeam ? await getTeamKnowledge(memberTeam.id) : null,
      companyBlock: companyBlock(current.instruction),
      directiveBlock: formatDirectiveBlock(directivesFor(state.directives.entries, {
        employeeId: employee.id,
        teamId: memberTeam?.id ?? null,
      })),
      lessonBlock: formatLessonBlock(state.management.dismissals),
      skillBlock: await buildSkillBlock(department ?? departmentId),
      ownershipRules: buildOwnershipRules(employee.role),
      deliverableRules: buildDeliverableRules(employee.role),
    });

    const { tools, runTool } = createEmployeeTools({
      teamId: memberTeam?.id ?? null,
      employeeId: employee.id,
      employeeName: employee.name,
    });
    const { content, usage, toolCalls } = await requestWithTools(
      providerId,
      apiKey,
      { model: modelId, system, prompt, maxTokens: 8000 },
      { tools, runTool },
    );
    recordUsage(providerId, modelId, usage, employee.id);
    recordToolUse(employee.id, toolCalls);

    const report = parseTaskforceReport(content);
    saveTaskforces(addTaskforceReport(state.taskforces.entries, taskforce.id, {
      id: `${taskforce.id}-${Date.now()}-${employee.id}`,
      employeeId: employee.id,
      employeeName: employee.name,
      department: department?.name ?? "",
      ...report,
      at: new Date().toISOString(),
    }));
  } catch (error) {
    state = updateTaskforces(state, {
      error: `${employee.name}: ${error instanceof Error ? error.message : "작업반 업무를 진행하지 못했습니다."}`,
    });
  }
  render();
}

// 가동 한 번 = 작업반원 전원이 각자 한 번씩 관점을 낸다.
let taskforceQueue = Promise.resolve();

function startTaskforceRound(taskforceId) {
  const taskforce = state.taskforces.entries.find(({ id }) => id === taskforceId);
  if (!taskforce || state.taskforces.running.includes(taskforceId)) return;

  if (taskforce.instruction.trim().length === 0) {
    state = updateTaskforces(state, { error: `${taskforce.name}: 지시를 먼저 적어 주세요.` });
    render();
    return;
  }
  const members = taskforceMembers(taskforce, state.employees);
  if (members.length < 2) {
    state = updateTaskforces(state, { error: `${taskforce.name}: 남아 있는 인원이 두 명 미만입니다.` });
    render();
    return;
  }

  state = updateTaskforces(state, {
    running: [...state.taskforces.running, taskforceId],
    error: null,
  });
  render();

  // 앞사람 관점을 보고 다른 각도를 잡아야 하므로 순서대로 돈다.
  taskforceQueue = taskforceQueue
    .then(async () => {
      for (const member of members) {
        if (!state.employees.some(({ id }) => id === member.id)) continue;
        await runTaskforceMember(taskforce, member);
        await pause(BRIEFING_GAP_MS);
      }
    })
    .catch(() => {})
    .then(() => {
      state = updateTaskforces(state, {
        running: state.taskforces.running.filter((id) => id !== taskforceId),
      });
      render();
    });
}

function openTaskforceMeeting(taskforceId) {
  const taskforce = state.taskforces.entries.find(({ id }) => id === taskforceId);
  if (!taskforce) return;
  if (state.meeting.status === "running" || state.meeting.auto) {
    state = updateTaskforces(state, { error: "다른 회의가 진행 중입니다. 끝난 뒤에 다시 눌러 주세요." });
    render();
    return;
  }

  const participants = taskforceMembers(taskforce, state.employees);
  if (participants.length < 2) return;

  try {
    const source = buildTaskforceMeeting(taskforce);
    meetingSession += 1;
    failedTurns.clear();
    state = updateMeeting(state, {
      ...startCustomMeeting(source, participants),
      id: `taskforce-${taskforce.id}-${meetingSession}`,
      auto: true,
      autoKind: "taskforce",
      taskforceId: taskforce.id,
    });
    state = updateMinutes(state, { status: "idle", error: null });
    saveTaskforces(updateTaskforce(state.taskforces.entries, taskforce.id, {
      meetingCount: taskforce.meetingCount + 1,
    }));
    state = { ...state, activeScene: "meeting", taskforces: { ...state.taskforces, error: null } };
    render();
    maybeGenerateCurrentTurn();
  } catch (error) {
    state = updateTaskforces(state, {
      error: error instanceof Error ? error.message : "회의를 열지 못했습니다.",
    });
    render();
  }
}

// 직원 한 명이 자기 지시를 처리하고 진행 상황을 보고한다.
// 같은 조직의 다른 직원과 동시에 돈다. 서로 기다리지 않는다.
async function runAssignment(key, assignment) {
  const workday = state.workdays.entries[key];
  if (!workday || !assignment) return;

  const running = assignmentKey(key, assignment.id);
  if (state.workdays.running.includes(running)) return;

  const employee = state.employees.find(({ id }) => id === assignment.employeeId);
  if (!employee) return;

  const startedEpoch = directiveEpoch;

  // 사장 답을 기다리는 일은 답이 올 때까지 건드리지 않는다.
  if (isWaitingForAnswer(state.questions.entries, {
    employeeId: employee.id,
    assignmentId: assignment.id,
  })) return;

  const { providerId, modelId } = resolveEmployeeModel(employee, state.modelSelections);
  const apiKey = providerId ? keyStorage.getKey(providerId) : null;
  if (!providerId || !modelId || !apiKey || !isProviderConnected(state.connections, providerId)) {
    state = updateWorkdays(state, {
      cooldowns: { ...state.workdays.cooldowns, [key]: Date.now() + BRIEFING_RETRY_COOLDOWN_MS },
      error: `${employee.name}의 모델이 연결되어 있지 않습니다.`,
    });
    render();
    return;
  }

  const unit = findUnit(key);
  state = updateWorkdays(state, { running: [...state.workdays.running, running], error: null });
  render();

  try {
    const knowledge = await getTeamKnowledge(workday.teamId, workday.subTeamId);
    const { system, prompt } = buildAssignmentPrompt({
      employee,
      unitName: workday.unitName,
      leaderTitle: unit?.leaderTitle ?? "팀장",
      leaderName: unit?.leaderName ?? "팀장",
      task: assignment.task,
      knowledge,
      priorNote: assignment.note,
      priorDeliverable: assignment.deliverable ?? "",
      priorNextStep: assignment.nextStep ?? "",
      companyBlock: companyBlock(assignment.task),
      directiveBlock: formatDirectiveBlock(directivesFor(state.directives.entries, {
        employeeId: employee.id,
        teamId: workday.teamId,
      })),
      lessonBlock: formatLessonBlock(state.management.dismissals),
      skillBlock: await buildSkillBlock(state.departmentAssignments[employee.id] ?? null),
      answerBlock: buildAnswerBlock(unreadAnswers(state.questions.entries, employee.id)),
    });
    // 산출물이 들어가므로 분량이 필요하다.
    const { tools, runTool } = createEmployeeTools({
      teamId: workday.teamId,
      subTeamId: workday.subTeamId,
      employeeId: employee.id,
      employeeName: employee.name,
    });
    const { content, usage, toolCalls } = await requestWithTools(
      providerId,
      apiKey,
      { model: modelId, system, prompt, maxTokens: 8000 },
      { tools, runTool },
    );
    recordUsage(providerId, modelId, usage, employee.id);
    recordToolUse(employee.id, toolCalls);

    // 도는 사이에 사장 지시가 내려왔다면 이 결과는 버린다. 지시부터 한다.
    if (startedEpoch !== directiveEpoch) return;

    const progress = parseProgress(content);
    recordActivity(employee.id, progress.status);

    // 프롬프트에 실어 준 답은 전달 완료로 표시해 다음에 또 붙지 않게 한다.
    const delivered = unreadAnswers(state.questions.entries, employee.id).map(({ id }) => id);
    let questionEntries = delivered.length > 0
      ? markAnswersDelivered(state.questions.entries, delivered, new Date().toISOString())
      : state.questions.entries;

    if (progress.question) {
      questionEntries = addQuestion(questionEntries, createQuestion({
        id: `q-${Date.now()}-${employee.id}`,
        employeeId: employee.id,
        employeeName: employee.name,
        task: assignment.task,
        unitName: workday.unitName,
        assignmentId: assignment.id,
        text: progress.question,
        askedAt: new Date().toISOString(),
      }));
    }
    if (questionEntries !== state.questions.entries) {
      questionStorage.save(questionEntries);
      state = updateQuestions(state, { entries: questionEntries });
    }

    const current = state.workdays.entries[key] ?? workday;
    const at = new Date().toISOString();
    const progressed = applyProgress(current, assignment.id, {
      ...progress,
      // 질문을 올렸으면 답이 올 때까지 막힘으로 세워 둔다.
      status: progress.question ? "blocked" : progress.status,
      at,
    });
    // 끝냈으면 스스로 적어 둔 다음 할 일로 바로 넘어간다. 남이 끝나기를 기다리지 않는다.
    saveWorkday(chainNextGoal(progressed, assignment.id, at));

    const cooldowns = { ...state.workdays.cooldowns };
    delete cooldowns[key];
    state = updateWorkdays(state, {
      cooldowns,
      running: state.workdays.running.filter((entry) => entry !== running),
    });
  } catch (error) {
    state = updateWorkdays(state, {
      running: state.workdays.running.filter((entry) => entry !== running),
      cooldowns: { ...state.workdays.cooldowns, [key]: Date.now() + BRIEFING_RETRY_COOLDOWN_MS },
      error: `${employee.name}: ${error instanceof Error ? error.message : "업무를 진행하지 못했습니다."} (10분 뒤 다시 시도합니다)`,
    });
  }
  render();
}

// 직원들이 스스로 회의를 연다. 사용자가 보고 있는 회의는 밀어내지 않는다.
function openAutoMeeting(workday, kind) {
  if (state.meeting.status === "running" || state.meeting.auto) return "busy";

  const participants = unitMembers(workday.teamId, workday.subTeamId);
  if (participants.length < 2) return "impossible";

  const decisions = collectDecisions(state.archive.entries, {
    teamId: workday.teamId,
    subTeamId: workday.subTeamId,
  });
  const noticeBlock = [
    companyBlock(workday.unitName),
    formatDirectiveBlock(directivesFor(state.directives.entries, { teamId: workday.teamId })),
    formatLessonBlock(state.management.dismissals),
    decisions ? `[이미 정해진 것]\n${decisions}\n이 결정은 다시 논의하지 말고 전제로 두세요.` : "",
  ].filter(Boolean).join("\n");
  const source = kind === "blocked"
    ? buildBlockedMeeting(workday, blockedAssignments(workday), noticeBlock)
    : buildWrapUpMeeting(workday, noticeBlock);

  meetingSession += 1;
  failedTurns.clear();
  state = updateMeeting(state, {
    ...startCustomMeeting(source, participants),
    // 자율 회의는 매번 다른 회의다. 기록함에서 같은 건으로 묶이면 안 된다.
    id: `auto-${workday.key}-${kind}-${meetingSession}`,
    auto: true,
    autoKind: kind,
    workdayKey: workday.key,
  });
  state = updateMinutes(state, { status: "idle", error: null });
  render();
  maybeGenerateCurrentTurn();
  return "started";
}

function finishAutoMeeting() {
  const meeting = state.meeting;
  archiveMeetingIfFinished();

  // 작업반 회의는 업무 막힘을 푸는 회의가 아니다. 기록만 남기고 끝낸다.
  if (meeting.autoKind === "taskforce") {
    state = updateMeeting(state, { ...meeting, auto: false });
    render();
    return;
  }

  const workday = state.workdays.entries[meeting.workdayKey];
  if (workday) {
    const at = new Date().toISOString();
    const held = markMeetingHeld(workday, meeting.autoKind, at);
    saveWorkday(meeting.autoKind === "blocked"
      ? resolveBlocked(held, autoMeetingDecision(meeting), at)
      : held);
  }

  state = updateMeeting(state, { ...meeting, auto: false });
  render();
}

function advanceAutoMeeting() {
  const meeting = state.meeting;
  if (!meeting.auto) return;

  const turn = meeting.visibleTurns.at(-1);
  if (!turn || turn.pending) return;
  if (!turn.live && maybeGenerateCurrentTurn()) return;

  if (isAutoMeetingFinished(meeting) || meeting.status === "completed") {
    finishAutoMeeting();
    return;
  }
  if (shouldAdvanceAutoMeeting(meeting) || meeting.status === "running") {
    state = updateMeeting(state, advanceMeeting(meeting));
    render();
    maybeGenerateCurrentTurn();
  }
}

// 회사가 무엇을 파는지 알려 주는 블록. 모든 직원 프롬프트 맨 위에 붙는다.
// 담당 제품이 정해진 자리에서는 그 제품의 상세 자료까지 함께 실어 준다.
function companyBlock(text = null) {
  const products = state.companyKnowledge.products;
  return formatCompanyBlock(products, { productId: productIdForText(products, text) });
}

// 직원들이 서로 기다리지 않게 동시에 띄운다.
// 다만 같은 순간에 몰리면 요청 한도에 걸리니 시작을 조금씩 어긋나게 한다.
// 사장 지시가 내려오면 이 값이 오른다. 지시 전에 시작한 일의 결과는 버린다.
let directiveEpoch = 0;

const MAX_CONCURRENT_ASSIGNMENTS = 6;
const ASSIGNMENT_STAGGER_MS = 400;

function launchAssignment(key, assignment, delay) {
  const running = assignmentKey(key, assignment.id);
  if (state.workdays.running.includes(running)) return false;

  pause(delay)
    .then(() => runAssignment(key, assignment))
    .catch(() => {});
  return true;
}

// 지금 회의에 들어가 있는 사람들. 이 사람들만 일을 멈추고, 나머지는 계속 간다.
function meetingParticipantIds() {
  if (state.meeting.status !== "running" && !state.meeting.auto) return [];
  return [...new Set((state.meeting.turns ?? []).map(({ speakerId }) => speakerId))];
}

function advanceWorkdays() {
  const now = Date.now();
  const inMeeting = meetingParticipantIds();
  let launched = 0;

  for (const [key, result] of Object.entries(state.briefings.results)) {
    if (result.status !== "approved") continue;
    if ((state.workdays.cooldowns[key] ?? 0) > now) continue;

    const workday = ensureWorkday(key);
    if (!workday) continue;

    // 아직 도는 사람이 있으면 그 조직의 회의는 미룬다. 결과가 다 나온 뒤에 모인다.
    const busy = state.workdays.running.some((entry) => entry.startsWith(`${key}::`));

    // 사장 답을 기다리는 일은 팀이 회의해서 풀 수 있는 게 아니다.
    const stuck = blockedAssignments(workday).filter((assignment) => !isWaitingForAnswer(
      state.questions.entries,
      { employeeId: assignment.employeeId, assignmentId: assignment.id },
    ));
    if (stuck.length > 0 && !busy) {
      const opened = openAutoMeeting(workday, "blocked");
      // 이 조직만 회의로 넘어간다. 다른 조직은 계속 자기 일을 한다.
      if (opened === "started") continue;
      if (opened === "impossible") {
        saveWorkday(resolveBlocked(workday, "함께 볼 팀원이 없어 스스로 판단해 진행합니다.", new Date().toISOString()));
        render();
      }
      continue;
    }

    if (isWorkdaySettled(workday)) {
      if (!busy && !workday.wrapUpDone) openAutoMeeting(workday, "wrap-up");
      continue;
    }

    // 이 조직의 모든 직원을 한꺼번에 띄운다. 회의에 들어간 사람만 빠진다.
    for (const assignment of pendingAssignments(workday)) {
      if (state.workdays.running.length + launched >= MAX_CONCURRENT_ASSIGNMENTS) return;
      if (inMeeting.includes(assignment.employeeId)) continue;
      if (launchAssignment(key, assignment, launched * ASSIGNMENT_STAGGER_MS)) launched += 1;
    }
  }
}

function saveDepartmentWork() {
  departmentWorkStorage.save({
    configs: state.departmentWork.configs,
    reports: state.departmentWork.reports,
  });
}

// 부서원 한 명이 부서 지시를 수행하고 보고를 남긴다.
async function runDepartmentMember(departmentId, employee, departmentName) {
  const startedEpoch = directiveEpoch;
  const config = departmentConfigOf(state.departmentWork.configs, departmentId);
  const { providerId, modelId } = resolveEmployeeModel(employee, state.modelSelections);
  const apiKey = providerId ? keyStorage.getKey(providerId) : null;
  if (!providerId || !modelId || !apiKey || !isProviderConnected(state.connections, providerId)) {
    state = updateDepartmentWork(state, { error: `${employee.name}의 모델이 연결되어 있지 않아 건너뛰었습니다.` });
    render();
    return;
  }

  try {
    const { system, prompt } = buildDepartmentPrompt({
      employee,
      departmentName,
      instruction: config.prompt,
      apps: DEPARTMENT_APPS
        .filter(({ id }) => config.apps.includes(id))
        .map((app) => ({ ...app, connected: isProviderConnected(state.connections, app.id) })),
      priorReports: state.departmentWork.reports[departmentId] ?? [],
      companyBlock: companyBlock(config.prompt),
      directiveBlock: formatDirectiveBlock(directivesFor(state.directives.entries, { employeeId: employee.id })),
      lessonBlock: formatLessonBlock(state.management.dismissals),
      skillBlock: await buildSkillBlock(departmentId),
    });
    // 산출물이 들어가므로 분량이 필요하다.
    const memberTeam = findEmployeeTeam(state.projectTeams, employee.id);
    const { tools, runTool } = createEmployeeTools({
      teamId: memberTeam?.id ?? null,
      departmentId,
      employeeId: employee.id,
      employeeName: employee.name,
    });
    const { content, usage, toolCalls } = await requestWithTools(
      providerId,
      apiKey,
      { model: modelId, system, prompt, maxTokens: 8000 },
      { tools, runTool },
    );
    recordUsage(providerId, modelId, usage, employee.id);
    recordToolUse(employee.id, toolCalls);

    // 도는 사이에 사장 지시가 내려왔다면 이 결과는 버린다.
    if (startedEpoch !== directiveEpoch) return;

    const progress = parseProgress(content);
    recordActivity(employee.id, progress.status);
    state = updateDepartmentWork(state, {
      reports: addDepartmentReport(state.departmentWork.reports, departmentId, {
        id: `${departmentId}-${Date.now()}-${employee.id}`,
        employeeId: employee.id,
        employeeName: employee.name,
        status: progress.status,
        note: progress.note,
        deliverable: progress.deliverable,
        nextStep: progress.nextStep,
        at: new Date().toISOString(),
      }),
    });
    saveDepartmentWork();
  } catch (error) {
    state = updateDepartmentWork(state, {
      error: `${departmentName}: ${error instanceof Error ? error.message : "부서 업무를 진행하지 못했습니다."}`,
    });
  }
  render();
}

// 가동 한 번 = 부서원 전원이 순서대로 한 번씩 보고하고 멈춘다.
let departmentQueue = Promise.resolve();

function startDepartmentRound(departmentId) {
  if (state.departmentWork.running.includes(departmentId)) return;

  const department = state.departments.find(({ id }) => id === departmentId);
  const config = departmentConfigOf(state.departmentWork.configs, departmentId);
  if (!department) return;
  if (config.prompt.trim().length === 0) {
    state = updateDepartmentWork(state, { error: `${department.name}: 지시 프롬프트를 먼저 적어 주세요.` });
    render();
    return;
  }
  const members = state.employees.filter(({ id }) => state.departmentAssignments[id] === departmentId);
  if (members.length === 0) {
    state = updateDepartmentWork(state, { error: `${department.name}: 배치된 직원이 없습니다.` });
    render();
    return;
  }

  state = updateDepartmentWork(state, {
    running: [...state.departmentWork.running, departmentId],
    error: null,
  });
  render();

  departmentQueue = departmentQueue
    .then(async () => {
      for (const member of members) {
        // 도중에 해고되면 그 직원은 건너뛴다.
        if (!state.employees.some(({ id }) => id === member.id)) continue;
        await runDepartmentMember(departmentId, member, department.name);
        await pause(BRIEFING_GAP_MS);
      }
    })
    .catch(() => {})
    .then(() => {
      state = updateDepartmentWork(state, {
        running: state.departmentWork.running.filter((id) => id !== departmentId),
      });
      render();
    });
}

// 회의가 끝나면 기록함에 자동으로 보관한다.
function archiveMeetingIfFinished() {
  const meeting = state.meeting;
  if (meeting.status !== "completed") return;
  if (meeting.visibleTurns.length < meeting.turns.length) return;
  if (meeting.turns.some((turn) => turn.pending)) return;

  try {
    const entry = toArchiveEntry(meeting, state.employees);
    const alreadySaved = state.archive.entries.some((saved) => (
      saved.meetingId === entry.meetingId
      && saved.turns.length === entry.turns.length
      && saved.turns.every((turn, index) => turn.content === entry.turns[index].content)
    ));
    if (alreadySaved) return;

    const entries = addArchiveEntry(state.archive.entries, entry);
    archiveStorage.save(entries);
    state = updateArchive(state, { entries });
  } catch {
    // 보관할 내용이 없으면 그냥 넘어간다.
  }
}

const failedTurns = new Set();

// 발언 생성을 시작했으면 true. 자동 회의는 이 값으로 다음 발언으로 넘어갈지 판단한다.
function maybeGenerateCurrentTurn() {
  const turn = state.meeting.visibleTurns.at(-1);
  if (!turn || turn.pending || turn.live) return false;
  if (failedTurns.has(`${meetingSession}:${turn.id}`)) return false;

  const speaker = state.employees.find(({ id }) => id === turn.speakerId);
  const { providerId, modelId } = resolveEmployeeModel(speaker, state.modelSelections);
  if (!providerId || !modelId || !isProviderConnected(state.connections, providerId)) return false;

  const key = keyStorage.getKey(providerId);
  if (!key) return false;

  const session = meetingSession;
  const promptContext = {
    meeting: state.meeting,
    turn,
    speaker,
    priorTurns: state.meeting.visibleTurns.slice(0, -1),
    employees: state.employees,
  };
  const team = state.authConfigured && state.authUser
    ? state.projectTeams.find(({ id, memberIds }) => (
      id === state.activeProjectTeamId && memberIds.includes(speaker.id)
    )) ?? findEmployeeTeam(state.projectTeams, speaker.id)
    : null;

  state = updateMeeting(state, markTurnPending(state.meeting, turn.id));
  render();

  (team ? getTeamKnowledge(team.id, state.meeting.custom ? state.meeting.subTeamId : null) : Promise.resolve(null))
    .then((knowledge) => {
      const { system, prompt } = buildTurnPrompt({
        ...promptContext,
        knowledge,
        teamName: team?.name ?? null,
      });
      // 근거를 붙인 발언은 한두 문장으로 끝나지 않는다.
      return requestChatCompletion(providerId, key, { model: modelId, system, prompt, maxTokens: 5000 });
    })
    .then(({ content, usage }) => {
      if (session !== meetingSession) return;
      recordUsage(providerId, modelId, usage, speaker.id);
      recordActivity(speaker.id, "meetingTurn");
      state = updateMeeting(state, applyTurnContent(state.meeting, turn.id, content));
      archiveMeetingIfFinished();
      render();
    })
    .catch(() => {
      if (session !== meetingSession) return;
      // 실패한 발언은 다시 시도하지 않는다. 자동 회의가 같은 자리에서 맴돌지 않도록.
      failedTurns.add(`${session}:${turn.id}`);
      state = updateMeeting(state, clearTurnPending(state.meeting, turn.id));
      render();
    });

  return true;
}

root.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;

  const { action } = target.dataset;

  if (action === "reset-organization") {
    organizationStorage.clear?.();
    window.localStorage.removeItem("office.organization.v4");
    window.location.reload();
    return;
  }

  if (action === "archive-team") {
    const result = handleUiAction(state, {
      type: "filter-archive",
      teamId: target.dataset.teamId || null,
    });
    state = result.state;
    render(`[data-action="archive-team"][data-team-id="${target.dataset.teamId ?? ""}"]`);
    return;
  }

  if (action === "pick-folder") {
    root.querySelector(".repository-folder-input")?.click();
    return;
  }

  // 제출 이벤트가 화면 갱신에 밀려 사라지지 않도록 클릭에서 바로 처리한다.
  if (action === "add-link") {
    event.preventDefault();
    submitRepositoryLink(target.closest('[data-form="add-repository-link"]'));
    return;
  }

  if (action === "save-brand") {
    event.preventDefault();
    submitBrand(target.closest('[data-form="save-brand"]'));
    return;
  }

  if (action === "clear-brand-logo") {
    saveCompanyKnowledge(state.companyKnowledge.products, createProfile({
      ...state.companyKnowledge.profile,
      logo: "",
    }));
    render();
    return;
  }

  if (action === "remove-attachment") {
    const productId = target.dataset.productId;
    const product = state.companyKnowledge.products.find(({ id }) => id === productId);
    if (product) {
      const attachments = removeAttachmentFrom(product.attachments, target.dataset.attachmentId);
      const written = product.docs?.find(({ id }) => id === "written")?.body ?? "";
      saveCompanyKnowledge(upsertProduct(state.companyKnowledge.products, createProduct({
        ...product,
        attachments,
        docs: toDocs(written, attachments),
      })));
    }
    render();
    return;
  }

  if (action === "save-product") {
    event.preventDefault();
    submitProduct(target.closest('[data-form="save-product"]'));
    return;
  }

  if (action === "remove-product") {
    saveCompanyKnowledge(removeProduct(state.companyKnowledge.products, target.dataset.productId));
    render();
    return;
  }

  if (action === "edit-product") {
    const productId = target.dataset.productId;
    state = updateCompanyKnowledge(state, {
      editingId: state.companyKnowledge.editingId === productId ? null : productId,
    });
    render();
    return;
  }

  if (action === "create-directive") {
    event.preventDefault();
    submitDirective(target.closest('[data-form="create-directive"]'));
    return;
  }

  if (action === "begin-answer" || action === "cancel-answer") {
    const result = handleUiAction(state, { type: action, questionId: target.dataset.questionId });
    state = result.state;
    render(result.focusSelector);
    return;
  }

  if (action === "answer-question" || action === "dismiss-question") {
    const questionId = target.dataset.questionId;
    const answer = action === "answer-question"
      ? root.querySelector(`.question-answer[data-question-id="${questionId}"]`)?.value ?? ""
      : "";

    const result = handleUiAction(state, {
      type: action,
      questionId,
      answer,
      at: new Date().toISOString(),
    });
    state = result.state;

    if (!state.questions.error) {
      questionStorage.save(state.questions.entries);
      // 답이 나갔으면 멈춰 있던 일을 다시 굴린다.
      releaseAnsweredWork(questionId);
    }
    render(result.focusSelector);
    return;
  }

  if (action === "run-taskforce") {
    startTaskforceRound(target.dataset.taskforceId);
    return;
  }

  if (action === "meet-taskforce") {
    openTaskforceMeeting(target.dataset.taskforceId);
    return;
  }

  if (["toggle-taskforce-member", "delete-taskforce", "filter-taskforce-picker", "pick-taskforce-group"].includes(action)) {
    const result = handleUiAction(state, {
      type: action,
      employeeId: target.dataset.employeeId,
      taskforceId: target.dataset.taskforceId,
      groupKind: target.dataset.groupKind,
      groupId: target.dataset.groupId,
    });
    state = result.state;
    if (action === "delete-taskforce") taskforceStorage.save(state.taskforces.entries);
    render(result.focusSelector);
    return;
  }

  if (action === "create-taskforce") {
    event.preventDefault();
    const form = target.closest('[data-form="create-taskforce"]');
    const result = handleUiAction(state, {
      type: "create-taskforce",
      id: `tf-${Date.now()}`,
      name: form?.querySelector(".taskforce-name")?.value ?? "",
      instruction: "",
      createdAt: new Date().toISOString(),
    });
    state = result.state;
    if (!state.taskforces.error) taskforceStorage.save(state.taskforces.entries);
    render(result.focusSelector);
    return;
  }

  if (action === "run-department") {
    startDepartmentRound(target.dataset.departmentId);
    return;
  }

  if (action === "toggle-department-app") {
    const result = handleUiAction(state, {
      type: "toggle-department-app",
      departmentId: target.dataset.departmentId,
      appId: target.dataset.appId,
    });
    state = result.state;
    saveDepartmentWork();
    render(result.focusSelector);
    return;
  }

  if (action === "sort-management" || action === "begin-dismiss" || action === "cancel-dismiss") {
    const result = handleUiAction(state, {
      type: action,
      sort: target.dataset.sort,
      employeeId: target.dataset.employeeId,
    });
    state = result.state;
    render(result.focusSelector);
    return;
  }

  if (action === "confirm-dismiss") {
    const employeeId = target.dataset.employeeId;
    const reason = root.querySelector(`.dismiss-reason[data-employee-id="${employeeId}"]`)?.value ?? "";
    const employee = state.employees.find(({ id }) => id === employeeId);
    if (!employee) return;

    if (reason.trim().length > 0
      && !window.confirm(`${employee.name}을(를) 해고할까요? 되돌릴 수 없습니다.`)) return;

    const previousState = state;
    const result = handleUiAction(state, {
      type: "dismiss-employee",
      id: `fire-${Date.now()}`,
      employeeId,
      reason,
      firedAt: new Date().toISOString(),
    });
    state = result.state;

    if (!state.management.error) {
      dismissalStorage.save(state.management.dismissals);
      // 해고된 사람은 작업반에서도 빠진다. 두 명 미만이 되면 작업반이 사라진다.
      saveTaskforces(pruneTaskforces(state.taskforces.entries, state.employees));
      state = commitOrganizationChange(previousState, state, organizationStorage.save);
      // 저장 실패로 조직이 되돌아가면 해고 명단도 함께 되돌린다.
      if (state.organizationError) {
        state = updateManagement(state, { dismissals: previousState.management.dismissals });
        dismissalStorage.save(state.management.dismissals);
      }
    }
    render(result.focusSelector);
    return;
  }

  if (action === "directive-from-meeting") {
    const entry = state.archive.entries.find(({ id }) => id === target.dataset.entryId);
    if (!entry) return;
    const result = handleUiAction(state, {
      type: "draft-directive",
      text: entry.decision
        ? `「${entry.title}」 회의 결정에 따라 다음을 지시합니다.\n${entry.decision}`
        : `「${entry.title}」 회의 내용을 반영해 다음을 지시합니다.\n`,
      source: { type: "meeting", meetingId: entry.meetingId, title: entry.title },
      target: entry.teamId ? { type: "team", teamId: entry.teamId } : { type: "all" },
    });
    state = result.state;
    render(result.focusSelector);
    return;
  }

  if (action === "directive-from-assignment") {
    const workday = state.workdays.entries[target.dataset.workdayKey];
    const assignment = workday?.assignments.find(({ id }) => id === target.dataset.assignmentId);
    if (!assignment) return;
    const result = handleUiAction(state, {
      type: "draft-directive",
      text: `"${assignment.task}" 업무에 대해 다음을 지시합니다.\n`,
      source: { type: "assignment", employeeName: assignment.employeeName, task: assignment.task },
      target: { type: "employee", employeeId: assignment.employeeId },
    });
    state = result.state;
    render(result.focusSelector);
    return;
  }

  if (action === "set-directive-status") {
    const result = handleUiAction(state, {
      type: "set-directive-status",
      directiveId: target.dataset.directiveId,
      status: target.dataset.status,
      at: new Date().toISOString(),
    });
    state = result.state;
    directiveStorage.save(state.directives.entries);
    render(result.focusSelector);
    return;
  }

  if (action === "run-briefing") {
    const key = target.dataset.briefingKey;
    const cooldowns = { ...state.briefings.cooldowns };
    delete cooldowns[key];
    // 손으로 누른 경우엔 앞선 시도가 남긴 진행 표시를 풀고 새로 시작한다.
    state = updateBriefings(state, {
      cooldowns,
      error: null,
      running: state.briefings.running.filter((entry) => entry !== key),
    });
    render();
    enqueueBriefing(key);
    return;
  }

  if (action === "review-briefing") {
    const key = target.dataset.briefingKey;
    const status = target.dataset.status;
    const note = status === "revision"
      ? root.querySelector(`.briefing-note[data-briefing-key="${key}"]`)?.value.trim() ?? ""
      : "";
    if (status === "revision" && note.length === 0) {
      state = updateBriefings(state, { error: "수정할 부분을 적어 주세요." });
      render(`.briefing-note[data-briefing-key="${key}"]`);
      return;
    }
    const result = handleUiAction(state, {
      type: "review-briefing",
      key,
      status,
      note,
      reviewedAt: new Date().toISOString(),
    });
    state = result.state;
    briefingStorage.saveResults(state.briefings.results);
    render(result.focusSelector);
    if (status === "revision") enqueueBriefing(key);
    // 승인하는 순간부터 직원들이 계획대로 움직인다.
    if (status === "approved") advanceWorkdays();
    return;
  }

  if (["add-sub-team", "rename-sub-team", "delete-sub-team"].includes(action)) {
    const teamId = target.dataset.teamId;
    const subTeamId = target.dataset.subTeamId;
    if (action === "delete-sub-team") {
      const located = state.projectTeams.find(({ id }) => id === teamId)
        ?.subTeams?.find(({ id }) => id === subTeamId);
      if (!window.confirm(`${located?.name ?? "세부 팀"}을 삭제할까요?`)) return;
    }
    const parentId = target.dataset.parentId ?? null;
    const parentKey = target.dataset.parentKey ?? teamId;
    const name = action === "add-sub-team"
      ? root.querySelector(`.sub-team-add-input[data-parent-key="${parentKey}"]`)?.value ?? ""
      : root.querySelector(`.sub-team-name-input[data-sub-team-id="${subTeamId}"]`)?.value ?? "";
    const previousState = state;
    try {
      const result = handleUiAction(state, { type: action, teamId, subTeamId, parentId, name });
      state = result.state.projectTeams === previousState.projectTeams
        ? result.state
        : commitOrganizationChange(previousState, result.state, organizationStorage.save);
      render(result.focusSelector);
    } catch (error) {
      state = updateOrganizationError(
        previousState,
        error instanceof Error ? error.message : "세부 팀을 변경하지 못했습니다.",
      );
      render();
    }
    return;
  }

  if ([
    "add-department",
    "update-department",
    "delete-department",
    "add-project-team",
    "update-project-team",
    "delete-project-team",
  ].includes(action)) {
    event.preventDefault();
    const isDepartment = action.includes("department");
    const isDelete = action.startsWith("delete-");
    const form = target.closest(".organization-manage-form");
    const previousState = state;

    if (isDelete) {
      const groupName = isDepartment
        ? state.departments.find(({ id }) => id === target.dataset.departmentId)?.name
        : state.projectTeams.find(({ id }) => id === target.dataset.teamId)?.name;
      if (!window.confirm(`${groupName ?? "선택한 조직"}을 삭제할까요?`)) return;
    }

    try {
      const result = handleUiAction(state, {
        type: action,
        departmentId: target.dataset.departmentId,
        teamId: target.dataset.teamId,
        input: isDelete ? undefined : readOrganizationForm(form, isDepartment ? "functional" : "project"),
      });
      state = commitOrganizationChange(previousState, result.state, organizationStorage.save);
      render(result.focusSelector);
      maybeLoadRepository();
    } catch (error) {
      state = updateOrganizationError(
        previousState,
        error instanceof Error ? error.message : "조직 정보를 변경하지 못했습니다.",
      );
      render();
    }
    return;
  }

  if (action === "connect-provider") {
    const providerId = target.dataset.provider;
    const input = target.closest(".connection-card")?.querySelector("input");
    const key = input?.value.trim() ?? "";

    if (!key) {
      const message = providerId === "vscode" ? "경로를 입력해 주세요." : "키를 입력해 주세요.";
      state = updateConnections(state, failVerification(state.connections, providerId, message));
      render(`.connection-card[data-provider="${providerId}"] input`);
      return;
    }

    connectProvider(providerId, key, { persistOnSuccess: true });
    return;
  }

  if (action === "download-deliverable") {
    // 화면에 보이는 그 내용을 그대로 내려받는다. 따로 들고 있지 않는다.
    const text = target.closest(".workday-deliverable")?.querySelector("pre")?.textContent ?? "";
    if (text.trim() !== "") {
      downloadText(target.dataset.filename || "산출물.txt", text);
    }
    return;
  }

  if (action === "connect-server-provider") {
    connectServerProvider(target.dataset.provider);
    return;
  }

  if (action === "disconnect-provider") {
    const providerId = target.dataset.provider;
    keyStorage.removeKey(providerId);
    if (providerId === "canva") {
      keyStorage.removeKey("canva-refresh");
    }
    state = updateConnections(state, disconnectProvider(state.connections, providerId));
    render(`.connection-card[data-provider="${providerId}"]`);
    return;
  }

  if (action === "canva-oauth") {
    startCanvaOAuth();
    return;
  }

  if (action === "google-login") {
    signInWithGoogle().catch((error) => {
      if (isPopupClosedError(error)) return;
      const message = error instanceof Error ? error.message : "로그인에 실패했습니다.";
      state = updateAuthError(state, message);
      render('[data-action="google-login"]');
    });
    return;
  }

  if (action === "google-logout") {
    signOutUser().catch(() => {
      state = updateAuthError(state, "로그아웃에 실패했습니다.");
      render();
    });
    return;
  }

  if (action === "view-file") {
    const path = target.dataset.path;
    const file = [...state.repository.files, ...(state.repository.inheritedFiles ?? [])]
      .find((entry) => entry.path === path);
    if (!file) return;

    state = updateRepository(state, { viewer: { path, name: file.name, status: "loading" } });
    render();
    fetchFileText(file.downloadUrl)
      .then((content) => {
        if (state.repository.viewer?.path !== path) return;
        state = updateRepository(state, {
          viewer: { path, name: file.name, status: "ready", content: content.slice(0, 20000) },
        });
        render();
      })
      .catch((error) => {
        if (state.repository.viewer?.path !== path) return;
        state = updateRepository(state, {
          viewer: null,
          error: error instanceof Error ? error.message : "파일 내용을 불러오지 못했습니다.",
        });
        render();
      });
    return;
  }

  if (action === "close-viewer") {
    state = updateRepository(state, { viewer: null });
    render();
    return;
  }

  if (action === "delete-file") {
    const { path, name } = target.dataset;
    if (!window.confirm(`${name} 파일을 저장소에서 삭제할까요?`)) return;

    const repositoryTeamId = state.repository.teamId;
    state = updateRepository(state, { busy: true, error: null });
    render();
    deleteTeamFile(path)
      .then(() => {
        state = updateRepository(state, { busy: false, viewer: null });
        refreshRepository(repositoryTeamId);
        render();
      })
      .catch((error) => {
        state = updateRepository(state, {
          busy: false,
          error: error instanceof Error ? error.message : "파일을 삭제하지 못했습니다.",
        });
        render();
      });
    return;
  }

  if (action === "save-team-name") {
    const teamId = target.dataset.teamId;
    const input = root.querySelector(`.team-name-input[data-team-id="${teamId}"]`);
    const previousState = state;
    const result = handleUiAction(state, {
      type: "rename-team",
      teamId,
      name: input?.value ?? "",
    });
    state = result.state.projectTeams === previousState.projectTeams
      ? result.state
      : commitOrganizationChange(previousState, result.state, organizationStorage.save);
    render(result.focusSelector);
    return;
  }

  if (action === "save-employee-name") {
    const employeeId = target.dataset.employeeId;
    const input = root.querySelector(`.employee-name-input[data-employee-id="${employeeId}"]`);
    const previousState = state;
    try {
      const result = handleUiAction(state, {
        type: "rename-employee",
        employeeId,
        name: input?.value ?? "",
      });
      state = commitOrganizationChange(previousState, result.state, organizationStorage.save);
      render(result.focusSelector);
    } catch (error) {
      state = updateOrganizationError(
        previousState,
        error instanceof Error ? error.message : "직원 이름을 변경하지 못했습니다.",
      );
      render(`.employee-name-input[data-employee-id="${employeeId}"]`);
    }
    return;
  }

  let meetingUnit = {};
  if (action === "start-meeting" || action === "restart-meeting") {
    meetingSession += 1;
    state = updateMinutes(state, { status: "idle", error: null });
    const unitValue = root.querySelector(".meeting-unit-select")?.value ?? "all";
    if (unitValue.includes("::")) {
      const [teamId, subTeamId] = unitValue.split("::");
      meetingUnit = { teamId, subTeamId };
    }
  }

  if (action === "schedule-meeting") {
    const input = root.querySelector(".schedule-input");
    const timestamp = input?.value ? new Date(input.value).getTime() : NaN;
    const validationError = validateScheduleTime(timestamp);
    if (validationError) {
      state = updateMeetingSchedule(state, { error: validationError });
      render(".schedule-input");
      return;
    }
    scheduleStorage.save(timestamp);
    state = updateMeetingSchedule(state, { at: timestamp, error: null });
    render('[data-action="cancel-meeting-schedule"]');
    return;
  }

  if (action === "cancel-meeting-schedule") {
    scheduleStorage.clear();
    state = updateMeetingSchedule(state, { at: null, error: null });
    render(".schedule-input");
    return;
  }

  if (action === "send-minutes") {
    const to = root.querySelector(".minutes-to")?.value.trim() ?? "";
    if (!isValidEmail(to)) {
      state = updateMinutes(state, { status: "idle", error: "받는 사람 이메일 주소를 확인해 주세요." });
      render(".minutes-to");
      return;
    }

    state = updateMinutes(state, { status: "sending", error: null });
    render();
    (async () => {
      const dateLabel = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeStyle: "short" })
        .format(new Date());
      const minutes = buildMeetingMinutes(state.meeting, state.employees, dateLabel);
      const raw = buildGmailRawMessage({ to, subject: minutes.subject, body: minutes.body });
      const accessToken = await requestGoogleAccessToken([GMAIL_SEND_SCOPE]);
      await sendGmailMessage(accessToken, raw);
    })()
      .then(() => {
        state = updateMinutes(state, { status: "sent", error: null });
        render();
      })
      .catch((error) => {
        if (isPopupClosedError(error)) {
          state = updateMinutes(state, { status: "idle", error: null });
        } else {
          state = updateMinutes(state, {
            status: "idle",
            error: error instanceof Error ? error.message : "회의록 전송에 실패했습니다.",
          });
        }
        render();
      });
    return;
  }

  const previousState = state;
  const result = handleUiAction(state, {
    type: action,
    scene: target.dataset.scene,
    mode: target.dataset.mode,
    employeeId: target.dataset.employeeId,
    invokerKey: target.dataset.invokerKey,
    teamId: target.dataset.teamId,
    subTeamId: target.dataset.subTeamId,
    ...meetingUnit,
  });
  state = action === "duplicate-employee"
    ? commitOrganizationChange(previousState, result.state, organizationStorage.save)
    : result.state;
  render(result.focusSelector);

  if (meetingActions.has(action)) {
    maybeGenerateCurrentTurn();
    archiveMeetingIfFinished();
  }
  maybeLoadRepository();
});

function submitRepositoryLink(linkForm) {
  const repositoryTeamId = state.repository.teamId;
  if (!linkForm || !repositoryTeamId) return;

  let payload;
  try {
    payload = createLinkPayload({
      title: linkForm.querySelector(".link-title")?.value ?? "",
      url: linkForm.querySelector(".link-url")?.value ?? "",
      note: linkForm.querySelector(".link-note-input")?.value ?? "",
      addedBy: state.authUser?.name ?? null,
      addedAt: new Date().toISOString(),
    });
  } catch (error) {
    state = updateRepository(state, {
      linkError: error instanceof Error ? error.message : "링크를 등록하지 못했습니다.",
    });
    render(".link-url");
    return;
  }

  state = updateRepository(state, { busy: true, linkError: null, error: null });
  render();
  saveTeamLink(
    repositoryTeamId,
    state.repository.subTeamId,
    linkFileName(payload.title, payload.url),
    payload,
    state.authUser?.name ?? null,
  )
    .then(() => {
      state = updateRepository(state, { busy: false });
      refreshRepository(repositoryTeamId);
      render(".link-url");
    })
    .catch((error) => {
      state = updateRepository(state, {
        busy: false,
        linkError: error instanceof Error ? error.message : "링크를 저장하지 못했습니다.",
      });
      render(".link-url");
    });
}

// 붙인 파일에서 글자를 뽑아 그 제품 자료에 넣는다. 파일 자체는 어디에도 올리지 않는다.
async function attachProductFile(productId, file) {
  const product = state.companyKnowledge.products.find(({ id }) => id === productId);
  if (!product) return;

  if (!isReadableFile(file.name)) {
    state = updateCompanyKnowledge(state, {
      error: `${file.name}은 아직 읽지 못하는 형식입니다. 글자 파일이나 워드 문서를 올려 주세요.`,
    });
    render();
    return;
  }

  try {
    const text = await extractFileText(file);
    const attachments = addAttachment(product.attachments, createAttachment({ name: file.name, text }));
    const written = product.docs?.find(({ id }) => id === "written")?.body ?? "";
    saveCompanyKnowledge(upsertProduct(state.companyKnowledge.products, createProduct({
      ...product,
      attachments,
      docs: toDocs(written, attachments),
    })));
  } catch (error) {
    state = updateCompanyKnowledge(state, {
      error: `${file.name}: ${error instanceof Error ? error.message : "파일을 읽지 못했습니다."}`,
    });
  }
  render();
}

// 왼쪽 위 회사 이름과 로고를 저장한다.
function submitBrand(form) {
  if (!form) return;
  const value = (name) => form.querySelector(`[name="${name}"]`)?.value ?? "";
  saveCompanyKnowledge(state.companyKnowledge.products, createProfile({
    name: value("brandName"),
    tagline: value("brandTagline"),
    // 로고는 파일을 고를 때 미리 담아 둔 값을 그대로 쓴다.
    logo: pendingBrandLogo ?? state.companyKnowledge.profile.logo,
  }));
  pendingBrandLogo = null;
  render();
}

// 파일 선택기에서 고른 로고. 저장을 누를 때까지 여기 들고 있는다.
let pendingBrandLogo = null;

// 제품 카드를 저장한다. 상세 자료는 문서 한 장으로 보관한다.
function submitProduct(form) {
  if (!form) return;
  const value = (name) => form.querySelector(`[name="${name}"]`)?.value ?? "";
  const productId = form.dataset.productId || "";
  const body = value("doc").trim();

  try {
    const existing = state.companyKnowledge.products.find(({ id }) => id === productId);
    const attachments = existing?.attachments ?? [];
    const product = createProduct({
      id: productId || undefined,
      name: value("name"),
      url: value("url"),
      audience: value("audience"),
      pricing: value("pricing"),
      pitch: value("pitch"),
      difference: value("difference"),
      status: value("status"),
      attachments,
      docs: toDocs(body, attachments),
    });
    saveCompanyKnowledge(upsertProduct(state.companyKnowledge.products, product));
    state = updateCompanyKnowledge(state, { editingId: null });
  } catch (error) {
    state = updateCompanyKnowledge(state, {
      error: error instanceof Error ? error.message : "제품을 저장하지 못했습니다.",
    });
  }
  render();
}

function submitDirective(directiveForm) {
  if (!directiveForm) return;

  const text = directiveForm.querySelector(".directive-text")?.value ?? "";
  const [targetType, targetId] = (directiveForm.querySelector('select[name="target"]')?.value ?? "all").split(":");
  const targetInput = targetType === "team"
    ? { type: "team", teamId: targetId }
    : targetType === "employee"
      ? { type: "employee", employeeId: targetId }
      : { type: "all" };

  const result = handleUiAction(state, {
    type: "create-directive",
    id: `dir-${Date.now()}`,
    text,
    source: state.directives.draft?.source ?? { type: "manual" },
    target: targetInput,
    createdAt: new Date().toISOString(),
  });
  state = result.state;
  if (!state.directives.error) {
    directiveStorage.save(state.directives.entries);
    interruptForDirective(state.directives.entries[0]);
  }
  render(result.focusSelector);
}

// 사장 지시가 내려오면 하던 일을 접고 이것부터 한다.
// 이미 도는 요청은 세대가 어긋나 결과가 버려지고, 다음 일감이 바로 시작된다.
function interruptForDirective(directive) {
  if (!directive) return;

  directiveEpoch += 1;

  const targetIds = new Set(directiveTargetIds(directive, {
    employees: state.employees,
    teams: state.projectTeams,
  }));

  // 기다리는 시간을 없애 곧바로 다시 붙게 한다.
  state = updateWorkdays(state, {
    cooldowns: {},
    running: state.workdays.running.filter((entry) => {
      // 키는 "업무일key::배정id" 형태다. 누구 일인지는 배정에서 찾는다.
      const [workdayKey, assignmentId] = entry.split("::");
      const owner = state.workdays.entries[workdayKey]?.assignments
        .find(({ id }) => id === assignmentId)?.employeeId ?? null;
      return owner === null || !targetIds.has(owner);
    }),
  });

  answerDirective(directive, [...targetIds]);
  window.setTimeout(advanceWorkdays, 0);
}

// 지시를 받은 사람이 바로 한마디 답한다. 무엇부터 할지 밝히게 한다.
async function answerDirective(directive, employeeIds) {
  const targets = state.employees.filter(({ id }) => employeeIds.includes(id));

  await Promise.all(targets.map(async (employee) => {
    const { providerId, modelId } = resolveEmployeeModel(employee, state.modelSelections);
    const key = providerId ? keyStorage.getKey(providerId) : null;
    if (!providerId || !modelId || !key || !isProviderConnected(state.connections, providerId)) return;

    try {
      const { content, usage } = await requestChatCompletion(providerId, key, {
        model: modelId,
        system: [
          `당신은 AI 회사 직원 "${employee.name}"입니다. 역할은 ${employee.role}입니다.`,
          "사장이 방금 지시를 내렸습니다. 하던 일을 멈추고 이것부터 합니다.",
          "두 줄로만 답하세요. 존댓말로 씁니다.",
          "첫 줄: 지시를 어떻게 이해했는지 한 문장",
          "둘째 줄: 지금 당장 무엇부터 손대는지 한 문장. 막연한 말 대신 구체적인 첫 행동을 적습니다",
        ].join("\n"),
        prompt: `사장 지시:\n${directive.text}`,
        maxTokens: 1200,
      });

      recordUsage(providerId, modelId, usage, employee.id);
      state = updateDirectives(state, {
        entries: addDirectiveReply(state.directives.entries, directive.id, {
          employeeId: employee.id,
          employeeName: employee.name,
          text: content,
          at: new Date().toISOString(),
        }),
      });
      directiveStorage.save(state.directives.entries);
      render();
    } catch {
      // 한 사람이 답을 못 해도 나머지는 그대로 간다.
    }
  }));
}

// 적고 있는 지시 초안을 상태에 담아 둔다. 화면을 다시 그려도 글이 남아야 한다.
root.addEventListener("input", (event) => {
  // 부서 설정은 글자를 칠 때마다 담아 둔다.
  // 포커스가 빠질 때만 담으면, 가동을 누르는 순간 화면을 다시 그리며 지워진다.
  const departmentField = event.target.closest?.(".department-repo, .department-prompt");
  if (departmentField) {
    const isRepo = departmentField.classList.contains("department-repo");
    const result = handleUiAction(state, {
      type: isRepo ? "set-department-repo" : "set-department-prompt",
      departmentId: departmentField.dataset.departmentId,
      ...(isRepo ? { repo: departmentField.value } : { prompt: departmentField.value }),
    });
    state = result.state;
    saveDepartmentWork();
    return;
  }

  const directiveText = event.target.closest?.(".directive-text");
  if (!directiveText) return;

  state = updateDirectives(state, {
    draft: { ...(state.directives.draft ?? { source: { type: "manual" } }), text: directiveText.value },
    error: null,
  });
});

root.addEventListener("submit", (event) => {
  const linkForm = event.target.closest?.('[data-form="add-repository-link"]');
  if (linkForm) {
    event.preventDefault();
    submitRepositoryLink(linkForm);
    return;
  }

  const directiveForm = event.target.closest?.('[data-form="create-directive"]');
  if (directiveForm) {
    event.preventDefault();
    submitDirective(directiveForm);
    return;
  }

  const form = event.target.closest?.(".organization-manage-form");
  if (!form) return;

  event.preventDefault();
  form.querySelector('button[type="submit"][data-action]')?.click();
});

root.addEventListener("change", (event) => {
  // 제품 자료 파일을 고르면 글자를 뽑아 바로 붙인다.
  const productFile = event.target.closest?.(".product-file-input");
  if (productFile) {
    const file = productFile.files?.[0];
    if (!file) return;
    attachProductFile(productFile.dataset.productId, file);
    return;
  }

  // 로고 파일을 고르면 읽어서 미리 담아 둔다. 저장을 눌러야 실제로 반영된다.
  const logoInput = event.target.closest?.(".brand-logo-input");
  if (logoInput) {
    const file = logoInput.files?.[0];
    if (!file) return;
    if (file.size > LOGO_MAX_BYTES) {
      state = updateCompanyKnowledge(state, {
        error: `로고가 너무 큽니다. ${Math.round(LOGO_MAX_BYTES / 1024)}KB 이하로 골라 주세요.`,
      });
      render();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      pendingBrandLogo = String(reader.result);
      // 고른 그림을 바로 보여 준다.
      const preview = root.querySelector(".brand-preview");
      if (preview) preview.innerHTML = `<img src="${pendingBrandLogo}" alt="">`;
      state = updateCompanyKnowledge(state, { error: null });
    };
    reader.onerror = () => {
      state = updateCompanyKnowledge(state, { error: "로고를 읽지 못했습니다." });
      render();
    };
    reader.readAsDataURL(file);
    return;
  }

  const uploadInput = event.target.closest?.(".repository-upload-input");
  if (uploadInput) {
    const files = [...uploadInput.files];
    uploadInput.value = "";
    const repositoryTeamId = state.repository.teamId;
    if (files.length === 0 || !repositoryTeamId) return;

    const oversize = files.find((file) => !isAllowedFileSize(file.size));
    if (oversize) {
      state = updateRepository(state, { error: `${oversize.name} 파일이 10MB 제한을 넘거나 비어 있습니다.` });
      render();
      return;
    }

    state = updateRepository(state, { busy: true, error: null });
    render();
    Promise.all(files.map((file) => uploadTeamFile(repositoryTeamId, state.repository.subTeamId, file, state.authUser?.name ?? null)))
      .then(() => {
        state = updateRepository(state, { busy: false });
        refreshRepository(repositoryTeamId);
        render();
      })
      .catch((error) => {
        state = updateRepository(state, {
          busy: false,
          error: error instanceof Error ? error.message : "파일을 올리지 못했습니다.",
        });
        render();
      });
    return;
  }

  const folderInput = event.target.closest?.(".repository-folder-input");
  if (folderInput) {
    const picked = [...folderInput.files];
    folderInput.value = "";
    const repositoryTeamId = state.repository.teamId;
    if (picked.length === 0 || !repositoryTeamId) return;

    const { uploads, skipped } = selectFolderUploads(picked, MAX_FOLDER_UPLOAD_FILES);
    if (uploads.length === 0) {
      state = updateRepository(state, { error: "올릴 수 있는 파일이 없습니다. 숨김 파일과 10MB 초과 파일은 제외됩니다." });
      render();
      return;
    }

    state = updateRepository(state, { busy: true, error: null });
    render();
    Promise.all(uploads.map(({ file, relativePath }) => uploadTeamFile(
      repositoryTeamId,
      state.repository.subTeamId,
      file,
      state.authUser?.name ?? null,
      relativePath,
    )))
      .then(() => {
        state = updateRepository(state, {
          busy: false,
          error: skipped > 0
            ? `${uploads.length}개를 올렸습니다. ${skipped}개는 제외했습니다. (숨김 파일, 빌드 폴더, 10MB 초과, 100개 초과)`
            : null,
        });
        refreshRepository(repositoryTeamId);
        render();
      })
      .catch((error) => {
        state = updateRepository(state, {
          busy: false,
          error: error instanceof Error ? error.message : "폴더를 올리지 못했습니다.",
        });
        render();
      });
    return;
  }

  const taskforceInstruction = event.target.closest?.(".taskforce-instruction");
  if (taskforceInstruction) {
    const result = handleUiAction(state, {
      type: "set-taskforce-instruction",
      taskforceId: taskforceInstruction.dataset.taskforceId,
      instruction: taskforceInstruction.value,
    });
    state = result.state;
    taskforceStorage.save(state.taskforces.entries);
    return;
  }

  const departmentRepo = event.target.closest?.(".department-repo");
  if (departmentRepo) {
    const result = handleUiAction(state, {
      type: "set-department-repo",
      departmentId: departmentRepo.dataset.departmentId,
      repo: departmentRepo.value,
    });
    state = result.state;
    saveDepartmentWork();
    return;
  }

  const departmentPrompt = event.target.closest?.(".department-prompt");
  if (departmentPrompt) {
    const result = handleUiAction(state, {
      type: "set-department-prompt",
      departmentId: departmentPrompt.dataset.departmentId,
      prompt: departmentPrompt.value,
    });
    state = result.state;
    saveDepartmentWork();
    return;
  }

  const directiveTarget = event.target.closest?.('[data-form="create-directive"] select[name="target"]');
  if (directiveTarget) {
    const [targetType, targetId] = directiveTarget.value.split(":");
    state = updateDirectives(state, {
      draft: {
        ...(state.directives.draft ?? { source: { type: "manual" }, text: "" }),
        target: targetType === "team"
          ? { type: "team", teamId: targetId }
          : targetType === "employee"
            ? { type: "employee", employeeId: targetId }
            : { type: "all" },
      },
    });
    return;
  }

  const archiveQuery = event.target.closest?.('[data-action="archive-query"]');
  if (archiveQuery) {
    const result = handleUiAction(state, { type: "filter-archive", query: archiveQuery.value });
    state = result.state;
    render(".archive-query");
    return;
  }

  const briefingTime = event.target.closest?.('[data-action="set-briefing-time"]');
  if (briefingTime) {
    const result = handleUiAction(state, {
      type: "set-briefing-time",
      teamId: briefingTime.dataset.teamId,
      subTeamId: briefingTime.dataset.subTeamId ?? null,
      time: briefingTime.value,
    });
    state = result.state;
    briefingStorage.saveSchedules(state.briefings.schedules);
    render(result.focusSelector);
    checkDueBriefings();
    return;
  }

  const leaderSelect = event.target.closest?.('[data-action="set-team-leader"]');
  if (leaderSelect) {
    const previousState = state;
    try {
      const result = handleUiAction(state, {
        type: "set-team-leader",
        teamId: leaderSelect.dataset.teamId,
        subTeamId: leaderSelect.dataset.subTeamId ?? null,
        employeeId: leaderSelect.value,
      });
      state = commitOrganizationChange(previousState, result.state, organizationStorage.save);
      render(result.focusSelector);
    } catch (error) {
      state = updateOrganizationError(
        previousState,
        error instanceof Error ? error.message : "팀장을 지정하지 못했습니다.",
      );
      render();
    }
    return;
  }

  const subTeamSelect = event.target.closest?.('[data-action="assign-sub-team"]');
  if (subTeamSelect) {
    const previousState = state;
    try {
      const result = handleUiAction(state, {
        type: "assign-sub-team",
        teamId: subTeamSelect.dataset.teamId,
        subTeamId: subTeamSelect.value === "" ? null : subTeamSelect.value,
        employeeId: subTeamSelect.dataset.employeeId,
      });
      state = commitOrganizationChange(previousState, result.state, organizationStorage.save);
      render(result.focusSelector);
    } catch (error) {
      state = updateOrganizationError(
        previousState,
        error instanceof Error ? error.message : "세부 팀 멤버를 변경하지 못했습니다.",
      );
      render();
    }
    return;
  }

  const departmentSelect = event.target.closest?.('[data-action="move-department"]');
  if (departmentSelect) {
    const previousState = state;
    const result = handleUiAction(state, {
      type: "move-department",
      employeeId: departmentSelect.dataset.employeeId,
      departmentId: departmentSelect.value,
    });
    state = commitOrganizationChange(previousState, result.state, organizationStorage.save);
    render(result.focusSelector);
    return;
  }

  const select = event.target.closest?.('[data-action="select-employee-model"]');
  if (!select) return;

  const separatorIndex = select.value.indexOf("::");
  if (separatorIndex < 0) return;

  const providerId = select.value.slice(0, separatorIndex);
  const modelId = select.value.slice(separatorIndex + 2);
  state = updateModelSelections(
    state,
    selectEmployeeModel(state.modelSelections, select.dataset.employeeId, providerId, modelId),
  );
  selectionStorage.save(state.modelSelections);
  render(".employee-drawer .model-select");
});

root.addEventListener("keydown", (event) => {
  const employeeNameInput = event.target.closest?.(".employee-name-input");
  if (employeeNameInput) {
    if (event.key === "Enter") {
      event.preventDefault();
      root.querySelector(`[data-action="save-employee-name"][data-employee-id="${employeeNameInput.dataset.employeeId}"]`)?.click();
    }
    return;
  }

  const teamNameInput = event.target.closest?.(".team-name-input");
  if (teamNameInput) {
    if (event.key === "Enter") {
      event.preventDefault();
      root.querySelector(`[data-action="save-team-name"][data-team-id="${teamNameInput.dataset.teamId}"]`)?.click();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      root.querySelector(`[data-action="cancel-team-name"][data-team-id="${teamNameInput.dataset.teamId}"]`)?.click();
    }
    return;
  }

  if (event.key !== "Enter") return;

  const input = event.target.closest?.(".connection-card input");
  if (!input) return;

  event.preventDefault();
  input.closest(".connection-card").querySelector('[data-action="connect-provider"]')?.click();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.selectedEmployeeId) {
    const result = handleUiAction(state, { type: "close-employee" });
    state = result.state;
    render(result.focusSelector);
    return;
  }

  if (event.key === "Tab" && state.selectedEmployeeId) {
    const drawer = root.querySelector(".employee-drawer");
    const focusable = [...drawer.querySelectorAll("button, [href], [tabindex]:not([tabindex='-1'])")];
    const activeIndex = focusable.indexOf(document.activeElement);
    const wrapIndex = resolveFocusWrap({
      shiftKey: event.shiftKey,
      activeIndex,
      focusableCount: focusable.length,
    });

    if (wrapIndex !== null) {
      event.preventDefault();
      focusable[wrapIndex].focus();
    }
  }
});

render();

function startScheduledMeetingIfDue() {
  if (!isScheduleDue(state.meetingSchedule.at)) {
    if (state.activeScene === "meeting" && state.meetingSchedule.at) {
      render();
    }
    return;
  }

  scheduleStorage.clear();
  state = updateMeetingSchedule(state, { at: null, error: null });
  if (state.meeting.status !== "idle") {
    render();
    return;
  }

  meetingSession += 1;
  state = updateMinutes(state, { status: "idle", error: null });
  const result = handleUiAction(state, { type: "start-meeting" });
  state = { ...result.state, activeScene: "meeting" };
  render(result.focusSelector);
  maybeGenerateCurrentTurn();
}

startScheduledMeetingIfDue();
window.setInterval(startScheduledMeetingIfDue, 15000);
checkDueBriefings();
window.setInterval(checkDueBriefings, 30000);
advanceWorkdays();
window.setInterval(advanceWorkdays, 20000);
window.setInterval(advanceAutoMeeting, 5000);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  state = updateTodayUsage(state, usageStorage.loadDay(undefined, { fresh: true }));
  render();
});

fetchUsdKrwRate()
  .then((exchangeRate) => {
    exchangeRateStorage.save(exchangeRate);
    usageStorage.repriceDay(getModelPricing, exchangeRate.rate);
    state = updateExchangeRate(state, exchangeRate);
    state = updateTodayUsage(state, usageStorage.loadDay());
    render();
  })
  .catch(() => {
    // 네트워크 실패 시 마지막으로 저장된 환율을 유지한다.
  });

isAuthAvailable()
  .then((configured) => {
    if (!configured) return;
    state = updateAuthConfigured(state, true);
    render();
    return observeAuth(async (firebaseUser) => {
      state = updateAuthUser(state, toAuthUser(firebaseUser));
      state = updateRepository(state, { status: "idle", files: [], viewer: null, error: null });
      knowledgeCache.clear();
      render();
      maybeLoadRepository();

      // 배포본은 로그인해야 Canva 설정을 받을 수 있다.
      if (firebaseUser && hasBackend() && !canvaConfig) {
        canvaConfig = await loadCanvaConfig();
        state = updateIntegrations(state, { canvaReady: Boolean(canvaConfig) });
        render();
        await connectCanvaWithRefresh();
      }
      // 서버 열쇠도 로그인해야 쓸 수 있다. 로그인되면 한 번씩 확인해 둔다.
      if (firebaseUser && hasBackend()) {
        for (const providerId of SERVER_PROVIDER_IDS) {
          connectServerProvider(providerId);
        }
      }
    });
  })
  .catch(() => {
    state = updateAuthError(state, "로그인 상태를 확인하지 못했습니다.");
    render();
  });

state = updateIntegrations(state, { backendReady: hasBackend() });

// 서버로 옮긴 채널의 열쇠가 브라우저에 남아 있으면 지운다. 이제 쓰지 않는다.
for (const providerId of SERVER_PROVIDER_IDS) {
  keyStorage.removeKey(providerId);
}

for (const providerId of keyStorage.listStoredProviders(providerCatalog.map(({ id }) => id))) {
  if (providerId === "canva") continue;
  connectProvider(providerId, keyStorage.getKey(providerId));
}

// 배포본은 설정 파일 대신 서버에서 받는다. 시크릿은 서버 밖으로 안 나온다.
async function loadCanvaConfig() {
  if (!hasBackend()) return (await loadIntegrationsConfig()).canva;
  try {
    const { clientId } = await fetchCanvaConfigFromServer();
    return clientId ? { clientId, clientSecret: "" } : null;
  } catch {
    // 로그인 전이면 못 받는다. 로그인한 뒤 다시 부른다.
    return null;
  }
}

// Canva가 127.0.0.1로 돌려보낸 경우라면 여기서 앱 주소로 넘기고 끝낸다.
if (!bounceCanvaCallbackToApp()) loadCanvaConfig().then(async (config) => {
  canvaConfig = config;
  state = updateIntegrations(state, { canvaReady: Boolean(canvaConfig) });
  render();

  const handledRedirect = await completeCanvaOAuth();
  if (!handledRedirect) {
    await connectCanvaWithRefresh();
  }
});
