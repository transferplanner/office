// 부서마다 항상 실리는 핵심 스킬을 정하고, 나머지는 목록만 줘서 필요할 때 꺼내 읽게 한다.

import { skillIndex } from "../data/skill-index.js";

export const CORE_SKILLS = Object.freeze({
  planning: Object.freeze(["product-capability", "market-research", "council"]),
  development: Object.freeze(["coding-standards", "frontend-patterns", "tdd-workflow"]),
  design: Object.freeze(["frontend-design", "frontend-patterns", "article-writing"]),
  marketing: Object.freeze(["seo", "content-engine", "brand-voice"]),
  data: Object.freeze(["postgres-patterns", "dashboard-builder", "regex-vs-llm-structured-text"]),
  support: Object.freeze(["email-ops", "knowledge-ops", "article-writing"]),
  accounting: Object.freeze(["finance-billing-ops", "cost-aware-llm-pipeline", "customer-billing-ops"]),
  sales: Object.freeze(["lead-intelligence", "investor-outreach", "market-research"]),
});

// 부서가 없거나 배정이 없는 직원에게 주는 기본값.
const FALLBACK_CORE = Object.freeze(["coding-standards", "article-writing"]);

// 사장이 새로 만든 부서는 식별자가 department-7 같은 값이라 이름으로 알아본다.
const NAME_PATTERNS = Object.freeze([
  { key: "planning", pattern: /기획|전략|플래|PM/ },
  { key: "development", pattern: /개발|엔지니어|기술/ },
  { key: "design", pattern: /디자인|UX|UI/ },
  { key: "marketing", pattern: /마케팅|콘텐츠|홍보|브랜드/ },
  { key: "data", pattern: /데이터|분석|지표/ },
  { key: "support", pattern: /지원|고객|CS|상담/ },
  { key: "accounting", pattern: /회계|재무|정산|예산/ },
  { key: "sales", pattern: /영업|세일즈|판매|고객발굴/ },
]);

const skillsByName = new Map(skillIndex.map((skill) => [skill.name, skill]));

export function findSkill(name) {
  return skillsByName.get(String(name ?? "").trim()) ?? null;
}

export function skillFilePath(name) {
  const skill = findSkill(name);
  return skill ? `assets/skills/${skill.name}.md` : null;
}

export function resolveDepartmentKey(department) {
  const id = typeof department === "string" ? department : department?.id ?? "";
  if (CORE_SKILLS[id]) return id;

  const name = typeof department === "object" ? department?.name ?? "" : "";
  return NAME_PATTERNS.find(({ pattern }) => pattern.test(name))?.key ?? null;
}

export function coreSkillsFor(department) {
  const key = resolveDepartmentKey(department);
  const names = key ? CORE_SKILLS[key] : FALLBACK_CORE;
  return names.map((name) => findSkill(name)).filter(Boolean);
}

// 149개를 다 붙일 수는 없다. 이름과 한 줄 설명만 준다.
export function buildSkillMenu(department) {
  const core = new Set(coreSkillsFor(department).map(({ name }) => name));
  const others = skillIndex.filter((skill) => !core.has(skill.name));
  if (others.length === 0) return "";

  return [
    "[꺼내 볼 수 있는 참고 문서]",
    "아래는 제목만 적은 목록입니다. 오늘 일에 필요한 것이 보이면 read_skill 도구로 본문을 꺼내 읽으세요.",
    "제목만 보고 내용을 짐작해서 쓰지 마세요. 쓸 거면 반드시 꺼내 읽고 쓰세요.",
    ...others.map(({ name, description }) => `- ${name}: ${clipMenuDescription(description)}`),
  ].join("\n");
}

// 목록이 프롬프트에 매번 실리므로 설명을 짧게 자른다.
const MENU_DESCRIPTION_LIMIT = 72;

function clipMenuDescription(description) {
  const text = String(description ?? "");
  return text.length > MENU_DESCRIPTION_LIMIT ? `${text.slice(0, MENU_DESCRIPTION_LIMIT)}...` : text;
}

// 부서 핵심 문서는 본문을 그대로 싣는다.
export function buildCoreSkillBlock(department, loadBody) {
  const core = coreSkillsFor(department);
  if (core.length === 0) return "";

  const sections = core
    .map(({ name }) => {
      const body = loadBody(name);
      return typeof body === "string" && body.trim().length > 0
        ? `--- ${name} ---\n${body.trim()}`
        : null;
    })
    .filter(Boolean);
  if (sections.length === 0) return "";

  return [
    "[우리 부서 기본 지침]",
    "아래는 당신 부서가 늘 따르는 기준입니다. 오늘 일에 해당하는 부분을 실제로 적용하세요.",
    ...sections,
  ].join("\n\n");
}
