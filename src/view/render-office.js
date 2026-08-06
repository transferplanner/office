
import { characterDepth } from "./character-depth.js";
import { deliverableFileName } from "../domain/deliverable.js";

// 산출물은 접어 두고, 펼치면 내려받을 수 있게 한다.
// 파일 이름은 여기서 정해 두고, 내용은 화면에 있는 것을 그대로 저장한다.
function renderDeliverable(text, nameParts) {
  if (!text) return "";
  return `
    <details class="workday-deliverable">
      <summary>산출물</summary>
      <pre>${escapeHtml(text)}</pre>
      <button class="secondary-button compact" data-action="download-deliverable" data-filename="${escapeHtml(deliverableFileName(nameParts, text))}">내려받기</button>
    </details>
  `;
}

const stanceLabels = {
  propose: "제안",
  oppose: "반대",
  conditional: "조건부 찬성",
  decision: "결정",
};

const sceneLabels = {
  office: ["회사 현황", "오늘의 회사 활동을 확인합니다."],
  organization: ["조직도", "기본 소속과 프로젝트 팀을 한눈에 관리합니다."],
  meeting: ["회의실", "AI 직원들의 주장과 반박을 확인합니다."],
  connections: ["외부 연결", "API 키로 AI 두뇌와 외부 사이트를 연결합니다."],
  repository: ["팀 저장소", "프로젝트 팀이 함께 쓰는 코드, 이미지, 문서를 보관합니다."],
  briefing: ["일일 보고", "팀장이 정해진 시각에 회고하고 오늘 계획을 세웁니다."],
  archive: ["회의록 기록함", "모든 팀의 회의를 모아 두고 나중에 찾아봅니다."],
  workday: ["업무 진행", "승인한 계획대로 직원들이 스스로 일하고 회의합니다."],
  directives: ["사장실", "지시를 내리고, 직원이 막혀서 올린 질문에 답합니다."],
  management: ["직원 관리", "직원별 토큰 사용량과 능률을 확인하고 인사를 결정합니다."],
  company: ["회사 소개", "회사가 무엇을 파는지 적어 두면 모든 직원이 그것을 알고 일합니다."],
};

const fileKindLabels = {
  image: "이미지",
  text: "문서·코드",
  other: "파일",
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// 왼쪽 위 회사 이름과 로고. 회사 소개 화면에서 바꾼 값을 그대로 쓴다.
function renderBrand(brand) {
  // 크기를 태그에 직접 적는다. 스타일 파일이 옛날 것으로 남아 있어도 칸을 넘지 않는다.
  const mark = brand.logo
    ? `<span class="brand-mark has-logo" style="background:transparent;border-color:transparent;box-shadow:none;overflow:hidden;"><img src="${escapeHtml(brand.logo)}" alt="" width="34" height="34" style="display:block;width:34px;height:34px;object-fit:contain;"></span>`
    : `<span class="brand-mark">${escapeHtml(brand.mark)}</span>`;
  return `
    <div class="brand">
      ${mark}
      <div><strong>${escapeHtml(brand.name)}</strong><small>${escapeHtml(brand.tagline)}</small></div>
    </div>
  `;
}

function renderNavigation(activeScene, badges = {}) {
  const items = [
    ["office", "회사 현황", "01"],
    ["organization", "조직도", "02"],
    ["meeting", "회의실", "03"],
    ["connections", "외부 연결", "04"],
    ["repository", "팀 저장소", "05"],
    ["briefing", "일일 보고", "06"],
    ["archive", "회의록 기록함", "07"],
    ["workday", "업무 진행", "08"],
    ["directives", "사장실", "09"],
    ["management", "직원 관리", "10"],
    ["company", "회사 소개", "11"],
  ];

  return items.map(([id, label, index]) => `
    <button class="nav-item ${activeScene === id ? "is-active" : ""}" data-action="scene" data-scene="${id}" ${activeScene === id ? 'aria-current="page"' : ""}>
      <span class="nav-index">${index}</span>
      <span>${label}</span>
      ${badges[id] ? `<span class="nav-badge" aria-label="답변 대기 ${badges[id]}건">${badges[id]}</span>` : ""}
    </button>
  `).join("");
}

function renderMetrics(metrics) {
  return metrics.map((metric) => `
    <article class="metric">
      <span class="metric-label">${escapeHtml(metric.label)}</span>
      <strong>${escapeHtml(metric.value)}</strong>
      <small>${escapeHtml(metric.detail)}</small>
    </article>
  `).join("");
}

function renderCharacterBody(character) {
  const standing = `<img class="character-standing" src="${escapeHtml(character.sprite)}" alt="" draggable="false" />`;
  // 자리에 앉아 있을 때 쓰는 그림. 걷기 시작하면 걷는 띠로 바뀝니다.
  const sitting = character.sitSprite
    ? `<img class="character-sitting" src="${escapeHtml(character.sitSprite)}" alt="" draggable="false" />`
    : "";

  if (!character.walkSprite) {
    return `<span class="character-body">${standing}${sitting}</span>`;
  }

  const sheet = character.walkSprite;
  return `
    <span class="character-body">
      ${standing}
      ${sitting}
      <span
        class="character-walk"
        style="--walk-src: url('${escapeHtml(sheet.src)}'); --walk-frames: ${sheet.frames}; --walk-aspect: ${(sheet.frameWidth / sheet.frameHeight).toFixed(4)};"
      ></span>
    </span>
  `;
}

// 빈 방 위에 순서대로 덮는 그림들. 배열 순서가 곧 쌓는 순서입니다.
// 캐릭터에는 z-index가 붙어 있어서, 앞에 놓을 그림은 따로 표시해 위로 올립니다.
function renderSceneLayers(layers, { inFront = false } = {}) {
  const front = inFront ? " is-front" : "";
  return (layers ?? []).map((src) => `
    <img class="office-layer${front}" src="${escapeHtml(src)}" alt="" draggable="false" />
  `).join("");
}

function renderCharacters(characters) {
  // 아직 그림이 없는 사람은 무대에 그리지 않는다. 조직도에는 그대로 남는다.
  return characters.filter(({ staged }) => staged).map((character, index) => `
    <button
      class="office-character ${character.sitSprite ? "is-sitting" : ""} ${character.selected ? "is-selected" : ""}"
      style="--x: ${character.position.x}%; --y: ${character.position.y}%; --accent: ${character.accent}; --bob-delay: ${(index % 5) * 0.55}s; z-index: ${characterDepth(character.position.y, character.inFront)};"
      data-action="employee"
      data-front="${character.inFront ? "true" : "false"}"
      data-employee-id="${character.id}"
      data-invoker-key="office-${character.id}"
      aria-label="${escapeHtml(character.name)}, ${escapeHtml(character.role)}"
    >
      <span class="character-status"></span>
      ${renderCharacterBody(character)}
      <span class="character-name">${escapeHtml(character.name)}</span>
      <span class="character-bubble">${escapeHtml(character.status)}</span>
    </button>
  `).join("");
}

function renderOfficeScene(viewModel) {
  return `
    <section class="office-stage" aria-label="AI 직원 사무실">
      <img class="office-background" src="${viewModel.scene.background}" alt="회의실, 업무 공간, 탕비실이 있는 세련된 사무실" />
      ${renderSceneLayers(viewModel.scene.layers)}
      <div class="office-characters">${renderCharacters(viewModel.scene.characters)}</div>
      ${renderSceneLayers(viewModel.scene.frontLayers, { inFront: true })}
      <div class="stage-caption">
        <span class="live-dot"></span>
        ${viewModel.scene.teamFilter
          ? `${escapeHtml(viewModel.scene.teamFilter.name)} 인원만 표시 중
             <button class="caption-clear" data-action="clear-team-filter">전체 보기</button>`
          : "실시간 근무 현황"}
      </div>
    </section>
  `;
}

function renderDepartmentOptions(departments, selectedId) {
  const placeholder = selectedId === null ? '<option value="" selected disabled>부서 선택</option>' : "";
  return placeholder + departments.map((department) => `
    <option value="${escapeHtml(department.id)}" ${department.id === selectedId ? "selected" : ""}>${escapeHtml(department.name)}</option>
  `).join("");
}

function renderOrganizationMember(member, viewModel, { movable, subTeamPicker = null }) {
  return `
    <article class="org-person">
      <button
        class="org-person-profile"
        data-action="employee"
        data-employee-id="${escapeHtml(member.id)}"
        data-invoker-key="organization-${escapeHtml(member.id)}"
        aria-label="${escapeHtml(member.name)} 직원 정보"
      >
        <img src="${escapeHtml(member.sprite)}" alt="" />
        <span><strong>${escapeHtml(member.name)}</strong><small>${escapeHtml(member.role)}</small></span>
      </button>
      ${movable ? `
        <div class="org-person-actions">
          <label class="department-move">
            <span class="sr-only">${escapeHtml(member.name)} 부서 이동</span>
            <select data-action="move-department" data-employee-id="${escapeHtml(member.id)}" aria-label="${escapeHtml(member.name)} 부서 이동">
              ${renderDepartmentOptions(viewModel.organization.departments, member.departmentId)}
            </select>
          </label>
          <button class="duplicate-employee" data-action="duplicate-employee" data-employee-id="${escapeHtml(member.id)}" aria-label="${escapeHtml(member.name)} 복제">복제</button>
        </div>
      ` : `
        <span class="project-role">${escapeHtml(member.projectRole)}</span>
        ${subTeamPicker ?? ""}
      `}
    </article>
  `;
}

function renderTeamHeading(group) {
  if (group.editing) {
    return `
      <div class="team-rename-form">
        <input
          class="team-name-input"
          type="text"
          value="${escapeHtml(group.name)}"
          maxlength="30"
          data-team-id="${escapeHtml(group.id)}"
          aria-label="${escapeHtml(group.name)} 팀 이름 입력"
        />
        <button class="primary-button compact" data-action="save-team-name" data-team-id="${escapeHtml(group.id)}">저장</button>
        <button class="secondary-button compact" data-action="cancel-team-name" data-team-id="${escapeHtml(group.id)}">취소</button>
      </div>
      <p>${escapeHtml(group.description)}</p>
    `;
  }

  if (group.renamable) {
    return `
      <div class="org-team-heading">
        <h3>${escapeHtml(group.name)}${group.viewing ? '<span class="team-viewing">보는 중</span>' : ""}</h3>
        <p>${escapeHtml(group.description)}</p>
        <button
          class="org-team-open"
          data-action="view-project-team"
          data-team-id="${escapeHtml(group.id)}"
          aria-label="${escapeHtml(group.name)} 팀 인원 보기"
        >팀 인원 보기</button>
      </div>
    `;
  }

  return `<div><h3>${escapeHtml(group.name)}</h3><p>${escapeHtml(group.description)}</p></div>`;
}

const projectStatusOptions = ["준비 중", "진행 중", "검토", "완료", "취소"];

function renderProjectStatusOptions(selectedStatus) {
  return projectStatusOptions.map((status) => `
    <option value="${status}" ${status === selectedStatus ? "selected" : ""}>${status}</option>
  `).join("");
}

function renderMemberChecks(employees, selectedIds = []) {
  const selected = new Set(selectedIds);
  return employees.map((employee) => `
    <label class="organization-member-check">
      <input type="checkbox" name="memberIds" value="${escapeHtml(employee.id)}" ${selected.has(employee.id) ? "checked" : ""} />
      <span>${escapeHtml(employee.name)} <small>${escapeHtml(employee.role)}</small></span>
    </label>
  `).join("");
}

function renderDepartmentFields(department = {}) {
  return `
    <label>부서 이름<input name="name" maxlength="30" value="${escapeHtml(department.name ?? "")}" aria-label="부서 이름" required /></label>
    <label>부서 설명<input name="description" maxlength="120" value="${escapeHtml(department.description ?? "")}" aria-label="부서 설명" required /></label>
    <label>대표 색상<input name="accent" type="color" value="${escapeHtml(department.accent ?? "#b78549")}" aria-label="부서 대표 색상" /></label>
  `;
}

function renderProjectFields(team, employees) {
  return `
    <label>팀 이름<input name="name" maxlength="30" value="${escapeHtml(team?.name ?? "")}" aria-label="프로젝트 팀 이름" required /></label>
    <label>팀 설명<input name="description" maxlength="120" value="${escapeHtml(team?.description ?? "")}" aria-label="프로젝트 팀 설명" required /></label>
    <label>팀 상태<select name="status" aria-label="프로젝트 팀 상태">${renderProjectStatusOptions(team?.status ?? "준비 중")}</select></label>
    <fieldset class="organization-member-grid">
      <legend>참여 직원</legend>
      ${renderMemberChecks(employees, team?.memberIds)}
    </fieldset>
  `;
}

function renderOrganizationCreateForm(viewModel) {
  if (viewModel.organization.mode === "functional") {
    return `
      <form class="organization-manage-form organization-create-form" data-form="add-department">
        <h3>새 부서 추가</h3>
        <div class="organization-form-fields">${renderDepartmentFields()}</div>
        <button type="submit" class="primary-button compact" data-action="add-department">부서 추가</button>
      </form>
    `;
  }
  return `
    <form class="organization-manage-form organization-create-form" data-form="add-project-team">
      <h3>새 프로젝트 팀 추가</h3>
      <div class="organization-form-fields">${renderProjectFields(null, viewModel.organization.availableEmployees)}</div>
      <button type="submit" class="primary-button compact" data-action="add-project-team">프로젝트 팀 추가</button>
    </form>
  `;
}

function renderOrganizationEditControls(group, viewModel) {
  if (!group.editable) return "";
  const isDepartment = viewModel.organization.mode === "functional";
  const idAttribute = isDepartment
    ? `data-department-id="${escapeHtml(group.id)}"`
    : `data-team-id="${escapeHtml(group.id)}"`;
  const updateAction = isDepartment ? "update-department" : "update-project-team";
  const deleteAction = isDepartment ? "delete-department" : "delete-project-team";
  const summaryKey = `${isDepartment ? "department" : "project"}-${group.id}`;
  const label = isDepartment ? `${group.name} 부서` : `${group.name} 프로젝트 팀`;
  const fields = isDepartment
    ? renderDepartmentFields(group)
    : renderProjectFields(group, viewModel.organization.availableEmployees);
  return `
    <details class="organization-edit-panel">
      <summary data-organization-summary="${escapeHtml(summaryKey)}">${escapeHtml(label)} 수정</summary>
      <form class="organization-manage-form" ${idAttribute}>
        <div class="organization-form-fields">${fields}</div>
        <div class="organization-form-actions">
          <button type="submit" class="primary-button compact" data-action="${updateAction}" ${idAttribute} aria-label="${escapeHtml(label)} 수정 저장">수정 저장</button>
          <button type="button" class="secondary-button compact danger" data-action="${deleteAction}" ${idAttribute} aria-label="${escapeHtml(label)} 삭제">삭제</button>
        </div>
      </form>
    </details>
  `;
}

function renderSubTeamPicker(group, member) {
  const current = group.subTeamOptions.find((option) => (
    findMemberOwner(group.subTeams, member.id) === option.id
  ));
  return `
    <label class="sub-team-move">
      <span class="sr-only">${escapeHtml(member.name)} 세부 팀 이동</span>
      <select data-action="assign-sub-team" data-team-id="${escapeHtml(group.id)}" data-employee-id="${escapeHtml(member.id)}" aria-label="${escapeHtml(member.name)} 세부 팀 이동">
        <option value="" ${current ? "" : "selected"}>팀 직속</option>
        ${group.subTeamOptions.map((option) => `
          <option value="${escapeHtml(option.id)}" ${option.id === current?.id ? "selected" : ""}>${escapeHtml(option.label)}</option>
        `).join("")}
      </select>
    </label>
  `;
}

function findMemberOwner(nodes, memberId) {
  for (const node of nodes) {
    if (node.members.some(({ id }) => id === memberId)) return node.id;
    const found = findMemberOwner(node.children, memberId);
    if (found) return found;
  }
  return null;
}

function renderLeaderPicker(group, node, members) {
  const key = node?.id ?? group.id;
  const leaderId = node ? node.leaderId : group.leaderId;
  if (members.length === 0) return "";
  const title = node ? node.leaderTitle : group.leaderTitle;
  const superior = node && node.superiorName
    ? `<small class="leader-superior">상급자 ${escapeHtml(node.superiorName)} ${escapeHtml(node.superiorTitle)}</small>`
    : "";
  return `
    <label class="leader-picker">
      <span>${escapeHtml(title)}</span>
      <select
        data-action="set-team-leader"
        data-team-id="${escapeHtml(group.id)}"
        ${node ? `data-sub-team-id="${escapeHtml(node.id)}"` : ""}
        data-leader-key="${escapeHtml(key)}"
        aria-label="팀장 선출"
      >
        <option value="" ${leaderId ? "" : "selected"}>미선출</option>
        ${members.map((member) => `
          <option value="${escapeHtml(member.id)}" ${member.id === leaderId ? "selected" : ""}>${escapeHtml(member.name)}</option>
        `).join("")}
      </select>
      ${superior}
    </label>
  `;
}

function renderTreeMembers(group, members) {
  if (members.length === 0) {
    return '<p class="tree-empty">배치된 직원이 없습니다.</p>';
  }
  return `
    <div class="tree-members">
      ${members.map((member) => `
        <div class="tree-member">
          <button
            class="tree-member-profile"
            data-action="employee"
            data-employee-id="${escapeHtml(member.id)}"
            data-invoker-key="tree-${escapeHtml(member.id)}"
            aria-label="${escapeHtml(member.name)} 직원 정보"
          >
            <img src="${escapeHtml(member.sprite)}" alt="" />
            <span>${escapeHtml(member.name)}${member.isLeader ? `<em class="leader-badge">${escapeHtml(member.leaderTitle)}</em>` : ""}</span>
          </button>
          ${renderSubTeamPicker(group, member)}
        </div>
      `).join("")}
    </div>
  `;
}

function renderAddChildForm(group, parentId, label) {
  const parentKey = parentId ?? group.id;
  return `
    <div class="sub-team-add">
      <input
        class="sub-team-add-input"
        type="text"
        maxlength="30"
        placeholder="${escapeHtml(label)}"
        data-team-id="${escapeHtml(group.id)}"
        data-parent-key="${escapeHtml(parentKey)}"
        aria-label="${escapeHtml(label)}"
      />
      <button
        class="primary-button compact"
        data-action="add-sub-team"
        data-team-id="${escapeHtml(group.id)}"
        ${parentId ? `data-parent-id="${escapeHtml(parentId)}"` : ""}
        data-parent-key="${escapeHtml(parentKey)}"
      >가지 추가</button>
    </div>
  `;
}

function renderTreeNode(group, node) {
  const children = node.children.length > 0
    ? `<ul>${node.children.map((child) => renderTreeNode(group, child)).join("")}</ul>`
    : "";
  return `
    <li>
      <div class="tree-node">
        <header>
          <input
            class="sub-team-name-input"
            type="text"
            value="${escapeHtml(node.name)}"
            maxlength="30"
            data-sub-team-id="${escapeHtml(node.id)}"
            aria-label="${escapeHtml(node.name)} 이름"
          />
          <strong class="tree-count">${node.members.length}</strong>
        </header>
        <div class="tree-node-actions">
          <button class="secondary-button compact" data-action="view-project-team" data-team-id="${escapeHtml(group.id)}" data-sub-team-id="${escapeHtml(node.id)}">인원 보기</button>
          <button class="secondary-button compact" data-action="open-team-repository" data-team-id="${escapeHtml(group.id)}" data-sub-team-id="${escapeHtml(node.id)}">저장소</button>
          <button class="secondary-button compact" data-action="rename-sub-team" data-team-id="${escapeHtml(group.id)}" data-sub-team-id="${escapeHtml(node.id)}">이름 저장</button>
          <button class="secondary-button compact danger" data-action="delete-sub-team" data-team-id="${escapeHtml(group.id)}" data-sub-team-id="${escapeHtml(node.id)}">삭제</button>
        </div>
        ${renderLeaderPicker(group, node, node.members)}
        ${renderTreeMembers(group, node.members.map((m) => ({ ...m, isLeader: m.id === node.leaderId, leaderTitle: node.leaderTitle })))}
        ${renderAddChildForm(group, node.id, "하위 가지 이름")}
      </div>
      ${children}
    </li>
  `;
}

function renderProjectTeamNode(group, viewModel) {
  const children = group.subTeams.length > 0
    ? `<ul>${group.subTeams.map((node) => renderTreeNode(group, node)).join("")}</ul>`
    : "";
  return `
    <li>
      <div class="tree-node is-team ${group.viewing ? "is-viewing" : ""}" style="--department-accent:${escapeHtml(group.accent ?? "#b78549")}">
        <header>
          <button class="tree-team-name" data-action="view-project-team" data-team-id="${escapeHtml(group.id)}" title="회사 현황에서 이 팀 인원만 보기">
            ${escapeHtml(group.name)}${group.viewing ? '<span class="team-viewing">보는 중</span>' : ""}
          </button>
          <strong class="tree-count">${group.count}</strong>
        </header>
        <p class="tree-node-desc">${escapeHtml(group.description)}${group.leaderName ? ` · ${escapeHtml(group.leaderName)} ${escapeHtml(group.leaderTitle)}` : ""}</p>
        ${group.status ? `<span class="org-status">${escapeHtml(group.status)}</span>` : ""}
        <div class="tree-node-actions">
          <button class="secondary-button compact" data-action="open-team-repository" data-team-id="${escapeHtml(group.id)}">저장소</button>
        </div>
        ${renderOrganizationEditControls(group, viewModel)}
        ${renderLeaderPicker(group, null, group.members)}
        ${group.leaderChain.length > 0 ? `
          <ol class="leader-chain">
            ${group.leaderChain.map((entry) => `
              <li><strong>${escapeHtml(entry.employeeName)}</strong> ${escapeHtml(entry.title)}<small>${escapeHtml(entry.name)}</small></li>
            `).join("")}
          </ol>
        ` : ""}
        ${renderTreeMembers(group, group.unassignedMembers.map((m) => ({ ...m, isLeader: m.id === group.leaderId, leaderTitle: group.leaderTitle })))}
        ${renderAddChildForm(group, null, "세부 팀 이름")}
      </div>
      ${children}
    </li>
  `;
}

function renderProjectOrgChart(viewModel) {
  return `
    <div class="tree-scroll">
      <ul class="org-tree">
        <li>
          <div class="tree-node is-company">
            <header><h4>OFFICE</h4><strong class="tree-count">${viewModel.employeeCount}</strong></header>
            <p class="tree-node-desc">대표 직속 조직</p>
          </div>
          ${viewModel.organization.groups.length > 0
            ? `<ul>${viewModel.organization.groups.map((group) => renderProjectTeamNode(group, viewModel)).join("")}</ul>`
            : ""}
        </li>
      </ul>
    </div>
  `;
}

// 부서 카드 안: 지시 프롬프트 + 앱 연결 + 가동 + 보고 목록.
function renderDepartmentWork(group) {
  const work = group.work;
  if (!work) return "";

  return `
    <div class="dept-work">
      <label class="dept-work-label" for="dept-prompt-${escapeHtml(group.id)}">부서 지시 프롬프트</label>
      <textarea
        id="dept-prompt-${escapeHtml(group.id)}"
        class="department-prompt"
        data-department-id="${escapeHtml(group.id)}"
        rows="3"
        placeholder="이 부서가 해야 할 일을 적으세요. 가동을 누르면 부서원들이 이 지시대로 일합니다."
      >${escapeHtml(work.prompt)}</textarea>
      <label class="dept-work-label" for="dept-repo-${escapeHtml(group.id)}">코드를 올릴 GitHub 저장소</label>
      <input
        id="dept-repo-${escapeHtml(group.id)}"
        class="department-repo"
        type="text"
        data-department-id="${escapeHtml(group.id)}"
        value="${escapeHtml(work.repo)}"
        autocomplete="off"
        spellcheck="false"
        placeholder="소유자/이름 (예: myname/office). 비워 두면 코드를 올리지 않습니다"
      />
      <div class="dept-apps" role="group" aria-label="${escapeHtml(group.name)} 연결 앱">
        ${work.apps.map((app) => `
          <button
            class="dept-app ${app.selected ? "is-selected" : ""}"
            data-action="toggle-department-app"
            data-department-id="${escapeHtml(group.id)}"
            data-app-id="${escapeHtml(app.id)}"
            aria-pressed="${app.selected}"
          >${escapeHtml(app.label)}${app.selected && app.connected ? " ✓" : ""}</button>
        `).join("")}
      </div>
      <div class="dept-work-actions">
        <button class="primary-button compact" data-action="run-department" data-department-id="${escapeHtml(group.id)}" ${work.running ? "disabled" : ""}>
          ${work.running ? "가동 중..." : "가동"}
        </button>
        ${work.reportCount > 0 ? `<span class="dept-report-count">보고 ${work.reportCount}건</span>` : ""}
      </div>
      ${work.reports.length > 0 ? `
        <details class="dept-reports" ${work.running ? "open" : ""}>
          <summary>업무 보고</summary>
          <ol>
            ${work.reports.map((entry) => `
              <li>
                <strong>${escapeHtml(entry.employeeName)}</strong>
                <mark class="workday-status is-${escapeHtml(entry.status)}">${escapeHtml(entry.statusLabel)}</mark>
                <small>${escapeHtml(entry.dateLabel)}</small>
                ${renderDeliverable(entry.deliverable, [entry.employeeName, group.name])}
                <p>${escapeHtml(entry.note)}</p>
              </li>
            `).join("")}
          </ol>
        </details>
      ` : ""}
    </div>
  `;
}

function renderOrganizationGroup(group, viewModel) {
  const movable = viewModel.organization.mode === "functional";
  const members = group.members.length > 0
    ? group.members.map((member) => renderOrganizationMember(member, viewModel, {
      movable,
      subTeamPicker: null,
    })).join("")
    : '<p class="org-empty">배치된 직원이 없습니다.</p>';

  return `
    <article class="org-group ${group.id === "unassigned" ? "is-unassigned" : ""} ${group.viewing ? "is-viewing" : ""}" style="--department-accent:${escapeHtml(group.accent ?? "#b78549")}">
      <header>
        <span class="org-node-mark"></span>
        ${renderTeamHeading(group)}
        <strong class="org-count">${group.count}</strong>
      </header>
      ${group.renamable && !group.editing ? `
        <div class="team-card-actions">
          <button class="team-rename" data-action="open-team-repository" data-team-id="${escapeHtml(group.id)}">저장소</button>
        </div>
      ` : ""}
      ${renderOrganizationEditControls(group, viewModel)}
      ${group.status ? `<span class="org-status">${escapeHtml(group.status)}</span>` : ""}
      ${renderDepartmentWork(group)}
      <div class="org-members">${members}</div>
    </article>
  `;
}

// 묶음 하나: 눌러서 걸러 보고, 옆의 담기 버튼으로 통째로 넣는다.
function renderTaskforceFilterRow(label, filters, draftFilter) {
  if (filters.length === 0) return "";

  return `
    <div class="taskforce-filter-row">
      <span class="taskforce-filter-label">${escapeHtml(label)}</span>
      ${filters.map((filter) => `
        <span class="taskforce-filter ${filter.active ? "is-active" : ""}">
          <button
            type="button"
            data-action="filter-taskforce-picker"
            data-group-kind="${escapeHtml(filter.kind)}"
            data-group-id="${escapeHtml(filter.id)}"
            data-group-key="${escapeHtml(filter.key)}"
            aria-pressed="${filter.active}"
          >${escapeHtml(filter.name)} ${filter.pickedCount > 0 ? `${filter.pickedCount}/${filter.count}` : filter.count}</button>
          <button
            type="button"
            class="taskforce-filter-add"
            data-action="pick-taskforce-group"
            data-group-kind="${escapeHtml(filter.kind)}"
            data-group-id="${escapeHtml(filter.id)}"
            data-group-key="${escapeHtml(filter.key)}"
            aria-label="${escapeHtml(filter.name)} ${filter.allPicked ? "전원 빼기" : "전원 담기"}"
            title="${escapeHtml(filter.name)} ${filter.allPicked ? "전원 빼기" : "전원 담기"}"
          >${filter.allPicked ? "−" : "+"}</button>
        </span>
      `).join("")}
    </div>
  `;
}

function renderTaskforceFilters(taskforces) {
  return `
    <div class="taskforce-filters">
      <button
        type="button"
        class="taskforce-filter-all ${taskforces.draftFilter ? "" : "is-active"}"
        data-action="filter-taskforce-picker"
        data-group-key=""
        aria-pressed="${!taskforces.draftFilter}"
      >전체 ${taskforces.totalCount}</button>
      ${renderTaskforceFilterRow("부서", taskforces.departmentFilters, taskforces.draftFilter)}
      ${renderTaskforceFilterRow("프로젝트", taskforces.teamFilters, taskforces.draftFilter)}
    </div>
  `;
}

// 부서를 가로질러 사람을 묶는 합동 작업반.
function renderTaskforceCard(entry) {
  return `
    <article class="taskforce-card ${entry.running ? "is-running" : ""}">
      <header class="taskforce-head">
        <div>
          <h4>${escapeHtml(entry.name)}</h4>
          <p class="taskforce-meta">${entry.departments.map(escapeHtml).join(" · ")} · ${entry.members.length}명 · ${entry.doneCount}/${entry.members.length} 관점 제출${entry.meetingCount > 0 ? ` · 회의 ${entry.meetingCount}회` : ""}</p>
        </div>
        <button class="secondary-button compact danger" data-action="delete-taskforce" data-taskforce-id="${escapeHtml(entry.id)}">해체</button>
      </header>
      <ul class="taskforce-members">
        ${entry.members.map((member) => `
          <li class="${member.reported ? "is-done" : ""}">
            <strong>${escapeHtml(member.name)}</strong>
            <small>${escapeHtml(member.department)}</small>
          </li>
        `).join("")}
      </ul>
      <textarea
        class="taskforce-instruction"
        data-taskforce-id="${escapeHtml(entry.id)}"
        rows="3"
        placeholder="이 작업반이 풀 문제를 적으세요. 각자 자기 자리에서 답합니다."
      >${escapeHtml(entry.instruction)}</textarea>
      <div class="taskforce-actions">
        <button class="primary-button compact" data-action="run-taskforce" data-taskforce-id="${escapeHtml(entry.id)}" ${entry.running ? "disabled" : ""}>
          ${entry.running ? "일하는 중..." : "가동"}
        </button>
        <button class="secondary-button compact" data-action="meet-taskforce" data-taskforce-id="${escapeHtml(entry.id)}" ${entry.ready ? "" : "disabled"}>
          ${entry.ready ? "회의 열기" : "관점 모으는 중"}
        </button>
      </div>
      ${entry.reports.length === 0 ? "" : `
        <details class="taskforce-reports">
          <summary>제출된 관점 ${entry.reports.length}건</summary>
          ${entry.reports.map((report) => `
            <article class="taskforce-report">
              <header><strong>${escapeHtml(report.employeeName)}</strong><small>${escapeHtml(report.dateLabel)}</small></header>
              ${report.viewpoint ? `<p class="taskforce-viewpoint">${escapeHtml(report.viewpoint)}</p>` : ""}
              ${renderDeliverable(report.deliverable, [report.employeeName, entry.name])}
              ${report.note ? `<p class="workday-note">${escapeHtml(report.note)}</p>` : ""}
            </article>
          `).join("")}
        </details>
      `}
    </article>
  `;
}

function renderTaskforceSection(taskforces) {
  return `
    <section class="taskforce-board" aria-label="합동 작업반">
      <h3>합동 작업반</h3>
      <p class="repo-hint">부서를 가로질러 사람을 묶습니다. 고른 사람만 일하고, 회의도 이 사람들끼리만 합니다.</p>
      ${taskforces.error ? `<p class="organization-error" role="alert">${escapeHtml(taskforces.error)}</p>` : ""}
      <form class="taskforce-form" data-form="create-taskforce">
        <input type="text" name="name" class="taskforce-name" placeholder="작업반 이름 (예: 판매 부진 원인 규명)" aria-label="작업반 이름" />
        ${renderTaskforceFilters(taskforces)}
        <div class="taskforce-picker" role="group" aria-label="작업반에 넣을 직원">
          ${taskforces.candidates.length === 0
            ? '<p class="repo-note">이 묶음에 인원이 없습니다.</p>'
            : taskforces.candidates.map((person) => `
              <button
                type="button"
                class="taskforce-chip ${person.picked ? "is-picked" : ""}"
                data-action="toggle-taskforce-member"
                data-employee-id="${escapeHtml(person.id)}"
                aria-pressed="${person.picked}"
              >${escapeHtml(person.name)}<small>${escapeHtml(person.department)}</small></button>
            `).join("")}
        </div>
        <button class="primary-button compact" type="submit" data-action="create-taskforce">작업반 만들기 (${taskforces.draftMemberIds.length}명 선택)</button>
      </form>
      ${taskforces.entries.length === 0
        ? '<p class="repo-note">아직 작업반이 없습니다. 사람을 골라 묶으면 여기에 생깁니다.</p>'
        : `<div class="taskforce-list">${taskforces.entries.map(renderTaskforceCard).join("")}</div>`}
    </section>
  `;
}

function renderOrganizationScene(viewModel) {
  return `
    <section class="organization-board" aria-label="회사 조직도">
      <header class="organization-head">
        <div class="company-node"><span class="company-monogram">O</span><div><span class="eyebrow">AI COMPANY</span><h2>OFFICE</h2><p>대표 직속 조직</p></div></div>
        <div class="organization-switch" aria-label="조직도 보기 전환">
          <button class="${viewModel.organizationMode === "functional" ? "is-active" : ""}" data-action="organization" data-mode="functional" aria-pressed="${viewModel.organizationMode === "functional"}">기능 조직</button>
          <button class="${viewModel.organizationMode === "project" ? "is-active" : ""}" data-action="organization" data-mode="project" aria-pressed="${viewModel.organizationMode === "project"}">프로젝트 팀</button>
        </div>
      </header>
      ${viewModel.organization.error ? `<p class="organization-error" role="alert">${escapeHtml(viewModel.organization.error)}</p>` : ""}
      ${viewModel.organization.workError ? `<p class="organization-error" role="alert">${escapeHtml(viewModel.organization.workError)}</p>` : ""}
      ${renderOrganizationCreateForm(viewModel)}
      ${viewModel.organization.mode === "project"
        ? renderProjectOrgChart(viewModel)
        : `<div class="organization-list mode-${viewModel.organization.mode}">
            ${viewModel.organization.groups.map((group) => renderOrganizationGroup(group, viewModel)).join("")}
          </div>`}
      ${renderTaskforceSection(viewModel.taskforces)}
    </section>
  `;
}

function renderMeetingUnitPicker(meeting) {
  if (meeting.units.length <= 1) {
    return '<p class="meeting-unit-note">프로젝트 팀에 세부 팀을 만들면 그 팀만 모아 회의할 수 있습니다.</p>';
  }
  return `
    <label class="meeting-unit">
      <span>참석 인원</span>
      <select class="meeting-unit-select" aria-label="회의 참석 인원 선택">
        ${meeting.units.map((unit) => `
          <option value="${escapeHtml(unit.value)}" ${unit.value === meeting.activeUnit ? "selected" : ""}>${escapeHtml(unit.label)}</option>
        `).join("")}
      </select>
    </label>
  `;
}

function renderMeetingSchedule(schedule) {
  const body = schedule.at
    ? `
      <p class="schedule-status">회의 예약됨 · ${escapeHtml(schedule.label)} (${escapeHtml(schedule.remainingLabel)})</p>
      <button class="secondary-button" data-action="cancel-meeting-schedule">예약 취소</button>
    `
    : `
      <label class="schedule-form">
        <span>회의 예약</span>
        <input type="datetime-local" class="schedule-input" aria-label="회의 예약 시간" />
        <button class="secondary-button" data-action="schedule-meeting">예약</button>
      </label>
    `;
  return `
    <div class="schedule-box">
      ${body}
      ${schedule.error ? `<p class="schedule-error" role="alert">${escapeHtml(schedule.error)}</p>` : ""}
    </div>
  `;
}

function renderMinutesBox(minutes) {
  if (!minutes.available) {
    return '<div class="minutes-box"><p class="minutes-note">회의록을 이메일로 보내려면 Google 로그인이 필요합니다.</p></div>';
  }

  const sending = minutes.status === "sending";
  return `
    <div class="minutes-box">
      <label class="minutes-form">
        <span>회의록 메일</span>
        <input type="email" class="minutes-to" value="${escapeHtml(minutes.defaultTo)}" placeholder="받는 사람 이메일" ${sending ? "disabled" : ""} />
        <button class="primary-button" data-action="send-minutes" ${sending ? "disabled" : ""}>${sending ? "보내는 중" : "회의록 보내기"}</button>
      </label>
      ${minutes.status === "sent" ? '<p class="minutes-note is-success">회의록을 보냈습니다.</p>' : ""}
      ${minutes.error ? `<p class="schedule-error" role="alert">${escapeHtml(minutes.error)}</p>` : ""}
    </div>
  `;
}

function renderMeetingTurns(viewModel) {
  if (viewModel.meeting.status === "idle") {
    return `
      <div class="meeting-empty">
        <span class="empty-table"></span>
        <h3>회의를 시작할 준비가 됐습니다</h3>
        <p>안건을 공유하면 AI 직원들이 각자의 관점으로 제안하고 반박합니다.</p>
        ${renderMeetingUnitPicker(viewModel.meeting)}
        <button class="primary-button" data-action="start-meeting">회의 시작</button>
        ${renderMeetingSchedule(viewModel.meeting.schedule)}
      </div>
    `;
  }

  const employeeMap = new Map(viewModel.meeting.speakers.map((speaker) => [speaker.id, speaker]));
  const turns = viewModel.meeting.turns.map((turn, index) => {
    const speaker = employeeMap.get(turn.speakerId);
    const body = turn.pending
      ? '<p class="turn-typing" aria-label="발언 작성 중"><span></span><span></span><span></span></p>'
      : `<p>${escapeHtml(turn.content)}</p>`;
    return `
      <article class="meeting-turn stance-${turn.stance} ${index === viewModel.meeting.turns.length - 1 ? "is-current" : ""}">
        <div class="turn-avatar"><img src="${speaker.sprite}" alt="" /></div>
        <div class="turn-content">
          <header><strong>${escapeHtml(speaker.name)}</strong><span>${escapeHtml(speaker.role)}</span>${turn.live ? '<em class="turn-live">실시간</em>' : ""}<mark>${stanceLabels[turn.stance]}</mark></header>
          ${body}
        </div>
      </article>
    `;
  }).join("");

  return `
    <div class="meeting-layout">
      <aside class="meeting-agenda">
        <span class="eyebrow">현재 안건</span>
        <h3>${escapeHtml(viewModel.meeting.title)}</h3>
        <p>${escapeHtml(viewModel.meeting.agenda)}</p>
        <dl><div><dt>단계</dt><dd>${escapeHtml(viewModel.meeting.phase)}</dd></div><div><dt>참석자</dt><dd>4명</dd></div></dl>
      </aside>
      <div class="meeting-thread" aria-live="polite">${turns}</div>
    </div>
    <footer class="meeting-controls">
      <span>${viewModel.meeting.status === "completed" ? "회의가 종료됐습니다." : "다음 직원의 의견을 요청할 수 있습니다."}</span>
      ${viewModel.meeting.status === "running" ? '<button class="primary-button" data-action="advance-meeting">다음 발언</button>' : '<button class="secondary-button" data-action="restart-meeting">다시 회의하기</button>'}
    </footer>
    ${viewModel.meeting.status === "completed" ? renderMinutesBox(viewModel.meeting.minutes) : ""}
  `;
}

function renderMeetingScene(viewModel) {
  return `<section class="meeting-room">${renderMeetingTurns(viewModel)}</section>`;
}

function renderConnectionDetail(card) {
  if (card.status === "failed" && card.error) {
    return `<p class="connection-error" role="alert">${escapeHtml(card.error)}</p>`;
  }
  if (card.status !== "connected") return "";

  if ((card.id === "github" || card.id === "gitlab") && card.detail) {
    const repos = (card.detail.repos ?? []).map((name) => `<li>${escapeHtml(name)}</li>`).join("");
    const listLabel = card.id === "github" ? "최근 리포지토리" : "최근 프로젝트";
    return `
      <div class="connection-detail">
        <p>@${escapeHtml(card.detail.account ?? "")} 계정과 연결됐습니다.</p>
        ${repos ? `<span class="detail-caption">${listLabel}</span><ul class="repo-list">${repos}</ul>` : ""}
      </div>
    `;
  }
  if (card.id === "figma" && card.detail) {
    return `<div class="connection-detail"><p>${escapeHtml(card.detail.account ?? "")} 계정과 연결됐습니다.</p></div>`;
  }
  if (card.id === "vscode" && card.detail) {
    return `
      <div class="connection-detail">
        <p>${escapeHtml(card.detail.path ?? "")} 폴더가 등록됐습니다.</p>
        <a class="secondary-button compact" href="vscode://file${escapeHtml(card.detail.path ?? "")}">VSCode로 열기</a>
      </div>
    `;
  }
  if (card.id === "canva" && card.detail) {
    return `<div class="connection-detail"><p>${escapeHtml(card.detail.account ?? "")} 계정과 연결됐습니다.</p></div>`;
  }
  if (card.detail?.modelCount) {
    return `<div class="connection-detail"><p>모델 ${card.detail.modelCount}개를 사용할 수 있습니다.</p></div>`;
  }
  return "";
}

function renderConnectionCard(card) {
  const verifying = card.status === "verifying";
  const employees = card.assignedEmployees.length > 0
    ? `<p class="connection-employees">담당 직원 · ${card.assignedEmployees.map(escapeHtml).join(", ")}</p>`
    : "";
  let form;
  if (card.status === "connected") {
    form = `<button class="secondary-button" data-action="disconnect-provider" data-provider="${card.id}">연결 해제</button>`;
  } else if (card.connect === "server") {
    form = card.serverReady
      ? `<button class="primary-button" data-action="connect-server-provider" data-provider="${card.id}" ${verifying ? "disabled" : ""}>${verifying ? "확인 중" : "연결"}</button>`
      : '<p class="connection-hint">이 채널의 열쇠는 서버에 있습니다. 배포본(office-9a4d4.web.app)에서 연결해 주세요.</p>';
  } else if (card.connect === "oauth") {
    form = card.oauthReady
      ? `<button class="primary-button" data-action="canva-oauth" ${verifying ? "disabled" : ""}>${verifying ? "연결 중" : "Canva 계정 연결"}</button>`
      : '<p class="connection-hint">integrations-config.example.js를 복사해 integrations-config.local.js에 Client ID를 채우면 연결할 수 있습니다.</p>';
  } else {
    form = `
      <div class="connection-form">
        <input
          type="${card.inputType ?? "password"}"
          placeholder="${escapeHtml(card.placeholder)}"
          autocomplete="off"
          spellcheck="false"
          aria-label="${escapeHtml(card.label)} ${card.connect === "path" ? "경로" : "키"} 입력"
          ${verifying ? "disabled" : ""}
        />
        <button class="primary-button" data-action="connect-provider" data-provider="${card.id}" ${verifying ? "disabled" : ""}>${verifying ? "확인 중" : "연결"}</button>
      </div>
    `;
  }

  return `
    <article class="connection-card status-${card.status}" data-provider="${card.id}">
      <header>
        <strong>${escapeHtml(card.label)}</strong>
        <span class="connection-badge">${escapeHtml(card.statusLabel)}</span>
      </header>
      <p class="connection-description">${escapeHtml(card.description)}</p>
      ${employees}
      ${renderConnectionDetail(card)}
      ${form}
    </article>
  `;
}

function renderConnectionsScene(viewModel) {
  return `
    <section class="connections-board" aria-label="외부 연결 관리">
      <p class="connections-note">키는 이 브라우저의 저장 공간에만 보관되며, 해당 제공자 API 호출에만 사용됩니다.</p>
      <div class="connection-grid">${viewModel.connections.map(renderConnectionCard).join("")}</div>
    </section>
  `;
}

function renderRepositoryFile(file, { readOnly = false } = {}) {
  const preview = file.kind === "image"
    ? `<img class="file-thumb" src="${escapeHtml(file.downloadUrl)}" alt="" loading="lazy" />`
    : `<span class="file-icon kind-${file.kind}" aria-hidden="true">${file.kind === "text" ? "TXT" : "BIN"}</span>`;

  return `
    <article class="repo-file">
      ${preview}
      <div class="file-meta">
        <strong>${escapeHtml(file.baseName ?? file.name)}</strong>
        <small>${file.inheritedFrom ? `${escapeHtml(file.inheritedFrom)} · ` : ""}${fileKindLabels[file.kind]} · ${escapeHtml(file.sizeLabel)}${file.uploadedBy ? ` · ${escapeHtml(file.uploadedBy)}` : ""} · ${escapeHtml(file.dateLabel)}</small>
      </div>
      <div class="file-actions">
        ${file.kind === "text" ? `<button class="secondary-button compact" data-action="view-file" data-path="${escapeHtml(file.path)}">내용 보기</button>` : ""}
        <a class="secondary-button compact" href="${escapeHtml(file.downloadUrl)}" target="_blank" rel="noopener noreferrer">열기</a>
        ${readOnly ? "" : `<button class="secondary-button compact danger" data-action="delete-file" data-path="${escapeHtml(file.path)}" data-name="${escapeHtml(file.name)}">삭제</button>`}
      </div>
    </article>
  `;
}

// 최상단 파일은 그대로, 폴더는 접었다 펴는 묶음으로.
function renderRepositoryFolders(folders, options = {}) {
  return folders.map(({ folder, files }) => (folder === ""
    ? `<div class="repo-files">${files.map((file) => renderRepositoryFile(file, options)).join("")}</div>`
    : `
      <details class="repo-folder" open>
        <summary>
          <span class="folder-icon" aria-hidden="true">DIR</span>
          <strong>${escapeHtml(folder)}</strong>
          <small>파일 ${files.length}개</small>
        </summary>
        <div class="repo-files">${files.map((file) => renderRepositoryFile(file, options)).join("")}</div>
      </details>
    `)).join("");
}

function renderRepositoryLink(link, { readOnly = false } = {}) {
  return `
    <article class="repo-link ${link.broken ? "is-broken" : ""}">
      <span class="file-icon kind-link" aria-hidden="true">URL</span>
      <div class="file-meta">
        <strong>${escapeHtml(link.title)}</strong>
        <small>${link.inheritedFrom ? `${escapeHtml(link.inheritedFrom)} · ` : ""}${link.broken ? "내용을 읽지 못했습니다" : escapeHtml(link.url)} · ${escapeHtml(link.dateLabel)}</small>
        ${link.note ? `<small class="link-note">${escapeHtml(link.note)}</small>` : ""}
      </div>
      <div class="file-actions">
        ${link.url ? `<a class="secondary-button compact" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">열기</a>` : ""}
        ${readOnly ? "" : `<button class="secondary-button compact danger" data-action="delete-file" data-path="${escapeHtml(link.path)}" data-name="${escapeHtml(link.title)}">삭제</button>`}
      </div>
    </article>
  `;
}

function renderRepositoryViewer(viewer) {
  if (!viewer) return "";
  return `
    <div class="repo-viewer">
      <header>
        <strong>${escapeHtml(viewer.name)}</strong>
        <button class="secondary-button compact" data-action="close-viewer">닫기</button>
      </header>
      ${viewer.status === "loading"
        ? '<p class="repo-note">내용을 불러오는 중입니다.</p>'
        : `<pre>${escapeHtml(viewer.content ?? "")}</pre>`}
    </div>
  `;
}

function renderRepositoryScene(viewModel) {
  const repo = viewModel.repository;
  const tabs = repo.teams.map((team) => `
    <button
      class="repo-tab depth-${team.depth} ${team.active ? "is-active" : ""}"
      data-action="repository-team"
      data-team-id="${escapeHtml(team.teamId)}"
      ${team.subTeamId ? `data-sub-team-id="${escapeHtml(team.subTeamId)}"` : ""}
      data-repo-key="${escapeHtml(team.key)}"
      ${team.active ? 'aria-current="true"' : ""}
    >${escapeHtml(team.name)}</button>
  `).join("");

  let body;
  if (!repo.configured) {
    body = '<p class="repo-note">Firebase 설정(firebase-config.local.js)을 채우면 팀 저장소를 쓸 수 있습니다.</p>';
  } else if (!repo.signedIn) {
    body = `
      <div class="repo-gate">
        <p class="repo-note">팀 저장소는 Google 로그인 후 사용할 수 있습니다.</p>
        <button class="primary-button" data-action="google-login">Google 로그인</button>
      </div>
    `;
  } else {
    const isEmpty = repo.files.length === 0 && repo.links.length === 0;
    const files = isEmpty
      ? (repo.status === "ready" ? '<p class="repo-note">아직 올린 자료가 없습니다. 파일, 폴더, 링크를 등록해 팀 지식을 쌓아 보세요.</p>' : "")
      : `
        ${repo.links.length > 0 ? `
          <section class="repo-links">
            <h3>링크 ${repo.links.length}개</h3>
            ${repo.links.map((link) => renderRepositoryLink(link)).join("")}
          </section>
        ` : ""}
        ${renderRepositoryFolders(repo.folders)}
      `;

    body = `
      <div class="repo-toolbar">
        <label class="primary-button upload-label ${repo.busy ? "is-disabled" : ""}">
          ${repo.busy ? "올리는 중" : "파일 추가"}
          <input type="file" class="repository-upload-input" multiple hidden ${repo.busy ? "disabled" : ""} />
        </label>
        <button type="button" class="secondary-button" data-action="pick-folder" ${repo.busy ? "disabled" : ""}>폴더 추가</button>
        <input type="file" class="repository-folder-input" webkitdirectory directory multiple hidden ${repo.busy ? "disabled" : ""} />
        <span class="repo-hint">파일당 10MB까지 · 폴더는 한 번에 100개까지 · 같은 팀 직원들이 이 자료를 참고합니다.</span>
      </div>
      <form class="repo-link-form" data-form="add-repository-link">
        <input type="text" name="url" class="link-url" placeholder="참조할 링크 주소 (https://...)" aria-label="링크 주소" />
        <input type="text" name="title" class="link-title" placeholder="제목 (비우면 주소에서 따옵니다)" aria-label="링크 제목" />
        <input type="text" name="note" class="link-note-input" placeholder="메모 (직원이 참고할 설명)" aria-label="링크 메모" />
        <button class="secondary-button" type="submit" data-action="add-link" ${repo.busy ? "disabled" : ""}>링크 추가</button>
      </form>
      ${repo.linkError ? `<p class="repo-error" role="alert">${escapeHtml(repo.linkError)}</p>` : ""}
      ${repo.error ? `<p class="repo-error" role="alert">${escapeHtml(repo.error)}</p>` : ""}
      ${repo.status === "loading" ? '<p class="repo-note">자료 목록을 불러오는 중입니다.</p>' : files}
      ${repo.inheritedFiles.length > 0 || repo.inheritedLinks.length > 0 ? `
        <section class="repo-inherited">
          <h3>상위 조직 자료 <span>읽기 전용</span></h3>
          ${repo.inheritedLinks.map((link) => renderRepositoryLink(link, { readOnly: true })).join("")}
          ${renderRepositoryFolders(repo.inheritedFolders, { readOnly: true })}
        </section>
      ` : ""}
      ${renderRepositoryViewer(repo.viewer)}
    `;
  }

  return `
    <section class="repository-board" aria-label="프로젝트 팀 저장소">
      <div class="repo-tabs" role="tablist">${tabs}</div>
      ${body}
    </section>
  `;
}

function renderBriefingUnit(unit) {
  const result = unit.result;
  return `
    <article class="briefing-card depth-${unit.depth}">
      <header>
        <div>
          <strong>${escapeHtml(unit.name)}</strong>
          <small>${escapeHtml(unit.leaderName)} ${escapeHtml(unit.leaderTitle)} · 팀원 ${unit.memberCount}명</small>
        </div>
        <label class="briefing-time">
          <span class="sr-only">${escapeHtml(unit.name)} 보고 시각</span>
          <input
            type="time"
            value="${escapeHtml(unit.time)}"
            data-action="set-briefing-time"
            data-team-id="${escapeHtml(unit.teamId)}"
            ${unit.subTeamId ? `data-sub-team-id="${escapeHtml(unit.subTeamId)}"` : ""}
            data-briefing-key="${escapeHtml(unit.key)}"
            aria-label="${escapeHtml(unit.name)} 보고 시각"
          />
        </label>
      </header>
      <div class="briefing-actions">
        ${unit.timeLabel ? `<span class="briefing-when">매일 ${escapeHtml(unit.timeLabel)}</span>` : '<span class="briefing-when is-off">시각 미설정</span>'}
        <button class="secondary-button compact" data-action="run-briefing" data-briefing-key="${escapeHtml(unit.key)}" ${unit.running ? "disabled" : ""}>${unit.running ? "작성 중" : "지금 작성"}</button>
      </div>
      ${result ? `
        <div class="briefing-result status-${escapeHtml(result.status)}">
          <header class="briefing-result-head">
            <span class="briefing-date">${escapeHtml(result.dateLabel)}</span>
            <span class="briefing-status">${escapeHtml(result.statusLabel)}</span>
          </header>
          ${result.sections.map((section) => `
            <h4>${escapeHtml(section.label)}</h4>
            <p>${escapeHtml(section.text)}</p>
          `).join("")}
          ${result.revisionNote ? `<p class="briefing-note-echo">수정 요청: ${escapeHtml(result.revisionNote)}</p>` : ""}
          <div class="briefing-review">
            <input
              class="briefing-note"
              type="text"
              placeholder="부분 수정할 내용"
              data-briefing-key="${escapeHtml(unit.key)}"
              aria-label="${escapeHtml(unit.name)} 수정 요청 내용"
            />
            <button class="primary-button compact" data-action="review-briefing" data-briefing-key="${escapeHtml(unit.key)}" data-status="approved">승인</button>
            <button class="secondary-button compact" data-action="review-briefing" data-briefing-key="${escapeHtml(unit.key)}" data-status="revision">부분 수정</button>
            <button class="secondary-button compact danger" data-action="review-briefing" data-briefing-key="${escapeHtml(unit.key)}" data-status="rejected">거절</button>
          </div>
        </div>
      ` : '<p class="briefing-empty">아직 작성된 보고가 없습니다.</p>'}
    </article>
  `;
}

function renderBriefingScene(viewModel) {
  const briefings = viewModel.briefings;
  if (briefings.units.length === 0) {
    return `
      <section class="briefing-board">
        <p class="repo-note">먼저 조직도에서 팀장을 선출해 주세요. 팀장이 있는 조직만 일일 보고를 씁니다.</p>
      </section>
    `;
  }

  return `
    <section class="briefing-board" aria-label="팀장 일일 보고">
      ${briefings.available ? "" : '<p class="repo-note">모델을 연결하고 Google 로그인하면 팀 자료까지 참고해 보고를 씁니다.</p>'}
      ${briefings.error ? `<p class="repo-error" role="alert">${escapeHtml(briefings.error)}</p>` : ""}
      <div class="briefing-list">${briefings.units.map(renderBriefingUnit).join("")}</div>
    </section>
  `;
}

function renderArchiveEntry(entry) {
  return `
    <details class="archive-entry">
      <summary>
        <strong>${escapeHtml(entry.title)}</strong>
        <span class="archive-meta">${escapeHtml(entry.teamName)} · ${escapeHtml(entry.dateLabel)} · ${entry.turns.length}건${entry.live ? " · 실시간" : ""}</span>
      </summary>
      <p class="archive-agenda">${escapeHtml(entry.agenda)}</p>
      ${entry.decision ? `<p class="archive-decision"><strong>결정</strong> ${escapeHtml(entry.decision)}</p>` : ""}
      <button class="secondary-button compact directive-jump" data-action="directive-from-meeting" data-entry-id="${escapeHtml(entry.id)}">사장 지시로 보내기</button>
      <ol class="archive-turns">
        ${entry.turns.map((turn) => `
          <li class="stance-${escapeHtml(turn.stance)}">
            <strong>${escapeHtml(turn.speakerName)}</strong>
            <mark>${escapeHtml(stanceLabels[turn.stance] ?? "발언")}</mark>
            <p>${escapeHtml(turn.content)}</p>
          </li>
        `).join("")}
      </ol>
    </details>
  `;
}

function renderArchiveScene(viewModel) {
  const archive = viewModel.archive;
  return `
    <section class="archive-board" aria-label="회의록 기록함">
      <div class="archive-toolbar">
        <label class="archive-search">
          <span class="sr-only">회의록 검색</span>
          <input
            type="search"
            class="archive-query"
            value="${escapeHtml(archive.query)}"
            placeholder="내용, 발언자, 결정으로 검색"
            data-action="archive-query"
            aria-label="회의록 검색"
          />
        </label>
        <div class="archive-tabs">
          <button class="repo-tab ${archive.teamId === null ? "is-active" : ""}" data-action="archive-team" data-team-id="">전체 ${archive.total}</button>
          ${archive.teams.map((team) => `
            <button class="repo-tab ${archive.teamId === team.id ? "is-active" : ""}" data-action="archive-team" data-team-id="${escapeHtml(team.id)}">${escapeHtml(team.name)} ${team.count}</button>
          `).join("")}
        </div>
      </div>
      ${archive.entries.length === 0
        ? `<p class="repo-note">${archive.total === 0 ? "아직 보관된 회의가 없습니다. 회의가 끝나면 자동으로 여기에 쌓입니다." : "조건에 맞는 회의가 없습니다."}</p>`
        : `<div class="archive-list">${archive.entries.map(renderArchiveEntry).join("")}</div>`}
    </section>
  `;
}

function workdayBadge(card) {
  if (!card.approved) return { label: "정지", tone: "is-paused" };
  if (card.meetingActive) return { label: "회의 중", tone: "is-meeting" };
  if (card.running) return { label: "일하는 중", tone: "is-running" };
  if (card.wrapUpDone) return { label: "하루 마감", tone: "is-done" };
  return { label: "대기", tone: "" };
}

function renderWorkdayCard(card) {
  const ratio = card.progress.total > 0
    ? Math.round((card.progress.done / card.progress.total) * 100)
    : 0;
  const badge = workdayBadge(card);

  return `
    <article class="workday-card ${badge.tone}">
      <header class="workday-head">
        <div>
          <h3>${escapeHtml(card.unitName)}</h3>
          <p class="workday-meta">${escapeHtml(card.leaderName)} ${escapeHtml(card.leaderTitle)}의 지시 · ${escapeHtml(card.progressLabel)}${card.meetingCount > 0 ? ` · 자율 회의 ${card.meetingCount}회` : ""}</p>
        </div>
        <span class="workday-badge ${badge.tone}">${badge.label}</span>
      </header>
      ${card.approved ? "" : '<p class="workday-paused">승인이 취소되어 멈춰 있습니다. 일일 보고에서 다시 승인하면 이어서 진행합니다.</p>'}
      <div class="workday-bar" role="img" aria-label="진행률 ${ratio}퍼센트">
        <span style="width: ${ratio}%"></span>
      </div>
      ${card.assignments.length === 0
        ? '<p class="repo-note">계획에서 담당자를 찾지 못했습니다. 팀장 계획을 "이름: 할 일" 형식으로 다시 받아 보세요.</p>'
        : `<ul class="workday-list">
            ${card.assignments.map((assignment) => `
              <li class="workday-item is-${assignment.status} ${assignment.working ? "is-live" : ""}">
                <div class="workday-item-head">
                  <strong>${escapeHtml(assignment.name)}</strong>
                  <span class="workday-status ${assignment.working ? "is-live" : `is-${assignment.status}`}">${
                    assignment.working
                      ? "일하는 중"
                      : assignment.waitingAnswer ? "질문 대기" : escapeHtml(assignment.statusLabel)
                  }</span>
                </div>
                <p class="workday-task">${escapeHtml(assignment.task)}</p>
                ${renderDeliverable(assignment.deliverable, [assignment.name, assignment.task])}
                ${assignment.note ? `<p class="workday-note">${escapeHtml(assignment.note)}</p>` : ""}
                ${assignment.nextStep ? `<p class="workday-next"><strong>다음</strong> ${escapeHtml(assignment.nextStep)}</p>` : ""}
                <button class="secondary-button compact directive-jump" data-action="directive-from-assignment" data-workday-key="${escapeHtml(card.key)}" data-assignment-id="${escapeHtml(assignment.id)}">사장 지시로 보내기</button>
              </li>
            `).join("")}
          </ul>`}
      ${card.log.length === 0 ? "" : `
        <details class="workday-log">
          <summary>진행 기록 ${card.log.length}건</summary>
          <ol>
            ${card.log.map((entry) => `
              <li>
                <strong>${escapeHtml(entry.name)}</strong>
                <mark class="is-${entry.status}">${escapeHtml(entry.statusLabel)}</mark>
                <p>${escapeHtml(entry.note)}</p>
              </li>
            `).join("")}
          </ol>
        </details>
      `}
    </article>
  `;
}

function directiveTargetValue(target) {
  if (!target) return "all";
  if (target.type === "team") return `team:${target.teamId}`;
  if (target.type === "employee") return `employee:${target.employeeId}`;
  return "all";
}

function renderQuestionEntry(entry, answeringId) {
  const answering = answeringId === entry.id;

  return `
    <article class="question-entry is-${escapeHtml(entry.status)}">
      <header class="question-head">
        <span class="question-badge is-${escapeHtml(entry.status)}">${escapeHtml(entry.statusLabel)}</span>
        <strong>${escapeHtml(entry.employeeName)}</strong>
        <span class="directive-meta">${escapeHtml([entry.unitName, entry.task].filter(Boolean).join(" · "))}${entry.dateLabel ? ` · ${escapeHtml(entry.dateLabel)}` : ""}</span>
      </header>
      <p class="question-text">${escapeHtml(entry.text)}</p>
      ${entry.answer ? `<p class="question-answer-text"><strong>내 답</strong> ${escapeHtml(entry.answer)}</p>` : ""}
      ${answering
        ? `<div class="question-form">
            <textarea class="question-answer" data-question-id="${escapeHtml(entry.id)}" rows="3" placeholder="답을 적으면 이 직원이 바로 이어서 일합니다." aria-label="${escapeHtml(entry.employeeName)} 질문에 대한 답"></textarea>
            <div class="question-actions">
              <button class="primary-button compact" data-action="answer-question" data-question-id="${escapeHtml(entry.id)}">답변 보내기</button>
              <button class="secondary-button compact" data-action="cancel-answer">취소</button>
            </div>
          </div>`
        : entry.status === "pending"
          ? `<div class="question-actions">
              <button class="primary-button compact" data-action="begin-answer" data-question-id="${escapeHtml(entry.id)}">답하기</button>
              <button class="secondary-button compact" data-action="dismiss-question" data-question-id="${escapeHtml(entry.id)}">보류</button>
            </div>`
          : ""}
    </article>
  `;
}

function renderQuestionSection(questions) {
  return `
    <section class="question-board" aria-label="직원 질문">
      <h3>직원 질문 ${questions.pendingCount > 0 ? `<span class="question-count">${questions.pendingCount}건 대기</span>` : ""}</h3>
      ${questions.error ? `<p class="repo-error" role="alert">${escapeHtml(questions.error)}</p>` : ""}
      ${questions.entries.length === 0
        ? '<p class="repo-note">아직 올라온 질문이 없습니다. 직원이 사장만 정할 수 있는 것에 막히면 여기로 올라옵니다.</p>'
        : questions.entries.map((entry) => renderQuestionEntry(entry, questions.answeringId)).join("")}
    </section>
  `;
}

// 회사가 무엇을 파는지 적어 두는 곳. 여기 적은 내용이 모든 직원 프롬프트 맨 위에 붙는다.
function renderProductForm(product = {}, { isNew = false } = {}) {
  const id = product.id ?? "";
  const field = (name, label, value, placeholder) => `
    <label class="company-field">
      <span>${escapeHtml(label)}</span>
      <input type="text" name="${name}" value="${escapeHtml(value ?? "")}" placeholder="${escapeHtml(placeholder)}" />
    </label>
  `;

  return `
    <form class="company-form" data-form="save-product" data-product-id="${escapeHtml(id)}">
      ${field("name", "제품 이름", product.name, "오딘 편입플래너")}
      ${field("url", "주소", product.url, "https://odintransferplanner.web.app")}
      ${field("audience", "누구를 위한 것", product.audience, "편입 준비생")}
      ${field("pricing", "파는 것", product.pricing, "평생 / 1개월 / 3개월 이용권")}
      ${field("pitch", "내세우는 말", product.pitch, "막연한 불안감을 수치화된 확신으로")}
      ${field("difference", "남과 다른 점", product.difference, "공공데이터 기반 수도권 경쟁률을 직접 넣음")}
      ${field("status", "지금 상태", product.status, "스크립트 로딩 오류 있음, 계측 없음")}
      <label class="company-field company-field-wide">
        <span>상세 자료 (설명서·전략 문서를 그대로 붙여넣으세요)</span>
        <textarea name="doc" rows="8" placeholder="이 제품을 맡은 직원에게만 전문이 전달됩니다.">${escapeHtml(product.docs?.find(({ id: docId }) => docId === "written")?.body ?? "")}</textarea>
      </label>
      <div class="company-field company-field-wide">
        <span>파일 붙이기</span>
        <p class="repo-note">글자 파일(txt · md · csv · json · 코드)과 워드 문서(docx)를 읽습니다. pdf와 이미지는 아직 못 읽습니다.</p>
        ${(product.attachments ?? []).length === 0
          ? '<p class="repo-note">붙인 파일이 없습니다.</p>'
          : `<ul class="company-attachments">
              ${product.attachments.map((file) => `
                <li>
                  <span class="attachment-name">${escapeHtml(file.name)}</span>
                  <span class="attachment-size">${file.chars.toLocaleString("ko-KR")}자${file.truncated ? " (뒷부분 잘림)" : ""}</span>
                  <button class="ghost-button" type="button" data-action="remove-attachment" data-product-id="${escapeHtml(id)}" data-attachment-id="${escapeHtml(file.id)}">빼기</button>
                </li>
              `).join("")}
            </ul>`}
        <label class="ghost-button company-logo-pick">
          파일 고르기
          <input type="file" class="product-file-input" data-product-id="${escapeHtml(id)}" accept=".txt,.md,.markdown,.csv,.tsv,.json,.yml,.yaml,.xml,.html,.htm,.css,.js,.mjs,.ts,.tsx,.jsx,.py,.sh,.sql,.docx" hidden />
        </label>
      </div>
      <div class="company-form-actions">
        <button class="primary-button" type="submit" data-action="save-product">${isNew ? "제품 추가" : "저장"}</button>
        ${isNew ? "" : `<button class="ghost-button" type="button" data-action="remove-product" data-product-id="${escapeHtml(id)}">삭제</button>`}
      </div>
    </form>
  `;
}

function renderCompanyScene(viewModel) {
  const { products, editingId, error } = viewModel.companyKnowledge;

  return `
    <section class="company-board" aria-label="회사 소개">
      <form class="company-brand-form" data-form="save-brand">
        <h3>회사 이름과 로고</h3>
        <p class="repo-note">왼쪽 위에 걸리는 이름입니다.</p>
        <div class="company-brand-row">
          <span class="brand-preview">
            ${viewModel.companyKnowledge.profile.logo
              ? `<img src="${escapeHtml(viewModel.companyKnowledge.profile.logo)}" alt="" width="42" height="42" style="display:block;width:42px;height:42px;object-fit:contain;">`
              : escapeHtml(viewModel.companyKnowledge.profile.mark)}
          </span>
          <label class="company-field">
            <span>회사 이름</span>
            <input type="text" name="brandName" value="${escapeHtml(viewModel.companyKnowledge.profile.name)}" placeholder="OFFICE" maxlength="40" />
          </label>
          <label class="company-field">
            <span>한 줄 소개</span>
            <input type="text" name="brandTagline" value="${escapeHtml(viewModel.companyKnowledge.profile.tagline)}" placeholder="AI COMPANY" maxlength="60" />
          </label>
        </div>
        <div class="company-form-actions">
          <label class="ghost-button company-logo-pick">
            로고 고르기
            <input type="file" accept="image/*" class="brand-logo-input" hidden />
          </label>
          ${viewModel.companyKnowledge.profile.logo
            ? '<button class="ghost-button" type="button" data-action="clear-brand-logo">로고 지우기</button>'
            : ""}
          <button class="primary-button" type="submit" data-action="save-brand">저장</button>
        </div>
      </form>
      <p class="repo-note">여기 적은 내용은 팀장 계획, 직원 업무, 부서 업무, 자율 회의 프롬프트 맨 위에 붙어 나갑니다. 지시문에 제품 이름이나 주소가 나오면 그 제품의 상세 자료 전문까지 전달됩니다.</p>
      ${error ? `<p class="repo-error">${escapeHtml(error)}</p>` : ""}
      ${products.length === 0
        ? '<p class="repo-note">아직 등록한 제품이 없습니다. 아래에서 첫 제품을 추가하세요.</p>'
        : `<div class="company-list">
            ${products.map((product) => `
              <article class="company-entry ${editingId === product.id ? "is-editing" : ""}">
                <header class="company-entry-head">
                  <h3>${escapeHtml(product.name)}</h3>
                  <button class="ghost-button" type="button" data-action="edit-product" data-product-id="${escapeHtml(product.id)}">${editingId === product.id ? "접기" : "고치기"}</button>
                </header>
                <p class="company-entry-line">${escapeHtml([product.audience, product.pricing].filter(Boolean).join(" · "))}</p>
                ${product.url ? `<p class="company-entry-url">${escapeHtml(product.url)}</p>` : ""}
                ${product.pitch ? `<p class="company-entry-pitch">${escapeHtml(product.pitch)}</p>` : ""}
                <p class="company-entry-doc">상세 자료 ${product.docs?.[0]?.body ? `${product.docs[0].body.length.toLocaleString()}자` : "없음"}</p>
                ${editingId === product.id ? renderProductForm(product) : ""}
              </article>
            `).join("")}
          </div>`}
      <h3 class="company-new-heading">제품 추가</h3>
      ${renderProductForm({}, { isNew: true })}
    </section>
  `;
}

function renderDirectivesScene(viewModel) {
  const directives = viewModel.directives;
  const draft = directives.draft;
  const selected = directiveTargetValue(draft?.target);

  return `
    <section class="directive-board" aria-label="사장실">
      ${renderQuestionSection(directives.questions)}
      <form class="directive-form" data-form="create-directive">
        <h3>새 지시</h3>
        ${draft?.source && draft.source.type !== "manual"
          ? `<p class="directive-source-note">출처 · ${escapeHtml(draft.source.type === "meeting" ? `회의록: ${draft.source.title ?? ""}` : `업무: ${[draft.source.employeeName, draft.source.task].filter(Boolean).join(" · ")}`)}</p>`
          : ""}
        <textarea class="directive-text" name="text" rows="4" placeholder="지시 내용을 적으세요. 팀장 지시와 어긋나더라도 이 내용이 우선합니다." aria-label="지시 내용">${escapeHtml(draft?.text ?? "")}</textarea>
        <div class="directive-form-row">
          <label class="directive-target">
            <span>대상</span>
            <select name="target" aria-label="지시 대상">
              <option value="all" ${selected === "all" ? "selected" : ""}>전 직원</option>
              <optgroup label="프로젝트 팀">
                ${directives.teams.map((team) => `
                  <option value="team:${escapeHtml(team.id)}" ${selected === `team:${team.id}` ? "selected" : ""}>${escapeHtml(team.name)}</option>
                `).join("")}
              </optgroup>
              <optgroup label="직원">
                ${directives.employees.map((employee) => `
                  <option value="employee:${escapeHtml(employee.id)}" ${selected === `employee:${employee.id}` ? "selected" : ""}>${escapeHtml(employee.name)} (${escapeHtml(employee.role)})</option>
                `).join("")}
              </optgroup>
            </select>
          </label>
          <button class="primary-button" type="submit" data-action="create-directive">지시 내리기</button>
        </div>
        ${directives.error ? `<p class="repo-error">${escapeHtml(directives.error)}</p>` : ""}
      </form>
      ${directives.entries.length === 0
        ? '<p class="repo-note">아직 내린 지시가 없습니다. 직접 쓰거나, 회의록 기록함과 업무 진행에서 보낼 수 있습니다.</p>'
        : `<div class="directive-list">
            ${directives.entries.map((entry) => `
              <article class="directive-entry is-${escapeHtml(entry.status)}" data-directive-id="${escapeHtml(entry.id)}">
                <header class="directive-entry-head">
                  <span class="directive-badge is-${escapeHtml(entry.status)}">${escapeHtml(entry.statusLabel)}</span>
                  <span class="directive-meta">${escapeHtml(entry.targetLabel)} · ${escapeHtml(entry.sourceLabel)}${entry.dateLabel ? ` · ${escapeHtml(entry.dateLabel)}` : ""}</span>
                </header>
                <p class="directive-body">${escapeHtml(entry.text)}</p>
                ${entry.replies.length > 0 ? `
                  <details class="directive-replies" open>
                    <summary>받았습니다 ${entry.replies.length}명</summary>
                    <ul>
                      ${entry.replies.map((reply) => `
                        <li><strong>${escapeHtml(reply.employeeName)}</strong><p>${escapeHtml(reply.text)}</p></li>
                      `).join("")}
                    </ul>
                  </details>
                ` : ""}
                ${entry.status === "active"
                  ? `<div class="directive-actions">
                      <button class="secondary-button compact" data-action="set-directive-status" data-directive-id="${escapeHtml(entry.id)}" data-status="done">완료</button>
                      <button class="secondary-button compact" data-action="set-directive-status" data-directive-id="${escapeHtml(entry.id)}" data-status="withdrawn">철회</button>
                    </div>`
                  : `<div class="directive-actions">
                      <button class="secondary-button compact" data-action="set-directive-status" data-directive-id="${escapeHtml(entry.id)}" data-status="active">다시 활성화</button>
                    </div>`}
              </article>
            `).join("")}
          </div>`}
    </section>
  `;
}

function renderManagementRow(row) {
  const stats = row.stats;
  const scoreLabel = stats.score === null ? "-" : `${stats.score}점`;

  return `
    <article class="manage-card ${row.dismissing ? "is-dismissing" : ""}">
      <header class="manage-head">
        <div>
          <h3>${escapeHtml(row.name)}</h3>
          <p class="manage-meta">${escapeHtml(row.role)} · ${escapeHtml(row.department)}</p>
        </div>
        <span class="manage-grade is-${stats.grade.key}">${escapeHtml(stats.grade.label)} ${scoreLabel === "-" ? "" : `· ${scoreLabel}`}</span>
      </header>
      <dl class="manage-stats">
        <div><dt>토큰</dt><dd>${escapeHtml(stats.tokensLabel)} (총 ${escapeHtml(stats.totalTokensLabel)})</dd></div>
        <div><dt>호출</dt><dd>${stats.calls}회</dd></div>
        <div><dt>업무</dt><dd>${escapeHtml(stats.workLabel)}</dd></div>
      </dl>
      ${row.dismissing
        ? `<div class="dismiss-form">
            <textarea class="dismiss-reason" data-employee-id="${escapeHtml(row.id)}" rows="2" placeholder="해고 사유를 직접 적으세요. 남은 직원들이 이 사유를 기억합니다." aria-label="${escapeHtml(row.name)} 해고 사유"></textarea>
            <div class="dismiss-actions">
              <button class="danger-button compact" data-action="confirm-dismiss" data-employee-id="${escapeHtml(row.id)}">해고 확정</button>
              <button class="secondary-button compact" data-action="cancel-dismiss">취소</button>
            </div>
          </div>`
        : `<div class="manage-actions">
            <button class="danger-button compact" data-action="begin-dismiss" data-employee-id="${escapeHtml(row.id)}">해고</button>
          </div>`}
    </article>
  `;
}

function renderManagementScene(viewModel) {
  const management = viewModel.management;

  return `
    <section class="manage-board" aria-label="직원 관리">
      <div class="manage-toolbar">
        <button class="repo-tab ${management.sort === "efficiency" ? "is-active" : ""}" data-action="sort-management" data-sort="efficiency">능률 낮은 순</button>
        <button class="repo-tab ${management.sort === "name" ? "is-active" : ""}" data-action="sort-management" data-sort="name">이름순</button>
      </div>
      ${management.error ? `<p class="repo-error">${escapeHtml(management.error)}</p>` : ""}
      <div class="manage-grid">${management.rows.map(renderManagementRow).join("")}</div>
      ${management.dismissals.length === 0 ? "" : `
        <section class="dismissal-list" aria-label="해고 명단">
          <h3>해고 명단 ${management.dismissals.length}명</h3>
          ${management.dismissals.map((entry) => `
            <article class="dismissal-entry">
              <header><strong>${escapeHtml(entry.name)}</strong><span class="manage-meta">${escapeHtml(entry.role)}${entry.dateLabel ? ` · ${escapeHtml(entry.dateLabel)}` : ""}</span></header>
              <p>${escapeHtml(entry.reason)}</p>
            </article>
          `).join("")}
          <p class="repo-note">해고 사유는 남은 직원들의 업무·보고·회의 프롬프트에 자동으로 들어가 같은 실수를 막습니다.</p>
        </section>
      `}
    </section>
  `;
}

function renderWorkdayScene(viewModel) {
  const workday = viewModel.workday;
  return `
    <section class="workday-board" aria-label="업무 진행">
      ${workday.error ? `<p class="repo-error">${escapeHtml(workday.error)}</p>` : ""}
      ${workday.cards.length === 0
        ? `<p class="repo-note">${workday.pendingCount > 0
          ? "아직 승인한 계획이 없습니다. 일일 보고에서 팀장 계획을 승인하면 직원들이 그대로 움직입니다."
          : "팀장 계획이 없습니다. 일일 보고에서 보고 시각을 정하고 계획을 받아 보세요."}</p>`
        : `<div class="workday-grid">${workday.cards.map(renderWorkdayCard).join("")}</div>`}
    </section>
  `;
}

function renderTeamPanel(viewModel) {
  return `
    <aside class="team-panel">
      <header><div><span class="eyebrow">${viewModel.scene.teamFilter ? "프로젝트 팀" : "현재 팀"}</span><h2>${escapeHtml(viewModel.teamPanel.title)}</h2></div><span class="team-count">${viewModel.teamPanel.count}</span></header>
      <div class="team-list">
        ${viewModel.scene.characters.map((employee) => `
          <button data-action="employee" data-employee-id="${employee.id}" data-invoker-key="team-${employee.id}" class="team-row">
            <img src="${employee.sprite}" alt="" />
            <span><strong>${escapeHtml(employee.name)}</strong><small>${escapeHtml(employee.role)}</small></span>
            <i title="${escapeHtml(employee.status)}"></i>
          </button>
        `).join("")}
      </div>
      <button class="meeting-shortcut" data-action="scene" data-scene="meeting"><span>팀 회의</span><small>${viewModel.meeting.status === "running" ? "회의 진행 중" : "회의실 열기"}</small></button>
    </aside>
  `;
}

function renderModelOption(group, model, pickerValue) {
  const value = `${group.providerId}::${model}`;
  return `<option value="${escapeHtml(value)}" ${value === pickerValue ? "selected" : ""}>${escapeHtml(model)}</option>`;
}

function renderModelPicker(employee, picker) {
  if (!picker.hasOptions) {
    return `
      <dd>
        ${escapeHtml(picker.providerLabel)} · ${escapeHtml(picker.currentModelId ?? "미지정")}
        <small class="model-note">모델을 바꾸려면 외부 연결 화면에서 제공자를 먼저 연결해 주세요.</small>
      </dd>
    `;
  }

  const currentOption = picker.value && !picker.currentInGroups
    ? `<option value="${escapeHtml(picker.value)}" selected>${escapeHtml(picker.currentModelId)} (기본)</option>`
    : "";
  const groups = picker.groups.map((group) => `
    <optgroup label="${escapeHtml(group.label)}">
      ${group.models.map((model) => renderModelOption(group, model, picker.value)).join("")}
    </optgroup>
  `).join("");

  return `
    <dd>
      <select class="model-select" data-action="select-employee-model" data-employee-id="${employee.id}" aria-label="${escapeHtml(employee.name)} 사용 모델 선택">
        ${currentOption}
        ${groups}
      </select>
    </dd>
  `;
}

function renderEmployeePanel(panel) {
  if (!panel.visible) return "";
  const employee = panel.employee;

  return `
    <div class="drawer-backdrop" data-action="close-employee"></div>
    <aside class="employee-drawer" role="dialog" aria-modal="true" aria-label="직원 상세 정보">
      <button class="drawer-close" data-action="close-employee" aria-label="직원 정보 닫기">×</button>
      <div class="employee-portrait" style="--accent:${employee.accent}"><img src="${employee.sprite}" alt="${escapeHtml(employee.name)} 캐릭터" /></div>
      <span class="eyebrow">AI 직원 상세</span>
      <h2>${escapeHtml(employee.name)}</h2>
      <p class="drawer-role">${escapeHtml(employee.role)}</p>
      <div class="employee-name-editor">
        <label for="employee-name-${escapeHtml(employee.id)}">직원명</label>
        <div>
          <input id="employee-name-${escapeHtml(employee.id)}" class="employee-name-input" data-employee-id="${escapeHtml(employee.id)}" maxlength="30" value="${escapeHtml(employee.baseName)}" />
          <button class="secondary-button" data-action="save-employee-name" data-employee-id="${escapeHtml(employee.id)}">이름 저장</button>
        </div>
        ${panel.error ? `<p class="employee-name-error" role="alert">${escapeHtml(panel.error)}</p>` : ""}
      </div>
      <dl class="employee-details">
        <div><dt>기본 소속</dt><dd>${escapeHtml(employee.department)}</dd></div>
        <div><dt>프로젝트 역할</dt><dd>${escapeHtml(employee.projectRole)}</dd></div>
        <div><dt>사용 모델</dt>${renderModelPicker(employee, panel.modelPicker)}</div>
        ${panel.connection ? `<div><dt>API 연결</dt><dd>${escapeHtml(panel.modelPicker.providerLabel)} · <span class="connection-badge inline status-${panel.connection.status}">${escapeHtml(panel.connection.label)}</span></dd></div>` : ""}
        ${panel.teams?.length ? `<div><dt>소속 팀</dt><dd class="employee-project-teams">${panel.teams.map((team) => `<span>${escapeHtml(team.name)}${team.fileCount !== null ? ` · 자료 ${team.fileCount}개` : ""} <button class="team-rename" data-action="open-team-repository" data-team-id="${escapeHtml(team.id)}">저장소</button></span>`).join("")}</dd></div>` : ""}
        <div><dt>투입 비율</dt><dd>${employee.allocation}%</dd></div>
        <div><dt>현재 상태</dt><dd><span class="live-dot"></span>${escapeHtml(employee.status)}</dd></div>
        ${panel.stats ? `
          <div><dt>토큰 사용</dt><dd>${escapeHtml(panel.stats.tokensLabel)} (호출 ${panel.stats.calls}회)</dd></div>
          <div><dt>업무 기록</dt><dd>${escapeHtml(panel.stats.workLabel)}</dd></div>
          <div><dt>능률</dt><dd><span class="manage-grade is-${panel.stats.grade.key}">${escapeHtml(panel.stats.grade.label)}${panel.stats.score === null ? "" : ` · ${panel.stats.score}점`}</span></dd></div>
        ` : ""}
      </dl>
      <button class="primary-button wide" data-action="scene" data-scene="meeting">회의실에서 보기</button>
    </aside>
  `;
}

function renderAuthArea(auth) {
  if (!auth.configured) {
    return '<span class="auth-chip" title="firebase-config.example.js를 복사해 firebase-config.local.js를 만들면 로그인이 켜집니다.">로그인 설정 전</span>';
  }

  if (!auth.user) {
    return `
      <div class="auth-area">
        <button class="secondary-button" data-action="google-login">Google 로그인</button>
        ${auth.error ? `<small class="auth-error">${escapeHtml(auth.error)}</small>` : ""}
      </div>
    `;
  }

  return `
    <div class="auth-area is-signed-in">
      ${auth.user.photoUrl
        ? `<img class="auth-photo" src="${escapeHtml(auth.user.photoUrl)}" alt="" referrerpolicy="no-referrer" />`
        : '<span class="auth-photo auth-photo-fallback" aria-hidden="true"></span>'}
      <span class="auth-name">${escapeHtml(auth.user.name)}</span>
      <button class="secondary-button" data-action="google-logout">로그아웃</button>
      ${auth.error ? `<small class="auth-error" role="alert">${escapeHtml(auth.error)}</small>` : ""}
    </div>
  `;
}

function renderMainScene(viewModel) {
  if (viewModel.activeScene === "organization") return renderOrganizationScene(viewModel);
  if (viewModel.activeScene === "meeting") return renderMeetingScene(viewModel);
  if (viewModel.activeScene === "connections") return renderConnectionsScene(viewModel);
  if (viewModel.activeScene === "repository") return renderRepositoryScene(viewModel);
  if (viewModel.activeScene === "briefing") return renderBriefingScene(viewModel);
  if (viewModel.activeScene === "archive") return renderArchiveScene(viewModel);
  if (viewModel.activeScene === "workday") return renderWorkdayScene(viewModel);
  if (viewModel.activeScene === "directives") return renderDirectivesScene(viewModel);
  if (viewModel.activeScene === "management") return renderManagementScene(viewModel);
  if (viewModel.activeScene === "company") return renderCompanyScene(viewModel);
  return renderOfficeScene(viewModel);
}

export function renderOffice(root, viewModel) {
  const [title, subtitle] = sceneLabels[viewModel.activeScene];

  root.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        ${renderBrand(viewModel.brand)}
        <nav aria-label="주요 메뉴">${renderNavigation(viewModel.activeScene, {
          directives: viewModel.directives.questions.pendingCount,
        })}</nav>
        <div class="sidebar-foot is-${escapeHtml(viewModel.systemStatus.tone)}"><span class="live-dot"></span><div><strong>${escapeHtml(viewModel.systemStatus.label)}</strong><small>${escapeHtml(viewModel.systemStatus.detail)}</small></div></div>
      </aside>
      <main>
        <header class="topbar">
          <div><span class="breadcrumb">OFFICE / ${escapeHtml(title)}</span><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></div>
          <div class="top-actions">
            ${renderAuthArea(viewModel.auth)}
          </div>
        </header>
        <section class="metrics-row">${renderMetrics(viewModel.metrics)}</section>
        <div class="workspace ${viewModel.activeScene !== "office" ? "wide-scene" : ""}">
          <div class="scene-card">${renderMainScene(viewModel)}</div>
          ${viewModel.activeScene === "office" ? renderTeamPanel(viewModel) : ""}
        </div>
      </main>
    </div>
    ${renderEmployeePanel(viewModel.employeePanel)}
  `;
}
