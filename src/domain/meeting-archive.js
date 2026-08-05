export const ARCHIVE_LIMIT = 200;

// 끝난 회의를 보관용 기록으로 만든다.
export function toArchiveEntry(meeting, employees, now = new Date()) {
  if (!Array.isArray(meeting?.turns) || meeting.turns.length === 0) {
    throw new Error("보관할 회의 내용이 없습니다.");
  }

  const nameById = new Map(employees.map(({ id, name }) => [id, name]));
  const turns = meeting.turns.map((turn) => ({
    speakerId: turn.speakerId,
    speakerName: nameById.get(turn.speakerId) ?? turn.speakerId,
    stance: turn.stance,
    content: turn.content,
    live: Boolean(turn.live),
  }));
  const decision = [...turns].reverse().find(({ stance }) => stance === "decision") ?? null;

  return {
    id: `${meeting.id ?? "meeting"}-${now.getTime()}`,
    meetingId: meeting.id ?? null,
    teamId: meeting.teamId ?? null,
    subTeamId: meeting.subTeamId ?? null,
    title: meeting.title ?? "회의",
    agenda: meeting.agenda ?? "",
    custom: Boolean(meeting.custom),
    live: turns.some(({ live }) => live),
    participants: [...new Set(turns.map(({ speakerName }) => speakerName))],
    decision: decision?.content ?? null,
    turns,
    recordedAt: now.toISOString(),
  };
}

export function addArchiveEntry(entries, entry) {
  const list = Array.isArray(entries) ? entries : [];
  if (list.some((existing) => existing.id === entry.id)) return list;
  return [entry, ...list].slice(0, ARCHIVE_LIMIT);
}

export function sanitizeArchive(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry
      && typeof entry.id === "string"
      && typeof entry.title === "string"
      && Array.isArray(entry.turns))
    .slice(0, ARCHIVE_LIMIT);
}

export function filterArchive(entries, { teamId = null, query = "" } = {}) {
  const keyword = query.trim().toLocaleLowerCase("ko-KR");

  return entries.filter((entry) => {
    if (teamId && entry.teamId !== teamId) return false;
    if (keyword.length === 0) return true;
    const haystack = [
      entry.title,
      entry.agenda,
      entry.decision ?? "",
      ...entry.participants,
      ...entry.turns.map(({ content }) => content),
    ].join(" ").toLocaleLowerCase("ko-KR");
    return haystack.includes(keyword);
  });
}

export function formatArchiveDate(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
