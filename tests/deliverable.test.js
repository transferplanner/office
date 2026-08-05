import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  ABSTRACTION_BAN,
  buildDeliverableRules,
  buildOwnershipRules,
  deliverableKindFor,
  hasRealDeliverable,
  splitDeliverable,
} from "../src/domain/deliverable.js";
import { buildAssignmentPrompt, parseProgress } from "../src/domain/workday.js";
import { buildDepartmentPrompt } from "../src/domain/department-work.js";
import { collectDecisions, collectDeliverables } from "../src/domain/continuity.js";
import { buildTurnPrompt } from "../src/domain/live-meeting.js";

test("역할마다 요구하는 산출물 형태가 다르다", () => {
  assert.equal(deliverableKindFor("프론트엔드 개발자").label, "코드");
  assert.equal(deliverableKindFor("사용자 경험 디자이너").label, "화면 명세");
  assert.equal(deliverableKindFor("서비스 기획자").label, "기획 표");
  assert.equal(deliverableKindFor("콘텐츠 마케터").label, "문안");
  assert.equal(deliverableKindFor("회계 담당").label, "계산 내역");
  assert.equal(deliverableKindFor("고객 지원 담당").label, "응대문");
  assert.equal(deliverableKindFor("알 수 없는 직무").label, "산출물");
});

test("산출물 규칙에 조사와 금지 사항이 함께 들어간다", () => {
  assert.match(buildDeliverableRules("프론트엔드 개발자"), /코드를 직접 넣습니다/);
  assert.match(buildDeliverableRules("회계 담당"), /계산 내역을 직접 넣습니다/);
  assert.match(buildDeliverableRules("기획자"), /빈칸을 남기지 마세요/);
  assert.match(buildDeliverableRules("개발자"), /다음은 하지 마세요/);
});

test("추상어 금지 문구가 실제 표현을 집어낸다", () => {
  assert.match(ABSTRACTION_BAN, /검토했습니다/);
  assert.match(ABSTRACTION_BAN, /고도화/);
});

test("산출물 칸만 골라낸다", () => {
  const content = "[상태] 완료\n[산출물]\nsrc/a.js\nconst x = 1;\n[내용] 결정 사항";

  assert.match(splitDeliverable(content), /const x = 1;/);
  assert.ok(!splitDeliverable(content).includes("결정 사항"));
  assert.equal(splitDeliverable("[상태] 완료"), "");
});

test("말뿐인 산출물은 실물로 인정하지 않는다", () => {
  assert.equal(hasRealDeliverable("정리했습니다"), false);
  assert.equal(hasRealDeliverable("검토했고 다음 단계로 진행하겠습니다"), false);
  assert.equal(hasRealDeliverable(""), false);
  assert.equal(hasRealDeliverable("src/auth.js\nexport function sign(payload) { return payload; }"), true);
});

test("어제까지 만든 산출물을 이어붙인다", () => {
  const workday = {
    assignments: [
      { employeeName: "민지", task: "로그인 화면", deliverable: "screen: login\nbutton: 확인" },
      { employeeName: "진우", task: "토큰", deliverable: "" },
    ],
  };
  const collected = collectDeliverables(workday);

  assert.match(collected, /민지 \/ 로그인 화면/);
  assert.match(collected, /button: 확인/);
  assert.ok(!collected.includes("진우"), "산출물 없는 항목은 빼야 합니다.");
  assert.equal(collectDeliverables(null), "");
});

test("해당 조직의 회의 결정만 모은다", () => {
  const entries = [
    { title: "인증 회의", decision: "리프레시 토큰 도입", teamId: "alpha", subTeamId: null },
    { title: "다른 팀 회의", decision: "무관", teamId: "beta", subTeamId: null },
    { title: "결정 없는 회의", decision: "", teamId: "alpha", subTeamId: null },
  ];
  const collected = collectDecisions(entries, { teamId: "alpha" });

  assert.match(collected, /리프레시 토큰 도입/);
  assert.ok(!collected.includes("무관"));
  assert.ok(!collected.includes("결정 없는 회의"));
  assert.equal(collectDecisions([], {}), "");
});

test("회의 발언은 근거를 요구하고 억지 반대를 막는다", () => {
  const base = {
    meeting: { title: "인증 회의", agenda: "토큰 만료 정책" },
    speaker: { name: "현우", role: "백엔드 개발자", department: "개발부" },
    priorTurns: [],
    employees: [{ id: "hyunwoo", name: "현우" }],
  };

  const oppose = buildTurnPrompt({ ...base, turn: { stance: "oppose" } });
  assert.match(oppose.prompt, /이견 없습니다/);
  assert.match(oppose.system, /근거를 붙이세요/);
  assert.match(oppose.system, /다음은 하지 마세요/);

  const decision = buildTurnPrompt({ ...base, turn: { stance: "decision" } });
  assert.match(decision.prompt, /버린 방안과 그 이유/);
});

test("직무마다 첫 행동이 다르게 잡힌다", () => {
  assert.match(buildOwnershipRules("콘텐츠 마케터"), /인스타그램/);
  assert.match(buildOwnershipRules("고객 지원 담당"), /상담과 문의 기록/);
  assert.match(buildOwnershipRules("백엔드 개발자"), /코드 경로/);
  assert.match(buildOwnershipRules("아무 직무"), /이 일은 당신 것입니다/);
});

test("업무 프롬프트에 태도 블록과 다음 할 일 칸이 들어간다", () => {
  const { system, prompt } = buildAssignmentPrompt({
    employee: { name: "수아", role: "콘텐츠 마케터" },
    unitName: "알파", leaderTitle: "본부장", leaderName: "서연",
    task: "유입 채널별 랜딩 문구 점검",
    knowledge: null, priorNote: "",
    priorNextStep: "인스타그램 최근 게시물 10개의 문구를 표로 정리",
  });

  assert.match(system, /이 일은 당신 것입니다/);
  assert.match(system, /인스타그램/);
  assert.match(system, /\[다음 할 일\]/);
  assert.match(prompt, /내가 스스로 정해 둔 다음 할 일/);
  assert.match(prompt, /게시물 10개의 문구/);
});

test("다음 할 일을 읽어 들이고 내용과 섞이지 않는다", () => {
  const parsed = parseProgress(
    "[상태] 진행중\n[산출물]\n랜딩 A안: 제목 - 늦게 시작해도 따라잡는 8주 편입 플랜\n[내용] 인스타 프로필 링크 문구부터 확인했습니다.\n[다음 할 일] 블로그 상위 3개 글의 제목을 같은 표에 추가",
  );

  assert.equal(parsed.nextStep, "블로그 상위 3개 글의 제목을 같은 표에 추가");
  assert.ok(!parsed.note.includes("다음 할 일"));
  assert.match(parsed.note, /인스타 프로필/);
});

test("부서 프롬프트도 지난번 다음 할 일에서 이어 시작한다", () => {
  const { system, prompt } = buildDepartmentPrompt({
    employee: { id: "sua", name: "수아", role: "콘텐츠 마케터" },
    departmentName: "마케팅부",
    instruction: "상품 가치 전달 문구를 점검하세요.",
    apps: [],
    priorReports: [
      { employeeId: "doyoon", employeeName: "도윤", note: "상담 정리", deliverable: "", nextStep: "다른 일" },
      { employeeId: "sua", employeeName: "수아", note: "문구 점검", deliverable: "", nextStep: "랜딩 B안 작성" },
    ],
  });

  assert.match(system, /이 일은 당신 것입니다/);
  assert.match(prompt, /내가 지난번에 스스로 정해 둔 다음 할 일/);
  assert.match(prompt, /랜딩 B안 작성/);
  assert.ok(!prompt.includes("다른 일"), "남의 다음 할 일을 가져오면 안 됩니다.");
});

test("저장소 자료가 있으면 지어내지 말라고 못박는다", () => {
  const { prompt } = buildTurnPrompt({
    meeting: { title: "t", agenda: "a" },
    turn: { stance: "propose" },
    speaker: { name: "현우", role: "개발자", department: "개발부" },
    priorTurns: [],
    employees: [],
    knowledge: "auth.md: 토큰 만료 3600초",
    teamName: "알파",
  });

  assert.match(prompt, /그대로 인용해 근거로 쓰세요/);
  assert.match(prompt, /지어내지 마세요/);
});
