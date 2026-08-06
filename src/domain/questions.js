// 직원이 막혔을 때 사장에게 올리는 질문. 답이 올 때까지 그 일은 멈춘다.

export const QUESTION_STATUS = Object.freeze({
  pending: "답변 대기",
  answered: "답변함",
  dismissed: "보류",
});

export const QUESTION_LIMIT = 100;

export function isQuestionStatus(status) {
  return Object.keys(QUESTION_STATUS).includes(status);
}

// 답이 필요 없는데 형식을 채우려고 적은 말들.
// "없음", "해당 없음", "N/A" 같은 것이 그대로 사장실에 올라오면 볼 때마다 걸린다.
// 앞에 목록 기호가 붙어 오는 경우가 많아 그것부터 떼고 본다.
const NOTHING_PATTERN = /^(없(음|다|습니다)|해당\s*(사항\s*)?없(음|습니다)|질문\s*없(음|습니다)|특이\s*사항\s*없(음|습니다)|n\/?a|none|nothing)\.?$/i;

function stripBullet(line) {
  return line.replace(/^[\s\-–—•*·]+/, "").trim();
}

export function isEmptyQuestion(text) {
  const body = typeof text === "string" ? text.trim() : "";
  if (body.length === 0) return true;

  const lines = body.split("\n").map(stripBullet).filter((line) => line.length > 0);
  if (lines.length === 0) return true;

  // 모든 줄이 빈 말이면 질문이 아니다.
  return lines.every((line) => NOTHING_PATTERN.test(line));
}

export function createQuestion({ id, employeeId, employeeName, task, text, unitName, assignmentId, askedAt }) {
  const body = typeof text === "string" ? text.trim() : "";
  if (isEmptyQuestion(body)) {
    throw new Error("질문 내용이 비어 있습니다.");
  }
  if (!employeeId) {
    throw new Error("질문을 올린 직원 정보가 없습니다.");
  }
  return {
    id,
    employeeId,
    employeeName: employeeName ?? employeeId,
    task: task ?? "",
    unitName: unitName ?? "",
    assignmentId: assignmentId ?? null,
    text: body,
    status: "pending",
    answer: "",
    askedAt: askedAt ?? null,
    answeredAt: null,
  };
}

// 같은 직원이 같은 일로 같은 질문을 또 올리면 새로 쌓지 않는다.
export function addQuestion(entries, question) {
  const duplicate = entries.some((entry) => (
    entry.status === "pending"
    && entry.employeeId === question.employeeId
    && entry.assignmentId === question.assignmentId
    && entry.text === question.text
  ));
  if (duplicate) return entries;
  return [question, ...entries].slice(0, QUESTION_LIMIT);
}

export function answerQuestion(entries, questionId, answer, at = null) {
  const body = typeof answer === "string" ? answer.trim() : "";
  if (body.length === 0) {
    throw new Error("답변 내용을 입력해 주세요.");
  }
  return entries.map((entry) => (
    entry.id === questionId
      ? { ...entry, status: "answered", answer: body, answeredAt: at }
      : entry
  ));
}

export function dismissQuestion(entries, questionId, at = null) {
  return entries.map((entry) => (
    entry.id === questionId
      ? { ...entry, status: "dismissed", answeredAt: at }
      : entry
  ));
}

export function pendingQuestions(entries) {
  return entries.filter(({ status }) => status === "pending");
}

// 이 일이 답을 기다리느라 멈춰 있는지.
export function isWaitingForAnswer(entries, { employeeId, assignmentId = null }) {
  return entries.some((entry) => (
    entry.status === "pending"
    && entry.employeeId === employeeId
    && entry.assignmentId === assignmentId
  ));
}

// 답이 온 질문 중 아직 직원에게 전달되지 않은 것.
export function unreadAnswers(entries, employeeId) {
  return entries.filter((entry) => (
    entry.status === "answered"
    && entry.employeeId === employeeId
    && entry.deliveredAt == null
  ));
}

export function markAnswersDelivered(entries, questionIds, at = null) {
  const ids = new Set(questionIds);
  return entries.map((entry) => (ids.has(entry.id) ? { ...entry, deliveredAt: at } : entry));
}

export function buildAnswerBlock(answers) {
  if (!Array.isArray(answers) || answers.length === 0) return "";
  return [
    "[사장 답변]",
    ...answers.map(({ text, answer }) => `- 내가 올린 질문: ${text}\n  사장 답: ${answer}`),
    "이 답을 전제로 두고 이어서 진행하세요. 같은 것을 다시 묻지 마세요.",
  ].join("\n");
}

export function sanitizeQuestions(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => (
      entry
      && typeof entry.id === "string"
      && typeof entry.employeeId === "string"
      && typeof entry.text === "string"
      // 예전에 올라온 "없음" 같은 것도 여기서 치운다.
      && !isEmptyQuestion(entry.text)
      && isQuestionStatus(entry.status)
    ))
    .slice(0, QUESTION_LIMIT);
}
