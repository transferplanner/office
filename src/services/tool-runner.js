import { evaluateExpression, safeFileName, safePageUrl } from "../domain/tools.js";
import { baseNameOf, formatFileSize, isAllowedFileSize } from "../domain/repository.js";
import { isLinkFile } from "../domain/repository-links.js";

const SAVE_MAX_CHARS = 200 * 1024;

// 도구 하나를 실제 자료에 대고 실행한다.
// context 안의 함수들이 앱의 실제 상태와 저장소를 이어 준다.
export function createToolRunner(context) {
  const {
    listFiles,
    readFile,
    saveFile,
    searchArchive,
    readReports,
    readSkill = async () => { throw new Error("참고 문서를 쓸 수 없는 자리입니다."); },
    fetchPage = async () => { throw new Error("외부 페이지를 읽을 수 없는 자리입니다."); },
    google = null,
    openPullRequest = null,
    now = () => new Date(),
  } = context;

  const requireGoogle = () => {
    if (!google) throw new Error("구글 계정이 연결되어 있지 않습니다.");
    return google;
  };

  const handlers = {
    async open_pull_request({ title, summary, changes, files }) {
      if (!openPullRequest) throw new Error("GitHub 저장소가 연결되어 있지 않습니다.");
      if (!Array.isArray(files) || files.length === 0) {
        throw new Error("올릴 파일을 files에 담아 주세요. 파일마다 path와 content가 필요합니다.");
      }

      const result = await openPullRequest({ title, summary, changes, files });
      return [
        `Pull Request를 열었습니다: ${result.url}`,
        `브랜치 ${result.branch} → ${result.base}, 파일 ${result.fileCount}개.`,
        "대표가 이 화면에서 바뀐 줄을 보고 승인합니다. 산출물에 이 주소를 적으세요.",
      ].join("\n");
    },

    async list_files() {
      const files = await listFiles();
      if (files.length === 0) return "저장소가 비어 있습니다.";
      return files
        .map((file) => `- ${file.name} (${formatFileSize(file.size)}${isLinkFile(file.name) ? ", 링크" : ""})`)
        .join("\n");
    },

    async read_file({ name }) {
      const target = String(name ?? "").trim();
      if (target.length === 0) throw new Error("읽을 파일 이름이 없습니다.");

      const files = await listFiles();
      const found = files.find((file) => file.name === target)
        ?? files.find((file) => baseNameOf(file.name) === baseNameOf(target));
      if (!found) {
        const hint = files.slice(0, 10).map((file) => file.name).join(", ");
        throw new Error(`${target} 파일이 없습니다. 있는 파일: ${hint || "없음"}`);
      }
      return readFile(found);
    },

    async save_file({ name, content }) {
      const body = typeof content === "string" ? content : "";
      if (body.trim().length === 0) throw new Error("저장할 내용이 비어 있습니다.");
      if (body.length > SAVE_MAX_CHARS) throw new Error("내용이 너무 깁니다. 나눠서 저장하세요.");

      const fileName = safeFileName(name);
      const size = new Blob([body]).size;
      if (!isAllowedFileSize(size)) throw new Error("파일 용량 제한을 넘었습니다.");

      await saveFile(fileName, body);
      return `${fileName} 저장했습니다. (${formatFileSize(size)})`;
    },

    async search_archive({ query }) {
      const keyword = String(query ?? "").trim();
      if (keyword.length === 0) throw new Error("찾을 낱말이 없습니다.");

      const found = await searchArchive(keyword);
      if (found.length === 0) return `"${keyword}"로 찾은 회의 기록이 없습니다.`;
      return found
        .map((entry) => `- ${entry.title}${entry.decision ? `\n  결정: ${entry.decision}` : ""}`)
        .join("\n");
    },

    async fetch_page({ url }) {
      return fetchPage(safePageUrl(url));
    },

    async read_sheet({ spreadsheetId, range }) {
      const id = String(spreadsheetId ?? "").trim();
      if (id.length === 0) throw new Error("시트 식별자가 없습니다.");
      return requireGoogle().readSheet(id, String(range ?? "").trim() || undefined);
    },

    async search_analytics({ siteUrl, startDate, endDate, dimension }) {
      const site = String(siteUrl ?? "").trim();
      if (site.length === 0) throw new Error("사이트 주소가 없습니다.");
      if (!startDate || !endDate) throw new Error("시작일과 종료일이 필요합니다.");
      return requireGoogle().readSearchAnalytics(site, {
        startDate,
        endDate,
        dimension: dimension || "query",
      });
    },

    async run_query({ projectId, query }) {
      const project = String(projectId ?? "").trim();
      const sql = String(query ?? "").trim();
      if (project.length === 0) throw new Error("프로젝트 식별자가 없습니다.");
      if (sql.length === 0) throw new Error("실행할 쿼리가 없습니다.");
      if (!/^(with|select)\b/i.test(sql)) {
        throw new Error("읽기 쿼리만 실행할 수 있습니다. SELECT 또는 WITH로 시작해야 합니다.");
      }
      return requireGoogle().runBigQuery(project, sql);
    },

    async read_inbox({ query }) {
      return requireGoogle().readInbox({ query: String(query ?? "").trim() || undefined });
    },

    async read_skill({ name }) {
      const target = String(name ?? "").trim();
      if (target.length === 0) throw new Error("읽을 문서 제목이 없습니다.");
      return readSkill(target);
    },

    async read_reports() {
      const reports = await readReports();
      if (reports.length === 0) return "아직 올라온 보고가 없습니다.";
      return reports
        .map((report) => `- ${report.employeeName}: ${report.deliverable?.trim() || report.note}`)
        .join("\n\n");
    },

    calculate({ expression }) {
      const value = evaluateExpression(expression);
      return `${expression} = ${value}`;
    },

    today() {
      return new Intl.DateTimeFormat("ko-KR", { dateStyle: "full" }).format(now());
    },
  };

  return async function runTool(name, args) {
    const handler = handlers[name];
    if (!handler) throw new Error(`없는 도구입니다: ${name}`);
    return handler(args ?? {});
  };
}
