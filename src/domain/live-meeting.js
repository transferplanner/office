import { ABSTRACTION_BAN } from "./deliverable.js";

const stanceInstructions = Object.freeze({
  propose: [
    "이 안건을 어떻게 처리할지 방안을 내세요.",
    "이름, 숫자, 순서, 조건 중 최소 두 가지를 확정해서 말합니다.",
    "\"검토하겠습니다\", \"방향을 잡겠습니다\" 같은 말은 방안이 아닙니다.",
  ].join(" "),
  oppose: [
    "직전 방안에서 실제로 깨지는 지점을 하나 짚으세요.",
    "어떤 조건에서 무엇이 잘못되는지 상황을 들어 말합니다.",
    "짚을 지점이 없으면 \"이견 없습니다\"라고만 말하고, 억지로 반대하지 마세요.",
  ].join(" "),
  conditional: [
    "앞선 논의에서 아직 정해지지 않은 값이나 조건을 하나 확정하세요.",
    "누가 무엇을 언제까지 하면 되는지까지 말합니다.",
  ].join(" "),
  decision: [
    "결정을 내리세요.",
    "채택한 방안, 버린 방안과 그 이유, 다음에 할 일과 담당자를 각각 한 줄로 적습니다.",
    "\"논의를 종합해 진행하기로 합니다\" 같은 문장만 쓰면 안 됩니다.",
  ].join(" "),
});

function updateTurn(meeting, turnId, patch) {
  const applyPatch = (turn) => (turn.id === turnId ? { ...turn, ...patch } : turn);
  return {
    ...meeting,
    turns: meeting.turns.map(applyPatch),
    visibleTurns: meeting.visibleTurns.map(applyPatch),
  };
}

export function markTurnPending(meeting, turnId) {
  return updateTurn(meeting, turnId, { pending: true });
}

export function applyTurnContent(meeting, turnId, content) {
  if (typeof content !== "string" || content.trim().length === 0) {
    throw new Error("발언 내용이 비어 있습니다.");
  }
  return updateTurn(meeting, turnId, { content: content.trim(), pending: false, live: true });
}

export function clearTurnPending(meeting, turnId) {
  return updateTurn(meeting, turnId, { pending: false });
}

export function buildTurnPrompt({ meeting, turn, speaker, priorTurns, employees, knowledge = null, teamName = null }) {
  const nameById = new Map(employees.map(({ id, name }) => [id, name]));
  const transcript = priorTurns.length > 0
    ? priorTurns
      .map((prior) => `${nameById.get(prior.speakerId) ?? prior.speakerId}: ${prior.content}`)
      .join("\n")
    : "(아직 발언이 없습니다)";

  const system = [
    `당신은 AI 회사의 직원 "${speaker.name}"입니다.`,
    `역할은 ${speaker.role}, 소속은 ${speaker.department}입니다.`,
    "사내 회의에서 발언하는 중입니다.",
    "존댓말로 네 문장에서 여덟 문장 사이로 말하되, 반드시 근거를 붙이세요.",
    ABSTRACTION_BAN,
    "앞선 발언을 그대로 되풀이하지 말고, 아직 정해지지 않은 것을 하나씩 확정해 나가세요.",
    "발언 내용만 출력하고 이름이나 따옴표는 붙이지 마세요.",
  ].join("\n");

  const knowledgeSection = knowledge
    ? [
      "",
      `소속 팀${teamName ? ` "${teamName}"` : ""} 저장소 자료:`,
      knowledge,
      "이 자료에 있는 이름과 값을 그대로 인용해 근거로 쓰세요. 자료에 없는 수치를 지어내지 마세요.",
    ]
    : [];

  const prompt = [
    `회의 제목: ${meeting.title}`,
    `안건: ${meeting.agenda}`,
    "지금까지의 발언:",
    transcript,
    ...knowledgeSection,
    "",
    stanceInstructions[turn.stance] ?? "자신의 의견을 말하세요.",
  ].join("\n");

  return { system, prompt };
}
