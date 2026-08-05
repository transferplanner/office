import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  buildLinkKnowledge,
  createLinkPayload,
  isLinkFile,
  linkFileName,
  normalizeLinkUrl,
  parseLinkPayload,
} from "../src/domain/repository-links.js";
import {
  folderOf,
  baseNameOf,
  groupByFolder,
  selectFolderUploads,
  selectKnowledgeFiles,
  MAX_FOLDER_UPLOAD_FILES,
} from "../src/domain/repository.js";

test("주소를 정규화하고 잘못된 주소는 거부한다", () => {
  assert.equal(normalizeLinkUrl("example.com/docs"), "https://example.com/docs");
  assert.equal(normalizeLinkUrl("https://a.io/x?y=1"), "https://a.io/x?y=1");
  assert.throws(() => normalizeLinkUrl(""), /주소를 입력/);
  assert.throws(() => normalizeLinkUrl("ftp://example.com"), /http 또는 https/);
  assert.throws(() => normalizeLinkUrl("localhost체크"), /형식/);
});

test("링크 페이로드를 만들고 제목이 없으면 호스트를 쓴다", () => {
  const payload = createLinkPayload({
    title: " ",
    url: "notion.so/team/auth-doc",
    note: "  인증 결정 사항  ",
    addedBy: "사장",
    addedAt: "2026-08-04T10:00:00.000Z",
  });

  assert.equal(payload.kind, "link");
  assert.equal(payload.title, "notion.so");
  assert.equal(payload.url, "https://notion.so/team/auth-doc");
  assert.equal(payload.note, "인증 결정 사항");
});

test("링크 파일 이름은 안전한 문자만 남긴다", () => {
  assert.equal(linkFileName("설계/문서: v2?", "https://a.io"), "설계 문서 v2.link.json");
  assert.equal(linkFileName("", "https://docs.example.com/x"), "docs.example.com.link.json");
  assert.ok(isLinkFile(linkFileName("아무거나", "https://a.io")));
});

test("저장된 링크 파일을 되읽고 깨진 것은 null", () => {
  const payload = createLinkPayload({ title: "문서", url: "https://a.io", note: "" });
  const parsed = parseLinkPayload(JSON.stringify(payload), "문서.link.json");

  assert.equal(parsed.title, "문서");
  assert.equal(parsed.url, "https://a.io/");
  assert.equal(parseLinkPayload("깨진 JSON", "x.link.json"), null);
  assert.equal(parseLinkPayload(JSON.stringify({ kind: "link", url: "ftp://x" }), "x"), null);
});

test("링크 지식 블록은 본문을 지어내지 말라고 명시한다", () => {
  const block = buildLinkKnowledge([
    { title: "인증 문서", url: "https://a.io/auth", note: "로그인 흐름" },
  ]);

  assert.match(block, /참고 링크/);
  assert.match(block, /지어내지 마세요/);
  assert.match(block, /인증 문서: https:\/\/a.io\/auth \(로그인 흐름\)/);
  assert.equal(buildLinkKnowledge([]), null);
});

test("폴더 경로를 나누고 목록을 폴더별로 묶는다", () => {
  assert.equal(folderOf("docs/api/auth.md"), "docs/api");
  assert.equal(folderOf("readme.md"), "");
  assert.equal(baseNameOf("docs/api/auth.md"), "auth.md");

  const grouped = groupByFolder([
    { name: "readme.md" },
    { name: "docs/a.md" },
    { name: "docs/b.md" },
    { name: "src/x.js" },
  ]);
  assert.deepEqual(grouped.map(({ folder, files }) => [folder, files.length]), [
    ["", 1], ["docs", 2], ["src", 1],
  ]);
});

test("폴더 업로드는 잡동사니와 초과분을 걸러 낸다", () => {
  const make = (path, size = 100) => ({ name: path.split("/").pop(), size, webkitRelativePath: path });
  const picked = [
    make("proj/docs/spec.md"),
    make("proj/node_modules/lib/index.js"),
    make("proj/.git/config"),
    make("proj/too-big.bin", 20 * 1024 * 1024),
    make("proj/src/app.js"),
  ];

  const { uploads, skipped } = selectFolderUploads(picked);

  assert.deepEqual(uploads.map(({ relativePath }) => relativePath), [
    "proj/docs/spec.md",
    "proj/src/app.js",
  ]);
  assert.equal(skipped, 3);
});

test("폴더 업로드는 100개 한도를 지킨다", () => {
  const many = Array.from({ length: MAX_FOLDER_UPLOAD_FILES + 10 }, (_, i) => ({
    name: `f${i}.txt`, size: 10, webkitRelativePath: `pack/f${i}.txt`,
  }));

  const { uploads, skipped } = selectFolderUploads(many);

  assert.equal(uploads.length, MAX_FOLDER_UPLOAD_FILES);
  assert.equal(skipped, 10);
});

test("지식 선택에서 링크 파일은 빠지고 폴더 지정 시 그 폴더가 우선한다", () => {
  const files = [
    { name: "readme.md", contentType: "text/markdown", size: 100 },
    { name: "메모.link.json", contentType: "application/json", size: 100 },
    { name: "docs/spec.md", contentType: "text/markdown", size: 100 },
    { name: "docs/api/auth.md", contentType: "text/markdown", size: 100 },
  ];

  assert.deepEqual(selectKnowledgeFiles(files).map(({ name }) => name), [
    "readme.md", "docs/spec.md", "docs/api/auth.md",
  ]);
  assert.deepEqual(selectKnowledgeFiles(files, { folder: "docs" }).map(({ name }) => name), [
    "docs/spec.md", "docs/api/auth.md", "readme.md",
  ]);
});
