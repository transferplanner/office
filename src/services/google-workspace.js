import { requestGoogleAccessToken } from "./auth-service.js";

// 이미 붙어 있는 구글 로그인을 그대로 쓴다. 별도 API 키가 필요 없다.
export const GOOGLE_SCOPES = Object.freeze({
  sheets: "https://www.googleapis.com/auth/spreadsheets",
  drive: "https://www.googleapis.com/auth/drive.readonly",
  docs: "https://www.googleapis.com/auth/documents",
  gmailRead: "https://www.googleapis.com/auth/gmail.readonly",
  searchConsole: "https://www.googleapis.com/auth/webmasters.readonly",
  bigquery: "https://www.googleapis.com/auth/bigquery.readonly",
});

const tokenCache = new Map();

async function tokenFor(scope) {
  if (tokenCache.has(scope)) return tokenCache.get(scope);
  const token = await requestGoogleAccessToken([scope]);
  tokenCache.set(scope, token);
  return token;
}

export function clearGoogleTokens() {
  tokenCache.clear();
}

async function googleFetch(scope, url, options = {}) {
  const token = await tokenFor(scope);
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) {
    tokenCache.delete(scope);
    throw new Error("구글 접근 권한이 만료됐습니다. 다시 연결해 주세요.");
  }
  if (!response.ok) {
    throw new Error(`구글 요청에 실패했습니다. (HTTP ${response.status})`);
  }
  return response.json();
}

// 시트 한 장을 읽어 표 형태의 글로 돌려준다.
export async function readSheet(spreadsheetId, range = "A1:Z200") {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`
    + `/values/${encodeURIComponent(range)}`;
  const payload = await googleFetch(GOOGLE_SCOPES.sheets, url);
  const rows = payload.values ?? [];
  if (rows.length === 0) return "시트가 비어 있습니다.";
  return rows.map((row) => row.join(" | ")).join("\n");
}

export async function appendSheet(spreadsheetId, range, rows) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`
    + `/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;
  await googleFetch(GOOGLE_SCOPES.sheets, url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ values: rows }),
  });
  return `${rows.length}줄을 시트에 넣었습니다.`;
}

// 검색 유입 자료. 마케팅부가 가설 대신 실제 숫자를 쓰게 한다.
export async function readSearchAnalytics(siteUrl, { startDate, endDate, dimension = "query", rowLimit = 20 }) {
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}`
    + "/searchAnalytics/query";
  const payload = await googleFetch(GOOGLE_SCOPES.searchConsole, url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ startDate, endDate, dimensions: [dimension], rowLimit }),
  });
  const rows = payload.rows ?? [];
  if (rows.length === 0) return "해당 기간에 자료가 없습니다.";
  return [
    `${dimension} | 노출 | 클릭 | 클릭률 | 평균순위`,
    ...rows.map((row) => [
      row.keys?.join(", ") ?? "",
      row.impressions ?? 0,
      row.clicks ?? 0,
      `${((row.ctr ?? 0) * 100).toFixed(1)}%`,
      (row.position ?? 0).toFixed(1),
    ].join(" | ")),
  ].join("\n");
}

// 큰 자료를 쿼리로 집계한다. 데이터부가 직접 세지 않고 물어보게 한다.
export async function runBigQuery(projectId, query, { maxRows = 50 } = {}) {
  const url = `https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(projectId)}/queries`;
  const payload = await googleFetch(GOOGLE_SCOPES.bigquery, url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, useLegacySql: false, maxResults: maxRows, timeoutMs: 30000 }),
  });

  if (payload.errors?.length) {
    throw new Error(payload.errors[0].message ?? "쿼리를 실행하지 못했습니다.");
  }
  const columns = (payload.schema?.fields ?? []).map(({ name }) => name);
  const rows = payload.rows ?? [];
  if (rows.length === 0) return "결과가 없습니다.";

  return [
    columns.join(" | "),
    ...rows.map((row) => (row.f ?? []).map((cell) => cell.v ?? "").join(" | ")),
  ].join("\n");
}

// 받은 문의를 읽는다. 고객지원부가 실제 고객의 말을 보게 한다.
export async function readInbox({ query = "is:unread", limit = 10 } = {}) {
  const listUrl = "https://gmail.googleapis.com/gmail/v1/users/me/messages"
    + `?maxResults=${limit}&q=${encodeURIComponent(query)}`;
  const list = await googleFetch(GOOGLE_SCOPES.gmailRead, listUrl);
  const messages = list.messages ?? [];
  if (messages.length === 0) return "조건에 맞는 메일이 없습니다.";

  const details = await Promise.all(messages.map((message) => googleFetch(
    GOOGLE_SCOPES.gmailRead,
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${message.id}?format=metadata`
      + "&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date",
  )));

  return details.map((detail) => {
    const headers = Object.fromEntries(
      (detail.payload?.headers ?? []).map(({ name, value }) => [name, value]),
    );
    return `- ${headers.From ?? "보낸이 없음"} / ${headers.Subject ?? "제목 없음"}\n  ${detail.snippet ?? ""}`;
  }).join("\n\n");
}
