import test from "node:test";
import assert from "node:assert/strict";

import {
  addArchiveEntry,
  ARCHIVE_LIMIT,
  filterArchive,
  formatArchiveDate,
  sanitizeArchive,
  toArchiveEntry,
} from "../src/domain/meeting-archive.js";
import { createInitialState } from "../src/domain/office-state.js";
import { startMeeting } from "../src/domain/meeting.js";

const employees = [
  { id: "hyunwoo", name: "현우" },
  { id: "jinwoo", name: "진우" },
  { id: "seoyeon", name: "서연" },
];

test("끝난 회의를 보관용 기록으로 만든다", () => {
  const state = createInitialState();
  const meeting = startMeeting("auth-strategy", state.meetings);
  const entry = toArchiveEntry(meeting, employees, new Date(2026, 7, 3, 15, 0));

  assert.equal(entry.title, "인증 구조 결정 회의");
  assert.equal(entry.turns.length, meeting.turns.length);
  assert.equal(entry.turns[0].speakerName, "현우");
  assert.ok(entry.participants.includes("진우"));
  assert.match(entry.decision, /절충안을 채택합니다/);
  assert.equal(entry.live, false);
  assert.throws(() => toArchiveEntry({ turns: [] }, employees), /보관할 회의 내용이 없습니다/);
});

test("보관 목록은 최신순으로 쌓이고 중복과 한도를 지킨다", () => {
  const entry = { id: "a", title: "회의 A", turns: [] };
  const added = addArchiveEntry([], entry);
  const duplicated = addArchiveEntry(added, entry);
  const second = addArchiveEntry(added, { id: "b", title: "회의 B", turns: [] });

  assert.deepEqual(added.map(({ id }) => id), ["a"]);
  assert.equal(duplicated.length, 1);
  assert.deepEqual(second.map(({ id }) => id), ["b", "a"]);

  const many = Array.from({ length: ARCHIVE_LIMIT + 10 }, (unused, index) => ({
    id: `e${index}`, title: "회의", turns: [],
  }));
  assert.equal(addArchiveEntry(many, { id: "new", title: "새 회의", turns: [] }).length, ARCHIVE_LIMIT);
});

test("팀과 검색어로 회의록을 찾는다", () => {
  const entries = [
    { id: "1", teamId: "alpha", title: "설계 회의", agenda: "구조", decision: "채택", participants: ["진우"], turns: [{ content: "토큰 방식" }] },
    { id: "2", teamId: "beta", title: "지원 회의", agenda: "응대", decision: null, participants: ["도윤"], turns: [{ content: "문의 정리" }] },
  ];

  assert.deepEqual(filterArchive(entries, { teamId: "alpha" }).map(({ id }) => id), ["1"]);
  assert.deepEqual(filterArchive(entries, { query: "토큰" }).map(({ id }) => id), ["1"]);
  assert.deepEqual(filterArchive(entries, { query: "도윤" }).map(({ id }) => id), ["2"]);
  assert.equal(filterArchive(entries, {}).length, 2);
  assert.equal(filterArchive(entries, { query: "없는말" }).length, 0);
});

test("저장된 기록에서 잘못된 항목을 걸러낸다", () => {
  const cleaned = sanitizeArchive([
    { id: "1", title: "회의", turns: [] },
    { id: 2, title: "숫자 아이디", turns: [] },
    null,
    { id: "3", title: "턴 없음" },
  ]);

  assert.deepEqual(cleaned.map(({ id }) => id), ["1"]);
  assert.deepEqual(sanitizeArchive(null), []);
});

test("보관 시각을 사람이 읽는 형식으로 바꾼다", () => {
  assert.ok(formatArchiveDate(new Date(2026, 7, 3, 15, 30).toISOString()).includes("2026"));
  assert.equal(formatArchiveDate("깨진값"), "");
});
