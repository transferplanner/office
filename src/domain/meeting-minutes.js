const stanceLabels = Object.freeze({
  propose: "제안",
  oppose: "반대",
  conditional: "조건부 찬성",
  decision: "결정",
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  return typeof value === "string" && EMAIL_PATTERN.test(value.trim());
}

export function buildMeetingMinutes(meeting, employees, dateLabel) {
  if (!Array.isArray(meeting?.turns) || meeting.turns.length === 0) {
    throw new Error("회의 내용이 없어 회의록을 만들 수 없습니다.");
  }

  const nameById = new Map(employees.map(({ id, name }) => [id, name]));
  const turnLines = meeting.turns.map((turn) => {
    const speaker = nameById.get(turn.speakerId) ?? turn.speakerId;
    return `- ${speaker} (${stanceLabels[turn.stance] ?? "발언"}): ${turn.content}`;
  });
  const decision = [...meeting.turns].reverse().find(({ stance }) => stance === "decision");

  const body = [
    `회의 제목: ${meeting.title}`,
    `안건: ${meeting.agenda}`,
    dateLabel ? `일시: ${dateLabel}` : null,
    "",
    "발언 내용:",
    ...turnLines,
    "",
    decision ? `최종 결정: ${decision.content}` : "최종 결정: (결정 없음)",
  ].filter((line) => line !== null).join("\n");

  return { subject: `[회의록] ${meeting.title}`, body };
}

function encodeUtf8Base64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export function buildGmailRawMessage({ to, subject, body }) {
  if (!isValidEmail(to)) {
    throw new Error("받는 사람 이메일 주소를 확인해 주세요.");
  }

  const message = [
    `To: ${to.trim()}`,
    `Subject: =?UTF-8?B?${encodeUtf8Base64(subject)}?=`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    encodeUtf8Base64(body),
  ].join("\r\n");

  return encodeUtf8Base64(message)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
