export const SUB_TEAM_NAME_MAX_LENGTH = 30;

const withOrganizationError = (state, organizationError) => ({ ...state, organizationError });

export function validateSubTeamName(rawName) {
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (name.length === 0 || name.length > SUB_TEAM_NAME_MAX_LENGTH) {
    return `세부 팀 이름은 공백 제외 1~${SUB_TEAM_NAME_MAX_LENGTH}자로 입력해 주세요.`;
  }
  return null;
}

// 세부 팀은 여러 단계로 중첩할 수 있는 나무 구조입니다.
export function sanitizeSubTeams(rawNodes, teamMemberIds, context = null) {
  const shared = context ?? {
    memberPool: new Set(teamMemberIds),
    usedIds: new Set(),
    assigned: new Set(),
  };
  if (!Array.isArray(rawNodes)) return [];

  return rawNodes.reduce((cleaned, node) => {
    const isValid = node
      && typeof node.id === "string" && node.id.length > 0
      && !shared.usedIds.has(node.id)
      && validateSubTeamName(node.name) === null;
    if (!isValid) return cleaned;

    shared.usedIds.add(node.id);
    const memberIds = (Array.isArray(node.memberIds) ? node.memberIds : []).filter((memberId) => {
      if (!shared.memberPool.has(memberId) || shared.assigned.has(memberId)) return false;
      shared.assigned.add(memberId);
      return true;
    });
    const children = sanitizeSubTeams(node.children, teamMemberIds, shared);
    const leaderId = memberIds.includes(node.leaderId) ? node.leaderId : null;
    return [...cleaned, { id: node.id, name: node.name.trim(), memberIds, leaderId, children }];
  }, []);
}

export function flattenSubTeams(nodes, depth = 0, path = []) {
  return (nodes ?? []).flatMap((node) => {
    const trail = [...path, node.name];
    return [
      { ...node, depth, path: trail },
      ...flattenSubTeams(node.children, depth + 1, trail),
    ];
  });
}

export function collectSubTreeMemberIds(node) {
  return [
    ...node.memberIds,
    ...(node.children ?? []).flatMap((child) => collectSubTreeMemberIds(child)),
  ];
}

function mapNodes(nodes, transform) {
  return (nodes ?? []).reduce((mapped, node) => {
    const result = transform(node);
    if (result === null) return mapped;
    return [...mapped, { ...result, children: mapNodes(result.children, transform) }];
  }, []);
}

function requireTeam(state, teamId) {
  const team = state.projectTeams.find(({ id }) => id === teamId);
  if (!team) {
    throw new Error(`존재하지 않는 프로젝트 팀입니다: ${teamId ?? ""}`);
  }
  return team;
}

function requireNode(team, nodeId) {
  const found = flattenSubTeams(team.subTeams).find(({ id }) => id === nodeId);
  if (!found) {
    throw new Error(`존재하지 않는 세부 팀입니다: ${nodeId ?? ""}`);
  }
  return found;
}

function replaceTeam(state, teamId, transform) {
  const projectTeams = state.projectTeams.map((team) => (
    team.id === teamId ? { ...team, subTeams: transform(team.subTeams ?? [], team) } : team
  ));
  return { ...state, projectTeams, organizationError: null };
}

function nextSubTeamId(teamId, subTeams) {
  const numbers = flattenSubTeams(subTeams)
    .map(({ id }) => Number.parseInt(id.split("-sub-")[1], 10))
    .filter(Number.isFinite);
  return `${teamId}-sub-${numbers.length > 0 ? Math.max(...numbers) + 1 : 1}`;
}

// parentId가 null이면 팀 바로 아래에, 아니면 그 세부 팀의 하위 가지로 붙입니다.
export function addSubTeam(state, teamId, parentId, rawName) {
  const team = requireTeam(state, teamId);
  if (parentId !== null) requireNode(team, parentId);

  const nameError = validateSubTeamName(rawName);
  if (nameError) return withOrganizationError(state, nameError);

  const created = {
    id: nextSubTeamId(teamId, team.subTeams ?? []),
    name: rawName.trim(),
    memberIds: [],
    leaderId: null,
    children: [],
  };

  if (parentId === null) {
    return replaceTeam(state, teamId, (subTeams) => [...subTeams, created]);
  }
  return replaceTeam(state, teamId, (subTeams) => mapNodes(subTeams, (node) => (
    node.id === parentId ? { ...node, children: [...(node.children ?? []), created] } : node
  )));
}

export function renameSubTeam(state, teamId, nodeId, rawName) {
  const team = requireTeam(state, teamId);
  requireNode(team, nodeId);

  const nameError = validateSubTeamName(rawName);
  if (nameError) return withOrganizationError(state, nameError);

  return replaceTeam(state, teamId, (subTeams) => mapNodes(subTeams, (node) => (
    node.id === nodeId ? { ...node, name: rawName.trim() } : node
  )));
}

// 하위 가지까지 함께 지웁니다. 속해 있던 직원은 미배정으로 돌아갑니다.
export function deleteSubTeam(state, teamId, nodeId) {
  const team = requireTeam(state, teamId);
  requireNode(team, nodeId);

  return replaceTeam(state, teamId, (subTeams) => mapNodes(subTeams, (node) => (
    node.id === nodeId ? null : node
  )));
}

// 직원은 나무 전체에서 한 자리에만 속합니다. nodeId가 null이면 팀 직속으로 둡니다.
export function assignSubTeamMember(state, teamId, employeeId, nodeId) {
  const team = requireTeam(state, teamId);
  if (!team.memberIds.includes(employeeId)) {
    throw new Error(`${teamId} 팀의 멤버가 아닙니다: ${employeeId ?? ""}`);
  }
  if (nodeId !== null) requireNode(team, nodeId);

  return replaceTeam(state, teamId, (subTeams) => mapNodes(subTeams, (node) => {
    const without = node.memberIds.filter((id) => id !== employeeId);
    if (node.id !== nodeId) {
      if (without.length === node.memberIds.length) return node;
      return {
        ...node,
        memberIds: without,
        leaderId: node.leaderId === employeeId ? null : node.leaderId,
      };
    }
    return { ...node, memberIds: [...without, employeeId] };
  }));
}

// 팀장은 그 조직에 속한 직원 중에서만 지정할 수 있다. employeeId가 null이면 해임.
export function setSubTeamLeader(state, teamId, nodeId, employeeId) {
  const team = requireTeam(state, teamId);

  if (nodeId === null) {
    if (employeeId !== null && !team.memberIds.includes(employeeId)) {
      throw new Error(`${teamId} 팀의 멤버가 아닙니다: ${employeeId ?? ""}`);
    }
    const projectTeams = state.projectTeams.map((entry) => (
      entry.id === teamId ? { ...entry, leaderId: employeeId } : entry
    ));
    return { ...state, projectTeams, organizationError: null };
  }

  const node = requireNode(team, nodeId);
  if (employeeId !== null && !node.memberIds.includes(employeeId)) {
    throw new Error("그 세부 팀에 속한 직원만 팀장이 될 수 있습니다.");
  }
  return replaceTeam(state, teamId, (subTeams) => mapNodes(subTeams, (entry) => (
    entry.id === nodeId ? { ...entry, leaderId: employeeId } : entry
  )));
}

// 어떤 세부 팀의 상위 가지 목록을 위에서부터 돌려준다. (자기 자신 제외)
export function subTeamAncestors(nodes, nodeId, trail = []) {
  for (const node of nodes ?? []) {
    if (node.id === nodeId) return trail;
    const found = subTeamAncestors(node.children, nodeId, [...trail, node]);
    if (found) return found;
  }
  return null;
}

// 조직 깊이에 따른 직위. 상위 가지 팀장이 하위 가지 팀장보다 높다.
const LEADER_RANK_TITLES = Object.freeze(["본부장", "팀장", "파트장", "조장", "반장"]);

export function leaderTitleForDepth(depth) {
  return LEADER_RANK_TITLES[Math.min(depth, LEADER_RANK_TITLES.length - 1)];
}

// 팀 전체의 팀장을 직위 순(위에서 아래)으로 돌려준다.
export function collectLeaderChain(team) {
  const chain = team.leaderId
    ? [{ subTeamId: null, employeeId: team.leaderId, name: team.name, depth: 0 }]
    : [];
  return [
    ...chain,
    ...flattenSubTeams(team.subTeams ?? [])
      .filter(({ leaderId }) => leaderId)
      .map((node) => ({
        subTeamId: node.id,
        employeeId: node.leaderId,
        name: node.path.join(" › "),
        depth: node.depth + 1,
      })),
  ].sort((a, b) => a.depth - b.depth);
}

// 어떤 팀장의 바로 위 상급자를 찾는다. 없으면 null.
export function findSuperiorLeader(team, subTeamId) {
  if (subTeamId === null) return null;
  const ancestors = subTeamAncestors(team.subTeams ?? [], subTeamId) ?? [];
  for (let index = ancestors.length - 1; index >= 0; index -= 1) {
    const node = ancestors[index];
    if (node.leaderId) {
      return { subTeamId: node.id, employeeId: node.leaderId, name: node.name, depth: index + 1 };
    }
  }
  return team.leaderId
    ? { subTeamId: null, employeeId: team.leaderId, name: team.name, depth: 0 }
    : null;
}

export function findSubTeam(projectTeams, teamId, nodeId) {
  const team = projectTeams.find(({ id }) => id === teamId);
  if (!team) return null;
  const subTeam = flattenSubTeams(team.subTeams).find(({ id }) => id === nodeId);
  return subTeam ? { team, subTeam } : null;
}
