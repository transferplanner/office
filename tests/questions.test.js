import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  addQuestion,
  answerQuestion,
  buildAnswerBlock,
  createQuestion,
  dismissQuestion,
  isWaitingForAnswer,
  markAnswersDelivered,
  pendingQuestions,
  QUESTION_LIMIT,
  sanitizeQuestions,
  unreadAnswers,
  isEmptyQuestion,
} from "../src/domain/questions.js";
import { buildAssignmentPrompt, parseProgress } from "../src/domain/workday.js";
import { handleUiAction } from "../src/domain/app-controller.js";

function make(overrides = {}) {
  return createQuestion({
    id: overrides.id ?? "q1",
    employeeId: overrides.employeeId ?? "sua",
    employeeName: "수아",
    task: "랜딩 문구 점검",
    unitName: "프로젝트 알파",
    assignmentId: overrides.assignmentId ?? "a1",
    text: overrides.text ?? "환불을 자동으로 할지 수동으로 할지 정해 주세요.",
    askedAt: "2026-08-04T09:00:00.000Z",
  });
}

test("질문은 대기 상태로 만들어진다", () => {
  const question = make();

  assert.equal(question.status, "pending");
  assert.equal(question.answer, "");
  assert.equal(question.employeeName, "수아");
});

test("빈 질문과 주인 없는 질문은 거부한다", () => {
  assert.throws(() => make({ text: "   " }), /질문 내용/);
  assert.throws(() => createQuestion({ id: "q", employeeId: "", text: "뭐" }), /직원 정보/);
});

test("같은 일로 같은 질문을 또 올려도 쌓이지 않는다", () => {
  const entries = addQuestion([], make());
  const again = addQuestion(entries, make({ id: "q2" }));

  assert.equal(again.length, 1);
  assert.equal(addQuestion(entries, make({ id: "q3", text: "다른 질문" })).length, 2);
});

test("질문은 한도를 넘지 않는다", () => {
  let entries = [];
  for (let index = 0; index < QUESTION_LIMIT + 5; index += 1) {
    entries = addQuestion(entries, make({ id: `q${index}`, text: `질문 ${index}` }));
  }
  assert.equal(entries.length, QUESTION_LIMIT);
});

test("답을 달면 상태와 내용이 남는다", () => {
  const entries = answerQuestion([make()], "q1", "자동으로 하되 3만원 초과는 확인받으세요.", "T1");

  assert.equal(entries[0].status, "answered");
  assert.match(entries[0].answer, /3만원 초과/);
  assert.equal(entries[0].answeredAt, "T1");
  assert.throws(() => answerQuestion([make()], "q1", "  "), /답변 내용/);
});

test("보류하면 대기에서 빠진다", () => {
  const entries = dismissQuestion([make()], "q1", "T1");

  assert.equal(entries[0].status, "dismissed");
  assert.equal(pendingQuestions(entries).length, 0);
});

test("답을 기다리는 일인지 알아본다", () => {
  const entries = [make()];

  assert.equal(isWaitingForAnswer(entries, { employeeId: "sua", assignmentId: "a1" }), true);
  assert.equal(isWaitingForAnswer(entries, { employeeId: "sua", assignmentId: "a2" }), false);
  assert.equal(isWaitingForAnswer(entries, { employeeId: "minji", assignmentId: "a1" }), false);
  assert.equal(
    isWaitingForAnswer(answerQuestion(entries, "q1", "답", "T"), { employeeId: "sua", assignmentId: "a1" }),
    false,
  );
});

test("아직 전달 안 된 답만 골라 한 번만 싣는다", () => {
  const answered = answerQuestion([make()], "q1", "자동으로 하세요.", "T1");

  assert.equal(unreadAnswers(answered, "sua").length, 1);
  assert.equal(unreadAnswers(answered, "minji").length, 0);

  const delivered = markAnswersDelivered(answered, ["q1"], "T2");
  assert.equal(unreadAnswers(delivered, "sua").length, 0);
});

test("답변 블록에 질문과 답이 함께 들어간다", () => {
  const block = buildAnswerBlock([{ text: "환불 정책", answer: "자동으로 하세요." }]);

  assert.match(block, /\[사장 답변\]/);
  assert.match(block, /환불 정책/);
  assert.match(block, /자동으로 하세요/);
  assert.match(block, /같은 것을 다시 묻지 마세요/);
  assert.equal(buildAnswerBlock([]), "");
});

test("저장본에서 깨진 질문을 걸러 낸다", () => {
  const restored = sanitizeQuestions([make(), { id: "x", employeeId: "y", text: "", status: "pending" }, null]);

  assert.equal(restored.length, 1);
});

test("보고에서 질문 칸을 읽고 다른 칸과 섞이지 않는다", () => {
  const parsed = parseProgress([
    "[상태] 막힘",
    "[산출물]",
    "landing-a.md",
    "제목: 늦게 시작해도 따라잡는 8주 플랜",
    "[내용] 인스타 문구부터 확인했습니다.",
    "[다음 할 일] 블로그 제목 표에 추가",
    "[질문] 할인율을 얼마까지 쓸 수 있는지 정해 주세요.",
  ].join("\n"));

  assert.equal(parsed.question, "할인율을 얼마까지 쓸 수 있는지 정해 주세요.");
  assert.equal(parsed.nextStep, "블로그 제목 표에 추가");
  assert.match(parsed.note, /인스타 문구/);
  assert.ok(!parsed.note.includes("질문"));
});

test("질문 없다는 표현은 질문으로 세지 않는다", () => {
  for (const blank of ["없음", "없습니다", "해당 없음", "-", "N/A"]) {
    const parsed = parseProgress(`[상태] 완료\n[내용] 끝냈습니다.\n[질문] ${blank}`);
    assert.equal(parsed.question, "", `"${blank}"이 질문으로 잡혔습니다.`);
  }
});

test("업무 프롬프트에 질문 칸과 남용 방지 문구가 있다", () => {
  const { system, prompt } = buildAssignmentPrompt({
    employee: { name: "수아", role: "콘텐츠 마케터" },
    unitName: "알파", leaderTitle: "본부장", leaderName: "서연",
    task: "문구 점검", knowledge: null, priorNote: "",
    answerBlock: buildAnswerBlock([{ text: "할인율", answer: "20%까지 됩니다." }]),
  });

  assert.match(system, /\[질문\]/);
  assert.match(system, /질문은 함부로 올리지 마세요/);
  assert.match(system, /답이 올 때까지 멈춥니다/);
  assert.match(prompt, /20%까지 됩니다/);
});

function baseState() {
  return {
    questions: { entries: [make()], answeringId: null, error: null },
  };
}

test("컨트롤러: 답변과 보류가 반영된다", () => {
  const answered = handleUiAction(baseState(), {
    type: "answer-question", questionId: "q1", answer: "자동으로 하세요.", at: "T1",
  }).state;
  assert.equal(answered.questions.entries[0].status, "answered");
  assert.equal(answered.questions.answeringId, null);

  const dismissed = handleUiAction(baseState(), {
    type: "dismiss-question", questionId: "q1", at: "T1",
  }).state;
  assert.equal(dismissed.questions.entries[0].status, "dismissed");
});

test("컨트롤러: 빈 답변은 오류를 남기고 질문을 그대로 둔다", () => {
  const { state } = handleUiAction(baseState(), {
    type: "answer-question", questionId: "q1", answer: "   ", at: "T1",
  });

  assert.equal(state.questions.entries[0].status, "pending");
  assert.match(state.questions.error, /답변 내용/);
});

test("컨트롤러: 답하기를 누르면 그 질문만 입력 상태가 된다", () => {
  const { state, focusSelector } = handleUiAction(baseState(), { type: "begin-answer", questionId: "q1" });

  assert.equal(state.questions.answeringId, "q1");
  assert.match(focusSelector, /question-answer/);
  assert.equal(handleUiAction(state, { type: "cancel-answer" }).state.questions.answeringId, null);
});

test("답이 필요 없는 문구는 질문으로 안 본다", () => {
  const empties = [
    "없음", "없음.", "없습니다", "없다", "해당 없음", "해당사항 없음",
    "질문 없음", "특이사항 없음", "N/A", "n/a", "none", "None.", "-", "–", "—",
    // 앞에 목록 기호가 붙어 오는 경우. 실제로 이 형태가 사장실에 올라왔다.
    "- 없음.", "– 없음.", "— 없음", "• 없음", "* 없음", "· 없음",
    // 여러 줄이지만 전부 빈 말인 경우
    "- 없음.\n- 없음.",
    "", "   ", "\n\n",
  ];

  for (const text of empties) {
    assert.equal(isEmptyQuestion(text), true, `걸러야 함: ${JSON.stringify(text)}`);
  }
});

test("진짜 질문은 그대로 둔다", () => {
  const real = [
    "결제 수단을 토스로 갈까요 포트원으로 갈까요?",
    "- 가격을 얼마로 정할지 알려주세요.",
    "없는 자료가 있어서 진행이 어렵습니다. 어디서 받을까요?",
    "해당 없음이라고 적힌 칸을 비워도 되나요?",
  ];

  for (const text of real) {
    assert.equal(isEmptyQuestion(text), false, `남겨야 함: ${JSON.stringify(text)}`);
  }
});

test("이미 올라와 있던 빈 말 질문도 불러올 때 걸러진다", () => {
  const restored = sanitizeQuestions([
    { id: "q1", employeeId: "e1", text: "결제 수단을 정해 주세요.", status: "pending" },
    { id: "q2", employeeId: "e2", text: "- 없음.", status: "pending" },
    { id: "q3", employeeId: "e3", text: "해당 없음", status: "answered" },
    { id: "q4", employeeId: "e4", text: "가격을 얼마로 할까요?", status: "pending" },
  ]);

  assert.deepEqual(restored.map(({ id }) => id), ["q1", "q4"]);
});
