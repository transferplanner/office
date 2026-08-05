import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  availableTools,
  clipToolResult,
  evaluateExpression,
  findTool,
  safeFileName,
  safePageUrl,
  toolCatalog,
} from "../src/domain/tools.js";
import {
  decodeToolCalls,
  encodeAssistantTurn,
  encodeToolResults,
  encodeTools,
} from "../src/domain/tool-protocol.js";
import { createToolRunner } from "../src/services/tool-runner.js";
import { buildChatRequest, requestWithTools } from "../src/services/provider-api.js";

test("도구 목록에는 브라우저에서 못 돌 것이 없다", () => {
  const names = toolCatalog.map(({ name }) => name);

  assert.deepEqual(names, [
    "list_files", "read_file", "save_file",
    "search_archive", "read_reports", "fetch_page",
    "read_sheet", "search_analytics", "run_query", "read_inbox",
    "read_skill", "calculate", "today",
  ]);
  assert.ok(!names.includes("delete_file"), "삭제 도구는 넣지 않습니다.");
  assert.equal(findTool("read_file")?.parameters.required[0], "name");
  assert.equal(findTool("없는도구"), null);
});

test("페이지 주소는 웹 주소만 통과시킨다", () => {
  assert.equal(safePageUrl("https://example.com/pricing"), "https://example.com/pricing");
  assert.equal(safePageUrl("example.com"), "https://example.com/");
  assert.throws(() => safePageUrl("file:///etc/passwd"), /웹 주소만/);
  assert.throws(() => safePageUrl("javascript:alert(1)"), /웹 주소만|형식/);
  assert.throws(() => safePageUrl(""), /비어/);
  assert.throws(() => safePageUrl("그냥말"), /웹 주소만|형식/);
});

test("쓸 수 없는 도구는 목록에서 빼고 준다", () => {
  const offline = availableTools({ repositoryReady: false, googleReady: false }).map(({ name }) => name);
  const online = availableTools({ repositoryReady: true, googleReady: true }).map(({ name }) => name);

  assert.ok(!offline.includes("save_file"));
  assert.ok(!offline.includes("read_file"));
  assert.ok(!offline.includes("read_sheet"), "구글 미연결 시 시트 도구는 빠져야 합니다.");
  assert.ok(!offline.includes("read_inbox"));
  assert.ok(offline.includes("calculate"), "계산은 언제나 됩니다.");
  assert.ok(offline.includes("fetch_page"), "외부 페이지 읽기는 로그인과 무관합니다.");
  assert.ok(online.includes("save_file"));
  assert.ok(online.includes("search_analytics"));
});

test("팀 저장소 밖 경로는 막는다", () => {
  assert.equal(safeFileName("docs/api.md"), "docs/api.md");
  assert.equal(safeFileName("  src//auth/token.js "), "src/auth/token.js");
  assert.throws(() => safeFileName("../secret.txt"), /밖 경로/);
  assert.throws(() => safeFileName("/etc/passwd"), /밖 경로/);
  assert.throws(() => safeFileName("https://x.com/a"), /밖 경로/);
  assert.throws(() => safeFileName("   "), /비어/);
});

test("계산 도구는 숫자식만 받는다", () => {
  assert.equal(evaluateExpression("(120000 - 84000) / 120000 * 100"), 30);
  assert.equal(evaluateExpression("1,200 + 800"), 2000);
  assert.equal(evaluateExpression("50%"), 0.5);
  assert.throws(() => evaluateExpression("fetch('/x')"), /만 쓸 수 있습니다/);
  assert.throws(() => evaluateExpression("process.exit()"), /만 쓸 수 있습니다/);
  assert.throws(() => evaluateExpression("1/0"), /숫자가 아닙니다/);
  assert.throws(() => evaluateExpression(""), /비어 있습니다/);
});

test("긴 도구 결과는 잘라 낸다", () => {
  const long = "가".repeat(9000);

  assert.ok(clipToolResult(long).length < long.length);
  assert.match(clipToolResult(long), /생략됨/);
  assert.equal(clipToolResult("짧음"), "짧음");
});

test("제공자마다 도구 형식을 맞춰 보낸다", () => {
  const tools = [findTool("calculate")];

  assert.equal(encodeTools("openai", tools).tools[0].type, "function");
  assert.equal(encodeTools("openai", tools).tools[0].function.name, "calculate");
  assert.ok(encodeTools("anthropic", tools).tools[0].input_schema);
  assert.equal(encodeTools("google", tools).tools[0].functionDeclarations[0].name, "calculate");
  assert.equal(encodeTools("openai", []), null);
});

test("입력이 없는 도구는 구글에 매개변수를 안 보낸다", () => {
  const declaration = encodeTools("google", [findTool("today")]).tools[0].functionDeclarations[0];

  assert.equal(declaration.parameters, undefined);
});

test("제공자별 도구 호출 응답을 하나의 모양으로 읽는다", () => {
  assert.deepEqual(
    decodeToolCalls("openai", {
      choices: [{ message: { tool_calls: [{ id: "c1", function: { name: "calculate", arguments: '{"expression":"1+1"}' } }] } }],
    }),
    [{ id: "c1", name: "calculate", args: { expression: "1+1" } }],
  );
  assert.deepEqual(
    decodeToolCalls("anthropic", {
      content: [{ type: "text", text: "음" }, { type: "tool_use", id: "t1", name: "today", input: {} }],
    }),
    [{ id: "t1", name: "today", args: {} }],
  );
  assert.equal(
    decodeToolCalls("google", { candidates: [{ content: { parts: [{ functionCall: { name: "today", args: {} } }] } }] })[0].name,
    "today",
  );
  assert.deepEqual(decodeToolCalls("openai", { choices: [{ message: {} }] }), []);
});

test("깨진 인자 문자열은 빈 객체로 넘긴다", () => {
  const calls = decodeToolCalls("openai", {
    choices: [{ message: { tool_calls: [{ id: "c1", function: { name: "today", arguments: "{깨짐" } }] } }],
  });

  assert.deepEqual(calls[0].args, {});
});

test("도구 결과를 제공자 형식으로 되돌려 준다", () => {
  const results = [{ id: "c1", name: "calculate", output: "2", failed: false }];

  assert.equal(encodeToolResults("openai", results)[0].role, "tool");
  assert.equal(encodeToolResults("anthropic", results)[0].content[0].type, "tool_result");
  assert.ok(encodeToolResults("google", results)[0].parts[0].functionResponse);
  assert.equal(encodeToolResults("anthropic", [{ ...results[0], failed: true }])[0].content[0].is_error, true);
  assert.equal(encodeAssistantTurn("google", {}, [{ name: "today", args: {} }])[0].role, "model");
});

test("대화 기록이 요청에 이어 붙는다", () => {
  const body = JSON.parse(buildChatRequest("openai", "k", {
    model: "m", system: "s", prompt: "p",
    history: [{ role: "tool", tool_call_id: "c1", content: "2" }],
  }).options.body);

  assert.equal(body.messages.length, 3);
  assert.equal(body.messages[2].role, "tool");
});

function makeRunner(overrides = {}) {
  return createToolRunner({
    listFiles: async () => [{ name: "docs/spec.md", size: 120, downloadUrl: "u" }],
    readFile: async () => "스펙 본문",
    saveFile: async () => {},
    searchArchive: async () => [{ title: "인증 회의", decision: "리프레시 토큰" }],
    readReports: async () => [{ employeeName: "민지", deliverable: "화면 명세", note: "" }],
    now: () => new Date("2026-08-04T00:00:00Z"),
    ...overrides,
  });
}

test("도구 실행기가 실제 자료를 돌려준다", async () => {
  const run = makeRunner();

  assert.match(await run("list_files", {}), /docs\/spec\.md/);
  assert.equal(await run("read_file", { name: "docs/spec.md" }), "스펙 본문");
  assert.match(await run("search_archive", { query: "인증" }), /리프레시 토큰/);
  assert.match(await run("read_reports", {}), /민지: 화면 명세/);
  assert.match(await run("calculate", { expression: "2*3" }), /= 6/);
  assert.match(await run("today", {}), /2026/);
});

test("파일 이름만 대도 찾아 준다", async () => {
  assert.equal(await makeRunner()("read_file", { name: "spec.md" }), "스펙 본문");
});

test("없는 파일은 있는 목록을 알려 주며 막는다", async () => {
  await assert.rejects(
    () => makeRunner()("read_file", { name: "없다.md" }),
    /있는 파일: docs\/spec\.md/,
  );
});

test("저장 도구는 내용을 검사하고 안전한 이름으로만 저장한다", async () => {
  const saved = [];
  const run = makeRunner({ saveFile: async (name, content) => { saved.push({ name, content }); } });

  assert.match(await run("save_file", { name: "src/a.js", content: "const a = 1;" }), /저장했습니다/);
  assert.deepEqual(saved[0], { name: "src/a.js", content: "const a = 1;" });
  await assert.rejects(() => run("save_file", { name: "a.js", content: "  " }), /비어 있습니다/);
  await assert.rejects(() => run("save_file", { name: "../a.js", content: "x" }), /밖 경로/);
});

test("없는 도구를 부르면 막는다", async () => {
  await assert.rejects(() => makeRunner()("없는도구", {}), /없는 도구/);
});

test("구글 도구는 연결됐을 때만 돌고 인자를 검사한다", async () => {
  const calls = [];
  const run = makeRunner({
    google: {
      readSheet: async (id, range) => { calls.push(["sheet", id, range]); return "A | B"; },
      readSearchAnalytics: async (site, opts) => { calls.push(["gsc", site, opts.dimension]); return "검색어 표"; },
      readInbox: async ({ query }) => { calls.push(["inbox", query]); return "문의 목록"; },
    },
  });

  assert.equal(await run("read_sheet", { spreadsheetId: "abc", range: "시트1!A1:C9" }), "A | B");
  assert.deepEqual(calls[0], ["sheet", "abc", "시트1!A1:C9"]);

  assert.equal(await run("search_analytics", {
    siteUrl: "https://x.com/", startDate: "2026-07-01", endDate: "2026-07-31",
  }), "검색어 표");
  assert.deepEqual(calls[1], ["gsc", "https://x.com/", "query"]);

  assert.equal(await run("read_inbox", {}), "문의 목록");
  await assert.rejects(() => run("read_sheet", { spreadsheetId: " " }), /시트 식별자/);
  await assert.rejects(
    () => run("search_analytics", { siteUrl: "https://x.com/", startDate: "2026-07-01" }),
    /종료일/,
  );
});

test("쿼리 도구는 읽기 쿼리만 실행한다", async () => {
  const calls = [];
  const run = makeRunner({
    google: { runBigQuery: async (project, sql) => { calls.push([project, sql]); return "행1"; } },
  });

  assert.equal(await run("run_query", { projectId: "p1", query: "SELECT 1" }), "행1");
  assert.equal(await run("run_query", { projectId: "p1", query: "WITH a AS (SELECT 1) SELECT * FROM a" }), "행1");
  assert.equal(calls.length, 2);

  await assert.rejects(() => run("run_query", { projectId: "p1", query: "DELETE FROM t" }), /읽기 쿼리만/);
  await assert.rejects(() => run("run_query", { projectId: "p1", query: "DROP TABLE t" }), /읽기 쿼리만/);
  await assert.rejects(() => run("run_query", { projectId: " ", query: "SELECT 1" }), /프로젝트 식별자/);
  await assert.rejects(() => run("run_query", { projectId: "p1", query: "  " }), /실행할 쿼리/);
});

test("구글 미연결이면 그 도구는 이유를 알리고 막힌다", async () => {
  const run = makeRunner();

  await assert.rejects(() => run("read_sheet", { spreadsheetId: "abc" }), /구글 계정이 연결되어 있지 않습니다/);
  await assert.rejects(() => run("read_inbox", {}), /구글 계정이 연결되어 있지 않습니다/);
});

test("외부 페이지 도구는 주소를 검사해 본문을 가져온다", async () => {
  const fetched = [];
  const run = makeRunner({
    fetchPage: async (url) => { fetched.push(url); return "랜딩 본문입니다."; },
  });

  assert.equal(await run("fetch_page", { url: "example.com/landing" }), "랜딩 본문입니다.");
  assert.equal(fetched[0], "https://example.com/landing");
  await assert.rejects(() => run("fetch_page", { url: "file:///etc/passwd" }), /웹 주소만/);
  await assert.rejects(() => makeRunner()("fetch_page", { url: "https://example.com" }), /읽을 수 없는 자리/);
});

test("도구를 부르면 실행 결과를 되먹여 최종 답을 받는다", async () => {
  const calls = [];
  let round = 0;
  const fakeFetch = async () => {
    round += 1;
    const payload = round === 1
      ? {
        choices: [{ message: { tool_calls: [{ id: "c1", function: { name: "calculate", arguments: '{"expression":"2+2"}' } }] } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }
      : {
        choices: [{ message: { content: "합은 4입니다." }, finish_reason: "stop" }],
        usage: { prompt_tokens: 20, completion_tokens: 8 },
      };
    return { ok: true, status: 200, json: async () => payload };
  };

  const result = await requestWithTools(
    "openai",
    "key",
    { model: "m", system: "s", prompt: "p" },
    {
      tools: [findTool("calculate")],
      runTool: async (name, args) => { calls.push({ name, args }); return "4"; },
      fetchImpl: fakeFetch,
    },
  );

  assert.equal(result.content, "합은 4입니다.");
  assert.deepEqual(calls, [{ name: "calculate", args: { expression: "2+2" } }]);
  assert.deepEqual(result.toolCalls, [{ name: "calculate", args: { expression: "2+2" }, failed: false }]);
  assert.equal(result.usage.inputTokens, 30, "왕복한 토큰이 합산되어야 합니다.");
});

test("도구가 실패해도 대화를 이어 간다", async () => {
  let round = 0;
  const fakeFetch = async () => {
    round += 1;
    const payload = round === 1
      ? { choices: [{ message: { tool_calls: [{ id: "c1", function: { name: "read_file", arguments: '{"name":"x"}' } }] } }], usage: {} }
      : { choices: [{ message: { content: "파일이 없어 가설로 씁니다." }, finish_reason: "stop" }], usage: {} };
    return { ok: true, status: 200, json: async () => payload };
  };

  const result = await requestWithTools(
    "openai",
    "key",
    { model: "m", system: "s", prompt: "p" },
    {
      tools: [findTool("read_file")],
      runTool: async () => { throw new Error("없는 파일"); },
      fetchImpl: fakeFetch,
    },
  );

  assert.match(result.content, /가설로 씁니다/);
  assert.equal(result.toolCalls[0].failed, true);
});

test("도구가 없으면 예전처럼 한 번만 물어본다", async () => {
  let hits = 0;
  const fakeFetch = async () => {
    hits += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: "답" }, finish_reason: "stop" }], usage: {} }),
    };
  };

  const result = await requestWithTools("openai", "key", { model: "m", system: "s", prompt: "p" }, { fetchImpl: fakeFetch });

  assert.equal(result.content, "답");
  assert.equal(hits, 1);
  assert.deepEqual(result.toolCalls, []);
});
