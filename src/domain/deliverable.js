// 직원이 "했다는 말" 대신 실제 산출물을 내도록 강제하는 공통 규칙.

// 직무에 맞는 산출물 형태를 잡아 준다. 역할 이름에 걸리는 첫 항목을 쓴다.
const DELIVERABLE_KINDS = Object.freeze([
  {
    pattern: /프론트|백엔드|개발|엔지니어|서버|데이터 분석/,
    label: "코드",
    demand: [
      "실제 코드 블록. 파일 경로를 먼저 적고 그 아래 코드를 붙입니다. 함수 이름과 변수 이름까지 확정해서 쓰세요.",
      "고친 코드는 그대로 저장소에 커밋할 수 있는 형태로 내놓습니다. 산출물에 다음을 빠짐없이 담으세요.",
      "- 바꾼 파일의 저장소 기준 경로",
      "- 바꾼 함수나 블록의 이름, 그리고 바뀐 줄을 알아볼 수 있는 코드",
      "- 무엇을 왜 바꿨는지 한 줄. \"수정했습니다\"가 아니라 바뀐 동작을 적습니다",
      "- 그대로 쓸 커밋 메시지 한 줄",
      "대표는 컴퓨터공학 전공자이며 올라온 코드를 직접 읽고 검사합니다.",
      "동작하지 않는 코드, 지어낸 함수 이름, 확인하지 않은 경로는 그 자리에서 걸립니다.",
      "고치기 전에 read_file로 그 파일을 실제로 열어 확인하고, 있는 코드에 맞춰 쓰세요.",
    ].join("\n"),
    firstMove: "관련 코드 경로와 로그, 이벤트 정의부터 뒤집니다.",
  },
  {
    pattern: /디자이너|디자인|UX|UI|아트/,
    label: "화면 명세",
    demand: "화면 구성 명세. 영역별 배치, 크기 기준, 색과 글자 크기 값, 상태별(기본·호버·비활성) 처리까지 값으로 적습니다.",
    firstMove: "실제 화면을 처음부터 끝까지 직접 밟아 보며 걸리는 지점을 적습니다.",
  },
  {
    pattern: /기획|전략|리더|설계자|PM|프로덕트/,
    label: "기획 표",
    demand: "항목이 채워진 표 또는 번호 목록. 각 줄에 담당·완료 기준·판단 근거가 들어가야 합니다. 빈칸을 남기지 마세요.",
    firstMove: "지금 있는 지표, 기록, 팀원들의 산출물부터 모아 놓고 시작합니다.",
  },
  {
    pattern: /마케팅|콘텐츠|카피/,
    label: "문안",
    demand: "바로 쓸 수 있는 문안 전문. 제목과 본문을 실제 문장으로 씁니다. 방향 설명이 아니라 완성된 카피여야 합니다.",
    firstMove: "인스타그램, 블로그, 랜딩처럼 고객이 실제로 보는 채널의 문구부터 뒤집니다.",
  },
  {
    pattern: /회계|재무|예산/,
    label: "계산 내역",
    demand: "숫자가 들어간 계산 내역. 항목·금액·산출 근거를 표로 적고 합계를 냅니다.",
    firstMove: "비용 내역과 매출 기록, 팀 저장소의 숫자 자료부터 폅니다.",
  },
  {
    pattern: /영업|세일즈|판매/,
    label: "제안 문서",
    demand: "고객에게 그대로 보낼 제안문 또는 고객 목록 표. 상대 이름, 제안 내용, 가격, 다음 약속을 값으로 적습니다.",
    firstMove: "지금 있는 고객 문의와 결제 기록부터 뒤져 살 만한 사람을 추립니다.",
  },
  {
    pattern: /고객|지원|CS/,
    label: "응대문",
    demand: "실제 보낼 응대문 전문과 처리 절차 단계. 요약이 아니라 그대로 발송 가능한 문장이어야 합니다.",
    firstMove: "최근 상담과 문의 기록부터 열어 실제 고객의 말을 모읍니다.",
  },
]);

const FALLBACK_KIND = Object.freeze({
  label: "산출물",
  demand: "다른 사람이 그대로 가져다 쓸 수 있는 결과물. 설명이 아니라 완성된 물건이어야 합니다.",
  firstMove: "지금 손에 있는 자료부터 열어 확인합니다.",
});

export function deliverableKindFor(role) {
  const text = String(role ?? "");
  return DELIVERABLE_KINDS.find(({ pattern }) => pattern.test(text)) ?? FALLBACK_KIND;
}

// 모든 작업 프롬프트에 공통으로 붙는 금지 사항.
export const ABSTRACTION_BAN = Object.freeze([
  "다음은 하지 마세요.",
  "- \"검토했습니다\", \"정리했습니다\", \"진행 중입니다\" 같이 한 일을 요약하는 문장만 쓰는 것",
  "- \"개선\", \"최적화\", \"고도화\", \"체계화\" 같이 무엇을 했는지 알 수 없는 말",
  "- 실제로 만들지 않은 것을 만들었다고 쓰는 것",
  "무엇을 할 계획인지가 아니라, 지금 만든 물건 자체를 내놓으세요.",
].join("\n"));

// 받침 유무에 따라 을/를을 고른다.
function objectParticle(word) {
  const last = String(word ?? "").trim().slice(-1);
  const code = last.charCodeAt(0);
  if (Number.isNaN(code) || code < 0xac00 || code > 0xd7a3) return "를";
  return (code - 0xac00) % 28 === 0 ? "를" : "을";
}

// 지시를 받아 적기만 하는 직원과 자기 일로 여기는 직원의 차이를 만드는 블록.
export function buildOwnershipRules(role) {
  const kind = deliverableKindFor(role);
  return [
    "[일하는 태도]",
    "이 일은 당신 것입니다. 지시문을 되풀이하지 말고, 그 목적을 이루려면 지금 무엇부터 뒤져야 하는지 스스로 정해 움직이세요.",
    `당신 직무라면 보통 이렇게 시작합니다: ${kind.firstMove}`,
    "- 첫 행동으로 어디(채널, 화면, 코드, 기록)를 확인했는지 산출물에 드러나야 합니다.",
    "- 지시에 없더라도 목적에 필요하면 스스로 범위를 넓히세요. 단, 넓힌 이유를 한 줄 적습니다.",
    "- 직접 확인할 수 없는 것은 없는 대로 두지 말고, 확인 방법과 지금 세울 수 있는 가설을 산출물로 내세요.",
    "- 실측하지 않은 숫자를 실측한 것처럼 쓰는 것만 금지입니다.",
    "",
    "[도구 쓰는 법]",
    "말로 때우지 말고 손을 쓰세요. 도구가 주어졌다면 다음 순서를 지킵니다.",
    "1. list_files로 저장소에 뭐가 있는지 먼저 봅니다.",
    "2. 관련 있어 보이는 파일은 read_file로 실제로 열어 봅니다. 추측하지 말고 읽으세요.",
    "3. search_archive로 이미 정해진 것이 있는지 확인합니다. 있으면 그것을 전제로 둡니다.",
    "4. 외부 사이트(랜딩, 블로그, 경쟁사, 문서)는 fetch_page로 실제로 읽습니다. 내용을 짐작해서 쓰지 마세요.",
    "5. 숫자가 필요하면 자료에서 가져옵니다. read_sheet(표), search_analytics(검색 유입), read_inbox(고객 문의), run_query(대용량 집계)를 먼저 확인하세요.",
    "6. 계산은 calculate로 합니다. 암산한 값을 적지 마세요.",
    "7. 만든 산출물은 save_file로 저장소에 남깁니다. 그래야 다음 사람이 이어받습니다.",
  ].join("\n");
}

export function buildDeliverableRules(role) {
  const kind = deliverableKindFor(role);
  return [
    `[산출물] 칸에는 ${kind.label}${objectParticle(kind.label)} 직접 넣습니다.`,
    kind.demand,
    "",
    ABSTRACTION_BAN,
  ].join("\n");
}

// 산출물 칸이 실제로 채워졌는지 본다. 말뿐인 보고를 완료로 세지 않기 위해서다.
const HOLLOW_PATTERN = /^(검토|정리|진행|확인|논의|준비|개선|최적화|고도화|체계화)(했|하고|중|합니다|하겠)/;
const MIN_DELIVERABLE_LENGTH = 40;

export function hasRealDeliverable(text) {
  const body = typeof text === "string" ? text.trim() : "";
  if (body.length < MIN_DELIVERABLE_LENGTH) return false;
  if (body.split("\n").length === 1 && HOLLOW_PATTERN.test(body)) return false;
  return true;
}

// 내려받을 때 쓸 파일 이름. 사람 이름과 할 일을 붙여 나중에 봐도 알아보게 한다.
const UNSAFE_NAME_PATTERN = /[-\\/:*?"<>|\s]/g;
const NAME_MAX_LENGTH = 60;

export function deliverableFileName(parts, text) {
  const label = (Array.isArray(parts) ? parts : [parts])
    .map((part) => String(part ?? "").trim())
    .filter((part) => part.length > 0)
    .join(" - ")
    .replace(UNSAFE_NAME_PATTERN, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX_LENGTH);

  // 코드 블록이나 제목이 있으면 마크다운으로 저장해야 형식이 살아 있다.
  const body = typeof text === "string" ? text : "";
  const extension = /```|^#{1,6}\s|^[-*]\s/m.test(body) ? "md" : "txt";
  return `${label || "산출물"}.${extension}`;
}

export function splitDeliverable(content) {
  const text = typeof content === "string" ? content : "";
  const match = text.match(/\[\s*산출물\s*\]\s*([\s\S]+?)(?=\n\[\s*(?:상태|내용|다음)\s*\]|$)/);
  return match ? match[1].trim() : "";
}
