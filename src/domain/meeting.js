export function startMeeting(meetingId, meetingCatalog) {
  const source = meetingCatalog.find(({ id }) => id === meetingId);

  if (!source) {
    throw new Error(`존재하지 않는 회의입니다: ${meetingId}`);
  }

  const turns = [...source.turns];
  const hasTurns = turns.length > 0;

  return {
    id: source.id,
    title: source.title ?? "회의",
    agenda: source.agenda ?? "",
    phase: source.phase ?? "논의",
    status: turns.length > 1 ? "running" : "completed",
    currentTurnIndex: hasTurns ? 0 : -1,
    turns,
    visibleTurns: hasTurns ? [turns[0]] : [],
  };
}

const stanceFallbacks = Object.freeze({
  propose: (speaker) => `${speaker.role} 관점에서 접근 방향을 먼저 제안하겠습니다.`,
  oppose: (speaker) => `그 방향에는 ${speaker.role} 입장에서 우려되는 지점이 있어 반대합니다.`,
  conditional: () => "보완 조건이 갖춰진다면 찬성할 수 있습니다.",
  decision: () => "지금까지의 논의를 종합해 다음 단계로 진행하기로 결정합니다.",
});

function stanceForIndex(index) {
  if (index === 0) return "propose";
  if (index === 1) return "oppose";
  if (index === 2) return "conditional";
  return (index - 3) % 2 === 0 ? "oppose" : "conditional";
}

// 참석자 구성에 맞춰 발언 순서를 만든다. 마지막 결정은 첫 발언자가 내린다.
export function buildParticipantTurns(participants) {
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new Error("회의 참석자가 없습니다.");
  }

  const discussion = participants.map((participant, index) => {
    const stance = stanceForIndex(index);
    return {
      id: `turn-${index + 1}`,
      speakerId: participant.id,
      stance,
      content: stanceFallbacks[stance](participant),
    };
  });

  return [
    ...discussion,
    {
      id: `turn-${participants.length + 1}`,
      speakerId: participants[0].id,
      stance: "decision",
      content: stanceFallbacks.decision(participants[0]),
    },
  ];
}

export function startCustomMeeting({ title, agenda, phase, teamId, subTeamId }, participants) {
  const turns = buildParticipantTurns(participants);
  return {
    id: `custom-${teamId}-${subTeamId}`,
    custom: true,
    teamId,
    subTeamId,
    title,
    agenda,
    phase: phase ?? "팀 회의",
    status: turns.length > 1 ? "running" : "completed",
    currentTurnIndex: 0,
    turns,
    visibleTurns: [turns[0]],
  };
}

export function advanceMeeting(meeting) {
  if (meeting.status !== "running") {
    return meeting;
  }

  const nextIndex = meeting.currentTurnIndex + 1;

  if (nextIndex >= meeting.turns.length) {
    return {
      ...meeting,
      status: "completed",
      currentTurnIndex: meeting.turns.length - 1,
    };
  }

  if (nextIndex === meeting.turns.length - 1) {
    return {
      ...meeting,
      status: "completed",
      currentTurnIndex: nextIndex,
      visibleTurns: meeting.turns.slice(),
    };
  }

  return {
    ...meeting,
    currentTurnIndex: nextIndex,
    visibleTurns: meeting.turns.slice(0, nextIndex + 1),
  };
}
