import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  ATTACHMENT_LIMIT,
  ATTACHMENT_TEXT_LIMIT,
  addAttachment,
  attachmentKind,
  createAttachment,
  isReadableFile,
  removeAttachment,
  toDocs,
} from "../src/domain/company-attachments.js";

test("읽을 수 있는 파일인지 이름으로 가른다", () => {
  assert.equal(isReadableFile("설명서.txt"), true);
  assert.equal(isReadableFile("계획.md"), true);
  assert.equal(isReadableFile("자료.csv"), true);
  assert.equal(isReadableFile("설정.json"), true);
  assert.equal(isReadableFile("app.js"), true);
  assert.equal(isReadableFile("사용설명서.docx"), true);

  assert.equal(isReadableFile("제안서.pdf"), false);
  assert.equal(isReadableFile("로고.png"), false);
  assert.equal(isReadableFile("발표.pptx"), false);
  assert.equal(isReadableFile(""), false);
  assert.equal(isReadableFile(null), false);
});

test("파일 종류를 구분한다", () => {
  assert.equal(attachmentKind("메모.txt"), "text");
  assert.equal(attachmentKind("설명서.docx"), "docx");
  assert.equal(attachmentKind("제안서.pdf"), "unsupported");
});

test("첨부를 만들 때 이름과 내용이 있어야 한다", () => {
  assert.throws(() => createAttachment({ name: "", text: "본문" }), /파일 이름/);
  assert.throws(() => createAttachment({ name: "빈파일.txt", text: "   " }), /읽을 내용/);
});

test("첨부는 이름과 글자 수를 함께 담는다", () => {
  const attachment = createAttachment({ name: "설명서.txt", text: "추합은 7차까지 관리합니다." });

  assert.equal(attachment.name, "설명서.txt");
  assert.equal(attachment.text, "추합은 7차까지 관리합니다.");
  assert.equal(attachment.chars, 15);
  assert.ok(attachment.id.length > 0);
});

test("너무 긴 파일은 잘라서 담고 잘렸다고 표시한다", () => {
  const attachment = createAttachment({ name: "긴문서.txt", text: "가".repeat(ATTACHMENT_TEXT_LIMIT + 500) });

  assert.equal(attachment.text.length, ATTACHMENT_TEXT_LIMIT);
  assert.equal(attachment.truncated, true);
});

test("같은 이름을 다시 붙이면 덮어쓴다", () => {
  const first = createAttachment({ name: "설명서.txt", text: "예전 내용" });
  const second = createAttachment({ name: "설명서.txt", text: "새 내용" });

  const list = addAttachment(addAttachment([], first), second);
  assert.equal(list.length, 1);
  assert.equal(list[0].text, "새 내용");
});

test("첨부 개수에는 상한이 있다", () => {
  let list = [];
  for (let index = 0; index < ATTACHMENT_LIMIT + 3; index += 1) {
    list = addAttachment(list, createAttachment({ name: `파일${index}.txt`, text: "내용" }));
  }
  assert.equal(list.length, ATTACHMENT_LIMIT);
});

test("첨부를 지운다", () => {
  const attachment = createAttachment({ name: "설명서.txt", text: "내용" });
  const list = addAttachment([], attachment);

  assert.deepEqual(removeAttachment(list, attachment.id), []);
  assert.equal(removeAttachment(list, "없는-것").length, 1);
});

test("직접 쓴 글과 첨부가 하나의 자료 묶음이 된다", () => {
  const docs = toDocs("직접 적은 내용", [
    createAttachment({ name: "설명서.txt", text: "설명서 본문" }),
    createAttachment({ name: "전략.md", text: "전략 본문" }),
  ]);

  assert.equal(docs.length, 3);
  assert.equal(docs[0].title, "상세 자료");
  assert.equal(docs[0].body, "직접 적은 내용");
  assert.equal(docs[1].title, "설명서.txt");
  assert.equal(docs[1].body, "설명서 본문");
});

test("직접 쓴 글이 없으면 첨부만 담는다", () => {
  const docs = toDocs("   ", [createAttachment({ name: "설명서.txt", text: "본문" })]);

  assert.equal(docs.length, 1);
  assert.equal(docs[0].title, "설명서.txt");
});

test("아무것도 없으면 빈 묶음이다", () => {
  assert.deepEqual(toDocs("", []), []);
  assert.deepEqual(toDocs(null, null), []);
});
